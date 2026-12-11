import {
  AiCutoutConfig,
  AiCutoutGradientId,
} from '@/types/studio';
import { selfieSegmentationService } from '@/backgrounds/selfieSegmentationService';
import { getBackgroundPresetById } from '@/backgrounds/backgroundCatalog';
import { getBackgroundCanvas } from '@/backgrounds/backgroundScenePainter';

export interface CutoutGradientPreset {
  id: AiCutoutGradientId;
  name: string;
  stops: [string, string, string];
}

export const CUTOUT_GRADIENT_PRESETS: CutoutGradientPreset[] = [
  { id: 'cyber-aurora', name: 'Cyber Aurora', stops: ['#090d1e', '#0e7490', '#6d28d9'] },
  { id: 'sunset-gold', name: 'Sunset Gold', stops: ['#450a0a', '#c2410c', '#fbbf24'] },
  { id: 'crimson-noir', name: 'Crimson Noir', stops: ['#09090b', '#7f1d1d', '#ef4444'] },
  { id: 'emerald-mist', name: 'Emerald Mist', stops: ['#022c22', '#047857', '#34d399'] },
  { id: 'royal-violet', name: 'Royal Violet', stops: ['#1e1b4b', '#6d28d9', '#ec4899'] },
  { id: 'midnight-ocean', name: 'Midnight Ocean', stops: ['#020617', '#1d4ed8', '#38bdf8'] },
];

export interface CutoutMaskResult {
  maskCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  fromCache?: boolean;
}

interface CachedFrameMask {
  width: number;
  height: number;
  alpha: Uint8Array;
  anchorX: number;
  anchorY: number;
  configHash: string;
}

const customBgImgCache = new Map<string, HTMLImageElement>();

export function preloadCutoutBgImage(url: string, onLoad?: () => void): HTMLImageElement | null {
  if (!url) return null;
  const existing = customBgImgCache.get(url);
  if (existing) {
    if (existing.complete && existing.naturalWidth > 0) return existing;
    if (onLoad) {
      existing.addEventListener('load', onLoad, { once: true });
    }
    return null;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  if (onLoad) {
    img.addEventListener('load', onLoad, { once: true });
  }
  img.src = url;
  customBgImgCache.set(url, img);
  return null;
}

export async function ensureCutoutBgImageLoaded(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const cached = preloadCutoutBgImage(url);
  if (cached) return cached;
  const img = customBgImgCache.get(url);
  if (!img) return null;
  return await new Promise<HTMLImageElement | null>((resolve) => {
    if (img.complete) {
      resolve(img.naturalWidth > 0 ? img : null);
      return;
    }
    const done = () => resolve(img.naturalWidth > 0 ? img : null);
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', () => resolve(null), { once: true });
    setTimeout(done, 4000);
  });
}

function hashCutoutMaskConfig(cfg: AiCutoutConfig): string {
  const pts = cfg.points
    .map((p) => `${p.type[0]}${p.x.toFixed(3)},${p.y.toFixed(3)}`)
    .join(';');
  const strokes = cfg.strokes
    .map((s) => `${s.type[0]}${s.radius}:${s.points.length}`)
    .join(';');
  return `${cfg.mode}|${cfg.trackSubject ? 1 : 0}|${cfg.edgeFeather}|${cfg.edgeSmooth}|${cfg.edgeShift}|${cfg.hairDetailBoost}|${pts}|${strokes}`;
}

function distSqPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

/**
 * Multi-Model AI Video Cutout & Tracking Engine:
 * - Combines bundled neural SelfieSegmentation + FaceLandmarker + HandLandmarker priors
 * - Adds interactive Geodesic Color-Contrast Region Growing for Manual Point/Brush Cutout
 * - Tracks subject movement frame-by-frame across the entire video timeline
 * - Applies curly-hair strand recovery, matte expand/contract, edge smoothing, and backdrop replacement
 */
export class AiCutoutEngine {
  private workRgbCanvas: HTMLCanvasElement | null = null;
  private workRgbCtx: CanvasRenderingContext2D | null = null;
  private workMaskCanvas: HTMLCanvasElement | null = null;
  private workMaskCtx: CanvasRenderingContext2D | null = null;
  private personCanvas: HTMLCanvasElement | null = null;
  private personCtx: CanvasRenderingContext2D | null = null;
  private beforeCanvas: HTMLCanvasElement | null = null;
  private beforeCtx: CanvasRenderingContext2D | null = null;

  private frameCache = new Map<string, CachedFrameMask>();
  private lastAnchorX = 0.5;
  private lastAnchorY = 0.45;
  private bfsQueue: Int32Array | null = null;
  private bfsVisited: Uint8Array | null = null;
  private tempAlpha: Float32Array | null = null;
  private morphAlpha: Float32Array | null = null;

  async ensureInitialized(): Promise<void> {
    await selfieSegmentationService.init();
  }

  clearCache() {
    this.frameCache.clear();
    selfieSegmentationService.resetSmoothing();
  }

  getLastAnchor(): { x: number; y: number } {
    return { x: this.lastAnchorX, y: this.lastAnchorY };
  }

  private ensureSize(
    canvas: HTMLCanvasElement | null,
    ctx: CanvasRenderingContext2D | null,
    w: number,
    h: number,
    readFreq = false
  ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
    const c = canvas ?? document.createElement('canvas');
    const context = ctx ?? c.getContext('2d', readFreq ? { willReadFrequently: true } : undefined);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    if (context) {
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
    }
    return { canvas: c, ctx: context };
  }

  private evictCacheIfLarge() {
    while (this.frameCache.size > 320) {
      const oldestKey = this.frameCache.keys().next().value;
      if (oldestKey === undefined) break;
      this.frameCache.delete(oldestKey);
    }
  }

  /**
   * Computes (or retrieves from timeline analysis cache) a refined, tracked alpha matte
   * for the current video frame.
   */
  computeMaskForFrame(
    clipId: string,
    source: HTMLCanvasElement,
    timeSec: number,
    config: AiCutoutConfig,
    faceAnchors?: { centerX: number; centerY: number }[],
    allowCacheRead = true
  ): CutoutMaskResult | null {
    const cfgHash = hashCutoutMaskConfig(config);
    const frameKey = `${clipId}:${Math.round(timeSec * 30)}`;

    if (allowCacheRead) {
      const cached = this.frameCache.get(frameKey);
      if (cached && cached.configHash === cfgHash) {
        const pair = this.ensureSize(this.workMaskCanvas, this.workMaskCtx, cached.width, cached.height);
        this.workMaskCanvas = pair.canvas;
        this.workMaskCtx = pair.ctx;
        if (this.workMaskCtx) {
          const imgData = this.workMaskCtx.createImageData(cached.width, cached.height);
          const d = imgData.data;
          for (let i = 0; i < cached.alpha.length; i++) {
            const p = i * 4;
            d[p] = 255;
            d[p + 1] = 255;
            d[p + 2] = 255;
            d[p + 3] = cached.alpha[i];
          }
          this.workMaskCtx.putImageData(imgData, 0, 0);
          this.lastAnchorX = cached.anchorX;
          this.lastAnchorY = cached.anchorY;
          return {
            maskCanvas: this.workMaskCanvas,
            width: cached.width,
            height: cached.height,
            anchorX: cached.anchorX,
            anchorY: cached.anchorY,
            fromCache: true,
          };
        }
      }
    }

    // Ensure segmenter starts loading if not ready yet
    if (!selfieSegmentationService.isReady()) {
      void selfieSegmentationService.init();
    }

    const baseSeg = selfieSegmentationService.segmentFrame(
      source,
      timeSec * 1000 + performance.now() * 0.001,
      config.edgeFeather,
      faceAnchors,
      !allowCacheRead
    );

    if (!baseSeg) {
      return null;
    }

    const mw = baseSeg.width;
    const mh = baseSeg.height;
    const total = mw * mh;

    const rgbPair = this.ensureSize(this.workRgbCanvas, this.workRgbCtx, mw, mh, true);
    this.workRgbCanvas = rgbPair.canvas;
    this.workRgbCtx = rgbPair.ctx;
    const maskPair = this.ensureSize(this.workMaskCanvas, this.workMaskCtx, mw, mh, true);
    this.workMaskCanvas = maskPair.canvas;
    this.workMaskCtx = maskPair.ctx;
    if (!this.workRgbCtx || !this.workMaskCtx) return null;

    this.workRgbCtx.drawImage(source, 0, 0, mw, mh);
    const rgb = this.workRgbCtx.getImageData(0, 0, mw, mh).data;

    this.workMaskCtx.clearRect(0, 0, mw, mh);
    this.workMaskCtx.drawImage(baseSeg.maskCanvas, 0, 0, mw, mh);
    const maskImg = this.workMaskCtx.getImageData(0, 0, mw, mh);
    const mData = maskImg.data;

    if (!this.tempAlpha || this.tempAlpha.length !== total) this.tempAlpha = new Float32Array(total);
    if (!this.morphAlpha || this.morphAlpha.length !== total) this.morphAlpha = new Float32Array(total);
    if (!this.bfsQueue || this.bfsQueue.length !== total) this.bfsQueue = new Int32Array(total);
    if (!this.bfsVisited || this.bfsVisited.length !== total) this.bfsVisited = new Uint8Array(total);

    const alphaF = this.tempAlpha;
    let sumX = 0;
    let sumY = 0;
    let sumW = 0;
    for (let i = 0; i < total; i++) {
      const a = mData[i * 4 + 3] / 255;
      alphaF[i] = a;
      if (a > 0.5) {
        const y = Math.floor(i / mw);
        const x = i - y * mw;
        sumX += x * a;
        sumY += y * a;
        sumW += a;
      }
    }

    const anchorX =
      faceAnchors && faceAnchors.length > 0
        ? faceAnchors[0].centerX
        : sumW > 10
          ? sumX / (sumW * mw)
          : this.lastAnchorX;
    const anchorY =
      faceAnchors && faceAnchors.length > 0
        ? faceAnchors[0].centerY
        : sumW > 10
          ? sumY / (sumW * mh)
          : this.lastAnchorY;
    this.lastAnchorX = anchorX;
    this.lastAnchorY = anchorY;

    // 1. Hair Detail Boost & Spill Protection
    const hairBoost = Math.max(0, Math.min(1, config.hairDetailBoost / 100));
    if (hairBoost > 0.05) {
      for (let y = 1; y < mh - 1; y++) {
        const row = y * mw;
        for (let x = 1; x < mw - 1; x++) {
          const i = row + x;
          const a = alphaF[i];
          if (a > 0.08 && a < 0.92) {
            const p = i * 4;
            const lum = (0.2126 * rgb[p] + 0.7152 * rgb[p + 1] + 0.0722 * rgb[p + 2]) / 255;
            if (lum < 0.34) {
              // Dark hair wisps along silhouette gain clean opacity preservation
              alphaF[i] = Math.min(1, a + (1 - a) * 0.28 * hairBoost);
            } else if (lum > 0.78 && a < 0.55) {
              // Bright wall/curtain bleed gently suppressed to prevent white halo
              alphaF[i] = Math.max(0, a * (1 - 0.35 * hairBoost));
            }
          }
        }
      }
    }

    // 2. Manual Mode Interactive Point Geodesic Segmentation + Brush Refinement + Multi-Frame Tracking
    if (config.mode === 'manual') {
      const queue = this.bfsQueue;
      const visited = this.bfsVisited;

      // Positive / Negative Point Geodesic Propagation
      for (const pt of config.points) {
        const shiftX =
          config.trackSubject && pt.refAnchorX !== undefined ? anchorX - pt.refAnchorX : 0;
        const shiftY =
          config.trackSubject && pt.refAnchorY !== undefined ? anchorY - pt.refAnchorY : 0;
        const px = Math.round(Math.max(0, Math.min(1, pt.x + shiftX)) * (mw - 1));
        const py = Math.round(Math.max(0, Math.min(1, pt.y + shiftY)) * (mh - 1));
        const seedIdx = py * mw + px;
        const seed4 = seedIdx * 4;
        const sr = rgb[seed4];
        const sg = rgb[seed4 + 1];
        const sb = rgb[seed4 + 2];

        const maxRadiusSq = Math.pow(Math.max(24, Math.min(mw, mh) * 0.36), 2);
        const colorThreshSq = pt.type === 'include' ? 42 * 42 : 36 * 36;

        visited.fill(0);
        let head = 0;
        let tail = 0;
        visited[seedIdx] = 1;
        queue[tail++] = seedIdx;

        while (head < tail && tail < 18000) {
          const cur = queue[head++];
          const cy = Math.floor(cur / mw);
          const cx = cur - cy * mw;
          const distSqCenter = (cx - px) * (cx - px) + (cy - py) * (cy - py);
          const radialFalloff = Math.max(0, 1 - distSqCenter / maxRadiusSq);
          if (radialFalloff <= 0) continue;

          if (pt.type === 'include') {
            alphaF[cur] = Math.max(alphaF[cur], 0.72 + 0.28 * radialFalloff);
          } else {
            alphaF[cur] = Math.min(alphaF[cur], Math.max(0, (1 - radialFalloff) * 0.15));
          }

          const c4 = cur * 4;
          const cr = rgb[c4];
          const cg = rgb[c4 + 1];
          const cb = rgb[c4 + 2];

          const neighbors = [
            cx > 0 ? cur - 1 : -1,
            cx + 1 < mw ? cur + 1 : -1,
            cy > 0 ? cur - mw : -1,
            cy + 1 < mh ? cur + mw : -1,
          ];
          for (const n of neighbors) {
            if (n < 0 || visited[n]) continue;
            const ny = Math.floor(n / mw);
            const nx = n - ny * mw;
            if ((nx - px) * (nx - px) + (ny - py) * (ny - py) > maxRadiusSq) continue;
            const n4 = n * 4;
            const drS = rgb[n4] - sr;
            const dgS = rgb[n4 + 1] - sg;
            const dbS = rgb[n4 + 2] - sb;
            const dSeedSq = drS * drS + 1.35 * dgS * dgS + dbS * dbS;

            const drP = rgb[n4] - cr;
            const dgP = rgb[n4 + 1] - cg;
            const dbP = rgb[n4 + 2] - cb;
            const dStepSq = drP * drP + dgP * dgP + dbP * dbP;

            if (dSeedSq <= colorThreshSq && dStepSq <= 28 * 28) {
              visited[n] = 1;
              queue[tail++] = n;
            }
          }
        }
      }

      // Manual Include / Exclude Soft Feathered Brush Strokes
      for (const stroke of config.strokes) {
        if (stroke.points.length === 0) continue;
        const shiftX =
          config.trackSubject && stroke.refAnchorX !== undefined ? anchorX - stroke.refAnchorX : 0;
        const shiftY =
          config.trackSubject && stroke.refAnchorY !== undefined ? anchorY - stroke.refAnchorY : 0;
        const radiusPx = Math.max(3, (stroke.radius / 320) * Math.max(mw, mh));
        const rSq = radiusPx * radiusPx;
        const targetVal = stroke.type === 'include' ? 1.0 : 0.0;

        for (let sIdx = 0; sIdx < stroke.points.length; sIdx++) {
          const p0 = stroke.points[sIdx];
          const p1 = stroke.points[Math.min(sIdx + 1, stroke.points.length - 1)];
          const ax = (p0.x + shiftX) * (mw - 1);
          const ay = (p0.y + shiftY) * (mh - 1);
          const bx = (p1.x + shiftX) * (mw - 1);
          const by = (p1.y + shiftY) * (mh - 1);

          const minX = Math.max(0, Math.floor(Math.min(ax, bx) - radiusPx - 1));
          const maxX = Math.min(mw - 1, Math.ceil(Math.max(ax, bx) + radiusPx + 1));
          const minY = Math.max(0, Math.floor(Math.min(ay, by) - radiusPx - 1));
          const maxY = Math.min(mh - 1, Math.ceil(Math.max(ay, by) + radiusPx + 1));

          for (let y = minY; y <= maxY; y++) {
            const row = y * mw;
            for (let x = minX; x <= maxX; x++) {
              const d2 = distSqPointToSegment(x, y, ax, ay, bx, by);
              if (d2 <= rSq) {
                const normD = Math.sqrt(d2) / radiusPx;
                const w = normD < 0.55 ? 1 : 1 - (normD - 0.55) / 0.45;
                const smoothW = w * w * (3 - 2 * w);
                const idx = row + x;
                alphaF[idx] = alphaF[idx] * (1 - smoothW) + targetVal * smoothW;
              }
            }
          }
        }
      }
    }

    // 3. Mask Expand / Contract (edgeShift)
    const morph = this.morphAlpha;
    const shiftSteps = Math.round(config.edgeShift / 5); // -3..+3 px steps on mask resolution
    if (shiftSteps !== 0) {
      const expand = shiftSteps > 0;
      const iters = Math.min(3, Math.abs(shiftSteps));
      for (let it = 0; it < iters; it++) {
        morph.set(alphaF);
        for (let y = 1; y < mh - 1; y++) {
          const row = y * mw;
          for (let x = 1; x < mw - 1; x++) {
            const idx = row + x;
            let val = morph[idx];
            for (let dy = -1; dy <= 1; dy++) {
              const nRow = (y + dy) * mw;
              for (let dx = -1; dx <= 1; dx++) {
                const nv = morph[nRow + x + dx];
                val = expand ? Math.max(val, nv) : Math.min(val, nv);
              }
            }
            alphaF[idx] = val;
          }
        }
      }
    }

    // 4. Edge-Preserving 3x3 Bilateral Smoothing around transitions (no interior softness)
    const smoothWeight = Math.max(0, Math.min(1, config.edgeSmooth / 100));
    if (smoothWeight > 0.05) {
      morph.set(alphaF);
      for (let y = 1; y < mh - 1; y++) {
        const row = y * mw;
        for (let x = 1; x < mw - 1; x++) {
          const idx = row + x;
          const centerA = morph[idx];
          if (centerA <= 0.03 || centerA >= 0.97) continue;
          const c4 = idx * 4;
          const cr0 = rgb[c4];
          const cg0 = rgb[c4 + 1];
          const cb0 = rgb[c4 + 2];
          let sumW = 0;
          let sumA = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const nRow = (y + dy) * mw;
            for (let dx = -1; dx <= 1; dx++) {
              const nIdx = nRow + x + dx;
              const n4 = nIdx * 4;
              const dCol =
                Math.abs(rgb[n4] - cr0) + Math.abs(rgb[n4 + 1] - cg0) + Math.abs(rgb[n4 + 2] - cb0);
              const w = Math.exp(-dCol / (42 + smoothWeight * 40));
              sumW += w;
              sumA += w * morph[nIdx];
            }
          }
          alphaF[idx] = centerA * (1 - smoothWeight) + (sumW > 0 ? sumA / sumW : centerA) * smoothWeight;
        }
      }
    }

    // Write refined alpha into cached maskCanvas + LRU frame cache
    const cachedBytes = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      const byteVal = Math.max(0, Math.min(255, Math.round(alphaF[i] * 255)));
      cachedBytes[i] = byteVal;
      const p = i * 4;
      mData[p] = 255;
      mData[p + 1] = 255;
      mData[p + 2] = 255;
      mData[p + 3] = byteVal;
    }
    this.workMaskCtx.putImageData(maskImg, 0, 0);

    this.frameCache.set(frameKey, {
      width: mw,
      height: mh,
      alpha: cachedBytes,
      anchorX,
      anchorY,
      configHash: cfgHash,
    });
    this.evictCacheIfLarge();

    return {
      maskCanvas: this.workMaskCanvas,
      width: mw,
      height: mh,
      anchorX,
      anchorY,
    };
  }

  /**
   * Composites isolated foreground subject + selected replacement background cleanly
   * onto `targetCtx` with subject position/scale, shadow separation, and optional Before/After split.
   */
  renderComposite(
    targetCtx: CanvasRenderingContext2D,
    sourceFrame: HTMLCanvasElement,
    width: number,
    height: number,
    config: AiCutoutConfig,
    maskResult: CutoutMaskResult | null,
    options: {
      drawCheckerboard?: boolean;
      customBgVideo?: HTMLVideoElement | null;
      cssFilter?: string;
      flipH?: boolean;
      clipRotateDeg?: number;
      clipCrop?: { x: number; y: number; width: number; height: number };
      alphaOpaqueBase?: boolean;
    } = {}
  ) {
    const {
      drawCheckerboard = true,
      customBgVideo = null,
      cssFilter = 'none',
      flipH = false,
      clipRotateDeg = 0,
      clipCrop = { x: 0, y: 0, width: 1, height: 1 },
      alphaOpaqueBase = false,
    } = options;

    // Preserve raw original frame for Before/After comparison if toggled
    if (config.showBeforeAfter) {
      const bPair = this.ensureSize(this.beforeCanvas, this.beforeCtx, width, height);
      this.beforeCanvas = bPair.canvas;
      this.beforeCtx = bPair.ctx;
      if (this.beforeCtx) {
        this.drawCoverSource(this.beforeCtx, sourceFrame, width, height, flipH, clipRotateDeg, clipCrop, 'none');
      }
    }

    // 1. Paint Replaced Background Layer
    targetCtx.save();
    if (config.bgType === 'transparent') {
      if (drawCheckerboard) {
        const tile = Math.max(12, Math.round(Math.min(width, height) / 34));
        for (let y = 0; y < height; y += tile) {
          for (let x = 0; x < width; x += tile) {
            const odd = ((Math.floor(x / tile) + Math.floor(y / tile)) & 1) === 1;
            targetCtx.fillStyle = odd ? '#13131f' : '#1b1b2b';
            targetCtx.fillRect(x, y, tile, tile);
          }
        }
      } else if (alphaOpaqueBase) {
        targetCtx.fillStyle = '#000000';
        targetCtx.fillRect(0, 0, width, height);
      } else {
        targetCtx.clearRect(0, 0, width, height);
      }
    } else {
      targetCtx.fillStyle = '#05050a';
      targetCtx.fillRect(0, 0, width, height);

      const customBlurPx = Math.max(0, config.bgCustomBlur ?? 0);
      const bgFilterParts = [
        config.bgType === 'blur'
          ? `blur(${Math.max(4, config.bgBlurIntensity)}px)`
          : customBlurPx > 0 && config.bgType !== 'solid' && config.bgType !== 'gradient'
            ? `blur(${customBlurPx}px)`
            : '',
        config.bgBrightness !== 100 ? `brightness(${config.bgBrightness}%)` : '',
        config.bgContrast !== 100 ? `contrast(${config.bgContrast}%)` : '',
      ].filter(Boolean);
      if (bgFilterParts.length > 0) {
        targetCtx.filter = bgFilterParts.join(' ');
      }

      const bgFitMode = config.bgFitMode ?? 'fill';
      const bgScale = Math.max(0.4, Math.min(3.0, config.bgScale || 1));
      const bgOffsetX = config.bgOffsetX ?? 0;
      const bgOffsetY = config.bgOffsetY ?? 0;

      if (config.bgType === 'solid') {
        targetCtx.fillStyle = config.bgSolidColor || '#0f172a';
        targetCtx.fillRect(0, 0, width, height);
      } else if (config.bgType === 'gradient') {
        const gPreset =
          CUTOUT_GRADIENT_PRESETS.find((g) => g.id === config.bgGradientId) ?? CUTOUT_GRADIENT_PRESETS[0];
        const grad = targetCtx.createLinearGradient(0, 0, width, height);
        grad.addColorStop(0, gPreset.stops[0]);
        grad.addColorStop(0.52, gPreset.stops[1]);
        grad.addColorStop(1, gPreset.stops[2]);
        targetCtx.fillStyle = grad;
        targetCtx.fillRect(0, 0, width, height);
      } else if (config.bgType === 'blur') {
        const zoomBg = Math.max(1.06, bgScale);
        targetCtx.save();
        targetCtx.translate(width / 2 + (bgOffsetX / 100) * width, height / 2 + (bgOffsetY / 100) * height);
        targetCtx.scale(zoomBg, zoomBg);
        targetCtx.translate(-width / 2, -height / 2);
        this.drawCoverSource(targetCtx, sourceFrame, width, height, flipH, clipRotateDeg, clipCrop, 'none');
        targetCtx.restore();
      } else if (config.bgType === 'cinematic') {
        const preset = getBackgroundPresetById(config.bgPresetId || 'studio-minimalist');
        if (preset) {
          const bgCanvas = getBackgroundCanvas(preset);
          this.drawBgImageCover(
            targetCtx,
            bgCanvas,
            bgCanvas.width,
            bgCanvas.height,
            width,
            height,
            bgScale,
            bgFitMode,
            bgOffsetX,
            bgOffsetY
          );
        }
      } else if (config.bgType === 'custom-image' && config.bgCustomImageUrl) {
        const img = preloadCutoutBgImage(config.bgCustomImageUrl);
        if (img) {
          this.drawBgImageCover(
            targetCtx,
            img,
            img.naturalWidth,
            img.naturalHeight,
            width,
            height,
            bgScale,
            bgFitMode,
            bgOffsetX,
            bgOffsetY
          );
        }
      } else if (
        config.bgType === 'custom-video' &&
        customBgVideo &&
        customBgVideo.readyState >= 2 &&
        customBgVideo.videoWidth > 0
      ) {
        this.drawBgImageCover(
          targetCtx,
          customBgVideo,
          customBgVideo.videoWidth,
          customBgVideo.videoHeight,
          width,
          height,
          bgScale,
          bgFitMode,
          bgOffsetX,
          bgOffsetY
        );
      }
    }
    targetCtx.restore();

    // 2. Isolate Foreground Person into personCanvas using the refined & tracked alpha mask
    const pPair = this.ensureSize(this.personCanvas, this.personCtx, width, height);
    this.personCanvas = pPair.canvas;
    this.personCtx = pPair.ctx;

    if (this.personCtx && maskResult) {
      const pCtx = this.personCtx;
      pCtx.clearRect(0, 0, width, height);

      pCtx.save();
      this.drawCoverSource(pCtx, sourceFrame, width, height, flipH, clipRotateDeg, clipCrop, cssFilter);
      pCtx.restore();

      pCtx.save();
      pCtx.globalCompositeOperation = 'destination-in';
      pCtx.imageSmoothingEnabled = true;
      pCtx.imageSmoothingQuality = 'high';
      this.drawCoverSource(
        pCtx,
        maskResult.maskCanvas,
        width,
        height,
        flipH,
        clipRotateDeg,
        clipCrop,
        'none'
      );
      pCtx.restore();

      // 3. Composite Transformed Subject onto Replaced Background
      targetCtx.save();
      targetCtx.imageSmoothingEnabled = true;
      targetCtx.imageSmoothingQuality = 'high';
      if (config.subjectDropShadow > 2 && config.bgType !== 'transparent') {
        targetCtx.shadowColor = `rgba(0, 0, 0, ${Math.min(0.75, (config.subjectDropShadow / 100) * 0.72)})`;
        targetCtx.shadowBlur = 12 + (config.subjectDropShadow / 100) * 28;
        targetCtx.shadowOffsetY = 6;
      }
      const dx = (config.subjectX / 100) * width;
      const dy = (config.subjectY / 100) * height;
      const sc = Math.max(0.35, Math.min(2.5, config.subjectScale));
      targetCtx.translate(width / 2 + dx, height / 2 + dy);
      targetCtx.scale(sc, sc);
      targetCtx.drawImage(this.personCanvas, -width / 2, -height / 2, width, height);
      targetCtx.restore();
    } else if (!maskResult) {
      // While segmentation model warms up (<1s), keep user visible smoothly on original frame
      targetCtx.save();
      this.drawCoverSource(targetCtx, sourceFrame, width, height, flipH, clipRotateDeg, clipCrop, cssFilter);
      targetCtx.restore();
    }

    // 4. Optional Split-Screen Before/After Comparison Preview
    if (config.showBeforeAfter && this.beforeCanvas) {
      const splitX = Math.round(Math.max(0.1, Math.min(0.9, config.beforeAfterSplit)) * width);
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(0, 0, splitX, height);
      targetCtx.clip();
      targetCtx.drawImage(this.beforeCanvas, 0, 0, width, height);
      targetCtx.restore();

      // Divider bar & crisp badges
      targetCtx.save();
      targetCtx.fillStyle = '#22d3ee';
      targetCtx.fillRect(splitX - 1.5, 0, 3, height);
      targetCtx.fillStyle = 'rgba(0,0,0,0.72)';
      targetCtx.fillRect(14, 14, 86, 24);
      targetCtx.fillRect(Math.min(width - 106, splitX + 14), 14, 92, 24);
      targetCtx.fillStyle = '#e4e4e7';
      targetCtx.font = 'bold 11px Inter, sans-serif';
      targetCtx.fillText('ORIGINAL', 24, 30);
      targetCtx.fillStyle = '#67e8f9';
      targetCtx.fillText('AI CUTOUT', Math.min(width - 96, splitX + 24), 30);
      targetCtx.restore();
    }
  }

  /**
   * Draws interactive Manual point pins (+ / -) on the live Editor preview canvas only
   * (never rendered into exported video frames).
   */
  drawInteractiveOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: AiCutoutConfig,
    flipH = false
  ) {
    if (!config.enabled || config.mode !== 'manual') return;
    const dx = (config.subjectX / 100) * width;
    const dy = (config.subjectY / 100) * height;
    const sc = Math.max(0.35, Math.min(2.5, config.subjectScale));

    for (const pt of config.points) {
      const shiftX =
        config.trackSubject && pt.refAnchorX !== undefined ? this.lastAnchorX - pt.refAnchorX : 0;
      const shiftY =
        config.trackSubject && pt.refAnchorY !== undefined ? this.lastAnchorY - pt.refAnchorY : 0;
      const nx = flipH ? 1 - (pt.x + shiftX) : pt.x + shiftX;
      const ny = pt.y + shiftY;
      const sx = width / 2 + dx + (nx - 0.5) * width * sc;
      const sy = height / 2 + dy + (ny - 0.5) * height * sc;

      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0, Math.PI * 2);
      ctx.fillStyle = pt.type === 'include' ? 'rgba(16, 185, 129, 0.92)' : 'rgba(239, 68, 68, 0.92)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pt.type === 'include' ? '+' : '−', sx, sy + 0.5);
      ctx.restore();
    }
  }

  private drawCoverSource(
    ctx: CanvasRenderingContext2D,
    src: CanvasImageSource,
    dstW: number,
    dstH: number,
    flipH: boolean,
    rotateDeg: number,
    crop: { x: number; y: number; width: number; height: number },
    filterStr: string
  ) {
    const srcW = (src as HTMLCanvasElement).width || dstW;
    const srcH = (src as HTMLCanvasElement).height || dstH;
    const sx = crop.x * srcW;
    const sy = crop.y * srcH;
    const sw = Math.max(1, crop.width * srcW);
    const sh = Math.max(1, crop.height * srcH);

    const vidAspect = sw / sh;
    const outAspect = dstW / dstH;
    let drawW = dstW;
    let drawH = dstH;
    if (vidAspect > outAspect) drawW = dstH * vidAspect;
    else drawH = dstW / vidAspect;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (filterStr && filterStr !== 'none') ctx.filter = filterStr;
    ctx.translate(dstW / 2, dstH / 2);
    ctx.rotate((rotateDeg * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, 1);
    ctx.drawImage(src, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  private drawBgImageCover(
    ctx: CanvasRenderingContext2D,
    src: CanvasImageSource,
    srcW: number,
    srcH: number,
    dstW: number,
    dstH: number,
    scale: number,
    fitMode: 'fill' | 'fit' = 'fill',
    offsetXPct = 0,
    offsetYPct = 0
  ) {
    const srcAspect = srcW / Math.max(1, srcH);
    const dstAspect = dstW / Math.max(1, dstH);
    let drawW = dstW;
    let drawH = dstH;
    if (fitMode === 'fit') {
      // Contain / Fit to screen: entire image stays visible without cropping
      if (srcAspect > dstAspect) drawH = dstW / srcAspect;
      else drawW = dstH * srcAspect;
    } else {
      // Cover / Fill complete video frame
      if (srcAspect > dstAspect) drawW = dstH * srcAspect;
      else drawH = dstW / srcAspect;
    }

    const dx = (offsetXPct / 100) * dstW;
    const dy = (offsetYPct / 100) * dstH;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(dstW / 2 + dx, dstH / 2 + dy);
    ctx.scale(scale, scale);
    ctx.drawImage(src, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  dispose() {
    this.frameCache.clear();
    this.workRgbCanvas = null;
    this.workRgbCtx = null;
    this.workMaskCanvas = null;
    this.workMaskCtx = null;
    this.personCanvas = null;
    this.personCtx = null;
    this.beforeCanvas = null;
    this.beforeCtx = null;
  }
}

export const aiCutoutEngine = new AiCutoutEngine();

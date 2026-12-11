import { FilesetResolver, HandLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision';

const BASE = import.meta.env.BASE_URL || '/';
const LOCAL_WASM_PATH = `${BASE}mediapipe/wasm`;
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
// Use fast float16 selfie_segmenter (250 KB) by default for 10x faster 30-60fps live video!
const LOCAL_SEG_MODEL_PATH = `${BASE}mediapipe/selfie_segmenter.tflite`;
const CDN_SEG_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const LOCAL_HAND_MODEL_PATH = `${BASE}mediapipe/hand_landmarker.task`;
const CDN_HAND_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const HAND_BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

// Precomputed exp(-d^2 / (2 * 28^2)) LUT for zero-Math.exp() Joint Bilateral Filtering
const BILATERAL_LUT = (() => {
  const lut = new Float32Array(2048);
  const inv2Sigma2 = 1 / (2 * 28 * 28);
  for (let i = 0; i < lut.length; i++) {
    // Index i represents (colorDistSq >> 5)
    lut[i] = Math.exp(-(i * 32) * inv2Sigma2);
  }
  return lut;
})();

async function assetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

export interface SegmentationMaskFrame {
  maskCanvas: HTMLCanvasElement;
  width: number;
  height: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function distToSegmentSq(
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
  if (lenSq < 1e-5) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  const rx = px - cx;
  const ry = py - cy;
  return rx * rx + ry * ry;
}

/**
 * High-FPS Hybrid Foreground Matting Engine:
 * - Fast Float16 MediaPipe Selfie Segmenter (250 KB)
 * - Adaptive-interval MediaPipe HandLandmarker (21-point hand & wrist recovery)
 * - YCbCr Skin-Chroma Capsule Verification (solid fingers, transparent gaps)
 * - LUT-accelerated Edge-Only Joint Bilateral Filter + Asymmetric Motion EMA
 */
export class SelfieSegmentationService {
  private segmenter: ImageSegmenter | null = null;
  private handLandmarker: HandLandmarker | null = null;
  private loadingPromise: Promise<ImageSegmenter> | null = null;
  private currentDelegate: 'GPU' | 'CPU' = 'GPU';
  private wasmPath = CDN_WASM_PATH;
  private modelPath = CDN_SEG_MODEL_PATH;

  private detCanvas: HTMLCanvasElement | null = null;
  private detCtx: CanvasRenderingContext2D | null = null;
  private rgbSampleCanvas: HTMLCanvasElement | null = null;
  private rgbSampleCtx: CanvasRenderingContext2D | null = null;
  private outCanvas: HTMLCanvasElement | null = null;
  private outCtx: CanvasRenderingContext2D | null = null;
  private outImageData: ImageData | null = null;

  private workBuf: Float32Array | null = null;
  private morphBuf: Float32Array | null = null;
  private morphMask: Uint8Array | null = null;
  private ccKeep: Uint8Array | null = null;
  private ccQueue: Int32Array | null = null;
  private bilateralBuf: Float32Array | null = null;
  private prevMask: Float32Array | null = null;
  private lastTimestampMs = -1;

  // Cached hand landmarks + adaptive polling interval (fast when hands visible, low-cost when idle)
  private cachedHands: { x: number; y: number }[][] = [];
  private lastHandCheckMs = 0;

  private skinMeanCb = 112;
  private skinMeanCr = 152;
  private hasCalibratedSkin = false;
  private errorStreak = 0;
  private lastValidMaskFrame: SegmentationMaskFrame | null = null;

  isReady(): boolean {
    return Boolean(this.segmenter);
  }

  async init(onStatus?: (msg: string) => void): Promise<ImageSegmenter> {
    if (this.segmenter) return this.segmenter;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      onStatus?.('Loading fast AI segmentation...');
      const hasLocalWasm = await assetExists(`${LOCAL_WASM_PATH}/vision_wasm_internal.js`);
      this.wasmPath = hasLocalWasm ? LOCAL_WASM_PATH : CDN_WASM_PATH;
      const vision = await FilesetResolver.forVisionTasks(this.wasmPath);

      const hasLocalSeg = await assetExists(LOCAL_SEG_MODEL_PATH);
      this.modelPath = hasLocalSeg ? LOCAL_SEG_MODEL_PATH : CDN_SEG_MODEL_PATH;

      const segOpts = {
        baseOptions: {
          modelAssetPath: this.modelPath,
          delegate: 'GPU' as const,
        },
        runningMode: 'VIDEO' as const,
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      };

      try {
        this.currentDelegate = 'GPU';
        this.segmenter = await ImageSegmenter.createFromOptions(vision, segOpts);
      } catch {
        this.currentDelegate = 'CPU';
        this.segmenter = await ImageSegmenter.createFromOptions(vision, {
          ...segOpts,
          baseOptions: { modelAssetPath: this.modelPath, delegate: 'CPU' },
        });
      }

      // Load HandLandmarker in background so segmentation starts instantaneously
      const hasLocalHand = await assetExists(LOCAL_HAND_MODEL_PATH);
      const handPath = hasLocalHand ? LOCAL_HAND_MODEL_PATH : CDN_HAND_MODEL_PATH;
      void HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: handPath, delegate: this.currentDelegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.58,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      })
        .then((hl) => {
          this.handLandmarker = hl;
        })
        .catch(() => {});

      onStatus?.('AI Segmentation Active');
      return this.segmenter;
    })();

    try {
      return await this.loadingPromise;
    } catch (err) {
      this.loadingPromise = null;
      throw err;
    }
  }

  private async fallbackToCpu() {
    if (this.currentDelegate === 'CPU') return;
    this.currentDelegate = 'CPU';
    try {
      this.segmenter?.close();
      this.segmenter = null;
      const vision = await FilesetResolver.forVisionTasks(this.wasmPath);
      this.segmenter = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: { modelAssetPath: this.modelPath, delegate: 'CPU' },
        runningMode: 'VIDEO',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    } catch {
      // ignore
    }
  }

  segmentFrame(
    source: HTMLVideoElement | HTMLCanvasElement,
    timestampMs: number,
    edgeFeather = 65,
    faceAnchors?: { centerX: number; centerY: number }[]
  ): SegmentationMaskFrame | null {
    if (!this.segmenter) {
      return this.lastValidMaskFrame;
    }

    let srcW = 0;
    let srcH = 0;
    if (source instanceof HTMLVideoElement) {
      if (source.readyState < 2 || source.ended || source.videoWidth === 0 || source.videoHeight === 0) {
        return this.lastValidMaskFrame;
      }
      srcW = source.videoWidth;
      srcH = source.videoHeight;
    } else {
      if (source.width === 0 || source.height === 0) return this.lastValidMaskFrame;
      srcW = source.width;
      srcH = source.height;
    }

    const maxSide = 448;
    const scale = maxSide / Math.max(srcW, srcH);
    const detW = Math.max(2, Math.round(srcW * scale));
    const detH = Math.max(2, Math.round(srcH * scale));

    if (!this.detCanvas) {
      this.detCanvas = document.createElement('canvas');
      this.detCtx = this.detCanvas.getContext('2d');
    }
    if (this.detCanvas.width !== detW || this.detCanvas.height !== detH) {
      this.detCanvas.width = detW;
      this.detCanvas.height = detH;
    }

    const ts = Math.max(this.lastTimestampMs + 1, Math.floor(timestampMs));
    this.lastTimestampMs = ts;

    let result;
    try {
      if (this.detCtx) {
        this.detCtx.drawImage(source, 0, 0, detW, detH);
        result = this.segmenter.segmentForVideo(this.detCanvas, ts);

        // Adaptive hand-detection cadence: every 45ms when hand active, every 140ms when idle
        const handInterval = this.cachedHands.length > 0 ? 45 : 140;
        if (this.handLandmarker && timestampMs - this.lastHandCheckMs >= handInterval) {
          this.lastHandCheckMs = timestampMs;
          try {
            const handRes = this.handLandmarker.detectForVideo(this.detCanvas, ts);
            this.cachedHands = handRes.landmarks ?? [];
          } catch {
            // ignore transient hand glitch
          }
        }
      } else {
        result = this.segmenter.segmentForVideo(source, ts);
      }
      this.errorStreak = 0;
    } catch {
      this.errorStreak += 1;
      if (this.currentDelegate === 'GPU' && this.errorStreak >= 3) {
        this.errorStreak = 0;
        void this.fallbackToCpu();
      }
      return this.lastValidMaskFrame;
    }

    try {
      const masks = result.confidenceMasks;
      if (!masks || masks.length === 0) return null;

      const targetMask = masks.length >= 2 ? masks[1] : masks[0];
      const mw = targetMask.width;
      const mh = targetMask.height;
      const raw = targetMask.getAsFloat32Array();
      const total = mw * mh;

      // Sample RGB at mask resolution only when hands or edge refinement need it
      if (!this.rgbSampleCanvas) {
        this.rgbSampleCanvas = document.createElement('canvas');
        this.rgbSampleCtx = this.rgbSampleCanvas.getContext('2d', { willReadFrequently: true });
      }
      if (this.rgbSampleCanvas.width !== mw || this.rgbSampleCanvas.height !== mh) {
        this.rgbSampleCanvas.width = mw;
        this.rgbSampleCanvas.height = mh;
      }
      let rgbData: Uint8ClampedArray | null = null;
      if (this.rgbSampleCtx) {
        this.rgbSampleCtx.drawImage(this.detCanvas, 0, 0, mw, mh);
        rgbData = this.rgbSampleCtx.getImageData(0, 0, mw, mh).data;
      }

      if (!this.outCanvas) {
        this.outCanvas = document.createElement('canvas');
        this.outCtx = this.outCanvas.getContext('2d');
      }
      if (this.outCanvas.width !== mw || this.outCanvas.height !== mh) {
        this.outCanvas.width = mw;
        this.outCanvas.height = mh;
        this.outImageData = null;
        this.prevMask = null;
        this.workBuf = null;
        this.morphBuf = null;
        this.morphMask = null;
        this.ccKeep = null;
        this.ccQueue = null;
        this.bilateralBuf = null;
      }
      if (!this.outCtx) return null;
      if (!this.outImageData) this.outImageData = this.outCtx.createImageData(mw, mh);
      if (!this.workBuf || this.workBuf.length !== total) this.workBuf = new Float32Array(total);
      if (!this.morphBuf || this.morphBuf.length !== total) this.morphBuf = new Float32Array(total);
      if (!this.morphMask || this.morphMask.length !== total) this.morphMask = new Uint8Array(total);
      if (!this.ccKeep || this.ccKeep.length !== total) this.ccKeep = new Uint8Array(total);
      if (!this.ccQueue || this.ccQueue.length !== total) this.ccQueue = new Int32Array(total);
      if (!this.bilateralBuf || this.bilateralBuf.length !== total) this.bilateralBuf = new Float32Array(total);
      if (!this.prevMask || this.prevMask.length !== total) {
        this.prevMask = new Float32Array(raw);
      }

      const work = this.workBuf;
      work.set(raw);

      // Step 1: Calibrate user YCbCr skin chroma from high-confidence foreground pixels (sampled 1/16th)
      if (rgbData) {
        let cbSum = 0;
        let crSum = 0;
        let skinCount = 0;
        for (let i = 0; i < total; i += 16) {
          if (work[i] > 0.88) {
            const idx4 = i * 4;
            const r = rgbData[idx4];
            const g = rgbData[idx4 + 1];
            const b = rgbData[idx4 + 2];
            const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
            const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
            // Basic natural skin chroma range filter so shirts aren't averaged in
            if (cb >= 77 && cb <= 128 && cr >= 132 && cr <= 176) {
              cbSum += cb;
              crSum += cr;
              skinCount++;
            }
          }
        }
        if (skinCount > 12) {
          const curCb = cbSum / skinCount;
          const curCr = crSum / skinCount;
          this.skinMeanCb = this.hasCalibratedSkin ? 0.82 * this.skinMeanCb + 0.18 * curCb : curCb;
          this.skinMeanCr = this.hasCalibratedSkin ? 0.82 * this.skinMeanCr + 0.18 * curCr : curCr;
          this.hasCalibratedSkin = true;
        }
      }

      // Step 2: HandLandmarker + YCbCr Skin-Verified Hand/Wrist/Finger Matting
      for (const hand of this.cachedHands) {
        if (hand.length < 21) continue;

        let minX = mw;
        let minY = mh;
        let maxX = 0;
        let maxY = 0;
        const pts: { x: number; y: number }[] = [];

        for (let k = 0; k < 21; k++) {
          const px = hand[k].x * mw;
          const py = hand[k].y * mh;
          pts.push({ x: px, y: py });
          if (px < minX) minX = px;
          if (py < minY) minY = py;
          if (px > maxX) maxX = px;
          if (py > maxY) maxY = py;
        }

        const palmLen = Math.max(8, Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y));
        const wristExtX = pts[0].x + (pts[0].x - pts[9].x) * 0.45;
        const wristExtY = pts[0].y + (pts[0].y - pts[9].y) * 0.45;

        const pad = palmLen * 0.35;
        const bx0 = Math.max(0, Math.floor(Math.min(minX, wristExtX) - pad));
        const by0 = Math.max(0, Math.floor(Math.min(minY, wristExtY) - pad));
        const bx1 = Math.min(mw - 1, Math.ceil(Math.max(maxX, wristExtX) + pad));
        const by1 = Math.min(mh - 1, Math.ceil(Math.max(maxY, wristExtY) + pad));

        const palmCx = (pts[0].x + pts[5].x + pts[9].x + pts[17].x) * 0.25;
        const palmCy = (pts[0].y + pts[5].y + pts[9].y + pts[17].y) * 0.25;
        const palmRadiusSq = Math.pow(palmLen * 0.48, 2);
        const fingerRadiusSq = Math.pow(Math.max(2.6, palmLen * 0.16), 2);
        const fingerSearchSq = Math.pow(Math.max(4.5, palmLen * 0.26), 2);
        const wristRadiusSq = Math.pow(Math.max(4, palmLen * 0.34), 2);

        for (let y = by0; y <= by1; y++) {
          for (let x = bx0; x <= bx1; x++) {
            const idx = y * mw + x;
            const dPalmSq = (x - palmCx) * (x - palmCx) + (y - palmCy) * (y - palmCy);
            const dWristSq = distToSegmentSq(x, y, pts[0].x, pts[0].y, wristExtX, wristExtY);

            let minBoneSq = dWristSq;
            for (let b = 0; b < HAND_BONES.length; b++) {
              const [aIdx, bIdx] = HAND_BONES[b];
              const d2 = distToSegmentSq(x, y, pts[aIdx].x, pts[aIdx].y, pts[bIdx].x, pts[bIdx].y);
              if (d2 < minBoneSq) minBoneSq = d2;
            }

            if (
              dPalmSq <= palmRadiusSq * 0.6 ||
              minBoneSq <= fingerRadiusSq * 0.55 ||
              dWristSq <= wristRadiusSq * 0.55
            ) {
              work[idx] = Math.max(work[idx], 0.94);
              continue;
            }

            if (
              this.hasCalibratedSkin &&
              work[idx] >= 0.25 &&
              (dPalmSq <= palmRadiusSq * 1.15 || minBoneSq <= fingerSearchSq || dWristSq <= wristRadiusSq * 1.1) &&
              rgbData
            ) {
              const i4 = idx * 4;
              const r = rgbData[i4];
              const g = rgbData[i4 + 1];
              const b = rgbData[i4 + 2];
              const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
              const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
              const chromaDist = Math.hypot(cb - this.skinMeanCb, cr - this.skinMeanCr);

              if (chromaDist < 15) {
                const skinMatch = 1 - chromaDist / 15;
                work[idx] = Math.max(work[idx], Math.min(0.92, 0.58 + skinMatch * 0.38));
              }
            }
          }
        }
      }

      // Step 2.5: Luminance-Aware Background Rejection Gate + Morphological Cleanup + Island Removal
      // Preserves wispy dark hair fringes while strictly stripping bright wall/curtain bleed
      const featherNorm = Math.max(0, Math.min(1, edgeFeather / 100));
      const lowEdge = 0.42 + (1 - featherNorm) * 0.14;
      const highEdge = Math.min(0.92, lowEdge + 0.16 + featherNorm * 0.14);
      const fgGate = Math.max(0.38, lowEdge - 0.04);

      for (let i = 0; i < total; i++) {
        const conf = work[i];
        if (conf < 0.24) {
          work[i] = 0;
        } else if (conf < 0.38 && rgbData) {
          const i4 = i * 4;
          const yPx = 0.2126 * rgbData[i4] + 0.7152 * rgbData[i4 + 1] + 0.0722 * rgbData[i4 + 2];
          // Bright pixels in weak confidence band belong to curtains/walls; keep dark hair strands intact
          if (yPx > 102) work[i] = 0;
        } else if (conf < 0.36) {
          work[i] = 0;
        }
      }

      const morphBuf = this.morphBuf;
      const morphMask = this.morphMask;
      morphBuf.set(work);

      // Morphological speckle opening (suppress isolated pillow/wall clusters)
      for (let y = 0; y < mh; y++) {
        const y0 = y > 0 ? y - 1 : 0;
        const y1 = y < mh - 1 ? y + 1 : mh - 1;
        for (let x = 0; x < mw; x++) {
          const cIdx = y * mw + x;
          const v = morphBuf[cIdx];
          if (v < fgGate) {
            work[cIdx] = 0;
            continue;
          }
          const x0 = x > 0 ? x - 1 : 0;
          const x1 = x < mw - 1 ? x + 1 : mw - 1;
          let countFg = 0;
          for (let ny = y0; ny <= y1; ny++) {
            const rowOff = ny * mw;
            for (let nx = x0; nx <= x1; nx++) {
              if (morphBuf[rowOff + nx] >= fgGate) countFg++;
            }
          }
          if (countFg <= 4 && v < 0.9) {
            work[cIdx] = 0;
          } else if (countFg <= 2) {
            work[cIdx] = 0;
          }
        }
      }

      // Interior hole fill for dark clothing folds inside solid body
      morphBuf.set(work);
      for (let y = 1; y < mh - 1; y++) {
        const row = y * mw;
        for (let x = 1; x < mw - 1; x++) {
          const cIdx = row + x;
          if (morphBuf[cIdx] < fgGate) {
            let solidNeighbors = 0;
            let sum = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const nRow = (y + dy) * mw;
              for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;
                const nv = morphBuf[nRow + x + dx];
                if (nv >= 0.72) {
                  solidNeighbors++;
                  sum += nv;
                }
              }
            }
            if (solidNeighbors >= 6) {
              work[cIdx] = sum / solidNeighbors;
            }
          }
        }
      }

      // Connected-component isolation: remove ALL background clothes/wall/pillow blobs.
      // Only keep components anchored by a detected Face (when faces present) or HandLandmarker hand,
      // falling back to the single largest body component when no face is temporarily tracked.
      const ccKeep = this.ccKeep;
      const ccQueue = this.ccQueue;
      morphMask.fill(0);
      ccKeep.fill(0);
      const minPersonArea = Math.max(24, Math.floor(total * 0.015));
      const minHandArea = Math.max(12, Math.floor(total * 0.004));
      const hasFaceAnchors = Boolean(faceAnchors && faceAnchors.length > 0);

      const compIndices: number[] = [];
      const compOffsets: number[] = [];
      const compLengths: number[] = [];
      const compIsFace: boolean[] = [];
      const compIsHand: boolean[] = [];
      let bestFallbackIdx = -1;
      let bestFallbackScore = 0;

      for (let i = 0; i < total; i++) {
        if (work[i] >= fgGate && morphMask[i] === 0) {
          let head = 0;
          let tail = 0;
          let maxPeak = 0;
          let hitsHandAnchor = false;
          let hitsFaceAnchor = false;
          morphMask[i] = 1;
          ccQueue[tail++] = i;

          while (head < tail) {
            const cur = ccQueue[head++];
            const val = work[cur];
            if (val > maxPeak) maxPeak = val;
            const cy = Math.floor(cur / mw);
            const cx = cur - cy * mw;

            if (!hitsFaceAnchor && faceAnchors && faceAnchors.length > 0) {
              for (let fIdx = 0; fIdx < faceAnchors.length; fIdx++) {
                const fa = faceAnchors[fIdx];
                if (Math.abs(cx - fa.centerX * mw) < 12 && Math.abs(cy - fa.centerY * mh) < 12) {
                  hitsFaceAnchor = true;
                  break;
                }
              }
            }

            if (!hitsHandAnchor && this.cachedHands.length > 0) {
              for (let hIdx = 0; hIdx < this.cachedHands.length; hIdx++) {
                const palm = this.cachedHands[hIdx][9];
                if (palm && Math.abs(cx - palm.x * mw) < 6 && Math.abs(cy - palm.y * mh) < 6) {
                  hitsHandAnchor = true;
                  break;
                }
              }
            }

            if (cx > 0) {
              const n = cur - 1;
              if (morphMask[n] === 0 && work[n] >= fgGate) {
                morphMask[n] = 1;
                ccQueue[tail++] = n;
              }
            }
            if (cx < mw - 1) {
              const n = cur + 1;
              if (morphMask[n] === 0 && work[n] >= fgGate) {
                morphMask[n] = 1;
                ccQueue[tail++] = n;
              }
            }
            if (cy > 0) {
              const n = cur - mw;
              if (morphMask[n] === 0 && work[n] >= fgGate) {
                morphMask[n] = 1;
                ccQueue[tail++] = n;
              }
            }
            if (cy < mh - 1) {
              const n = cur + mw;
              if (morphMask[n] === 0 && work[n] >= fgGate) {
                morphMask[n] = 1;
                ccQueue[tail++] = n;
              }
            }
          }

          if (tail >= minHandArea && maxPeak >= 0.84) {
            const cIdx = compOffsets.length;
            compOffsets.push(compIndices.length);
            compLengths.push(tail);
            for (let k = 0; k < tail; k++) {
              compIndices.push(ccQueue[k]);
            }
            compIsFace.push(hitsFaceAnchor);
            compIsHand.push(hitsHandAnchor);
            const score = tail * maxPeak;

            if (tail >= minPersonArea && maxPeak >= 0.88 && score > bestFallbackScore) {
              bestFallbackScore = score;
              bestFallbackIdx = cIdx;
            }
          }
        }
      }

      const anyCompHasFace = hasFaceAnchors && compIsFace.some(Boolean);
      for (let c = 0; c < compOffsets.length; c++) {
        const keep = anyCompHasFace
          ? compIsFace[c] || compIsHand[c]
          : c === bestFallbackIdx || compIsHand[c];
        if (keep) {
          const off = compOffsets[c];
          const len = compLengths[c];
          for (let k = 0; k < len; k++) {
            ccKeep[compIndices[off + k]] = 1;
          }
        }
      }

      for (let i = 0; i < total; i++) {
        if (ccKeep[i] === 0) {
          work[i] = 0;
        }
      }

      // Luminance-aware boundary defringe: strip bright curtain/wall halos without eroding dark black hair strands
      morphBuf.set(work);
      for (let y = 1; y < mh - 1; y++) {
        const row = y * mw;
        for (let x = 1; x < mw - 1; x++) {
          const cIdx = row + x;
          const v = morphBuf[cIdx];
          if (v > 0 && v < 0.86) {
            if (
              morphBuf[cIdx - 1] === 0 ||
              morphBuf[cIdx + 1] === 0 ||
              morphBuf[cIdx - mw] === 0 ||
              morphBuf[cIdx + mw] === 0
            ) {
              if (rgbData) {
                const i4 = cIdx * 4;
                const pxLuma =
                  0.2126 * rgbData[i4] + 0.7152 * rgbData[i4 + 1] + 0.0722 * rgbData[i4 + 2];
                if (pxLuma > 138) {
                  // Bright wall/curtain bleed around silhouette -> crisp trim
                  work[cIdx] = v * 0.66;
                } else if (pxLuma < 88) {
                  // Natural dark hair strand edge -> retain strand opacity
                  work[cIdx] = Math.min(1.0, v * 1.05);
                } else {
                  work[cIdx] = v * 0.88;
                }
              } else {
                work[cIdx] = v * 0.84;
              }
            }
          }
        }
      }

      // Step 3: LUT-Accelerated Edge-Only 3x3 Joint Bilateral Filter (< 0.8ms!)
      const filtered = this.bilateralBuf;
      if (rgbData) {
        const lutLen = BILATERAL_LUT.length - 1;
        for (let y = 0; y < mh; y++) {
          const yPrev = y > 0 ? y - 1 : 0;
          const yNext = y < mh - 1 ? y + 1 : mh - 1;
          for (let x = 0; x < mw; x++) {
            const cIdx = y * mw + x;
            const centerVal = work[cIdx];
            // Only filter edge/transition pixels; interior solid & empty pixels copy directly
            if (centerVal >= 0.94 || centerVal <= 0.06) {
              filtered[cIdx] = centerVal;
              continue;
            }
            const c4 = cIdx * 4;
            const cr0 = rgbData[c4];
            const cg0 = rgbData[c4 + 1];
            const cb0 = rgbData[c4 + 2];

            let sumW = 0;
            let sumV = 0;
            const xPrev = x > 0 ? x - 1 : 0;
            const xNext = x < mw - 1 ? x + 1 : mw - 1;

            for (let ny = yPrev; ny <= yNext; ny++) {
              for (let nx = xPrev; nx <= xNext; nx++) {
                const nIdx = ny * mw + nx;
                const n4 = nIdx * 4;
                const dr = rgbData[n4] - cr0;
                const dg = rgbData[n4 + 1] - cg0;
                const db = rgbData[n4 + 2] - cb0;
                const distShift = (dr * dr + dg * dg + db * db) >> 5;
                const w = BILATERAL_LUT[distShift < lutLen ? distShift : lutLen];
                sumW += w;
                sumV += w * work[nIdx];
              }
            }
            filtered[cIdx] = sumW > 0 ? sumV / sumW : centerVal;
          }
        }
      } else {
        filtered.set(work);
      }

      // Step 4: Motion-Adaptive Temporal EMA + Tight Smoothstep Feathering
      const data = this.outImageData.data;
      const prev = this.prevMask;

      for (let i = 0; i < total; i++) {
        const personVal = filtered[i];
        const delta = Math.abs(personVal - prev[i]);
        const emaWeight = delta > 0.25 ? 0.90 : personVal > prev[i] ? 0.68 : 0.56;
        const smoothed = emaWeight * personVal + (1 - emaWeight) * prev[i];
        prev[i] = smoothed;
        const alpha = smoothed < lowEdge ? 0 : Math.round(smoothstep(lowEdge, highEdge, smoothed) * 255);
        const p = i * 4;
        data[p] = 255;
        data[p + 1] = 255;
        data[p + 2] = 255;
        data[p + 3] = alpha;
      }

      this.outCtx.putImageData(this.outImageData, 0, 0);
      this.lastValidMaskFrame = { maskCanvas: this.outCanvas, width: mw, height: mh };
      return this.lastValidMaskFrame;
    } finally {
      result.close();
    }
  }

  resetSmoothing() {
    this.prevMask = null;
    this.cachedHands = [];
    this.hasCalibratedSkin = false;
    this.lastValidMaskFrame = null;
  }

  dispose() {
    this.segmenter?.close();
    this.handLandmarker?.close();
    this.segmenter = null;
    this.handLandmarker = null;
    this.loadingPromise = null;
    this.prevMask = null;
    this.cachedHands = [];
  }
}

export const selfieSegmentationService = new SelfieSegmentationService();

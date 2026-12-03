import { FilesetResolver, HandLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision';

const BASE = import.meta.env.BASE_URL || '/';
const LOCAL_WASM_PATH = `${BASE}mediapipe/wasm`;
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const LOCAL_MULTICLASS_MODEL_PATH = `${BASE}mediapipe/selfie_multiclass_256x256.tflite`;
const LOCAL_SEG_MODEL_PATH = `${BASE}mediapipe/selfie_segmenter.tflite`;
const CDN_SEG_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const LOCAL_HAND_MODEL_PATH = `${BASE}mediapipe/hand_landmarker.task`;
const CDN_HAND_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const HAND_BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],     // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],     // Index
  [0, 9], [9, 10], [10, 11], [11, 12], // Middle
  [0, 13], [13, 14], [14, 15], [15, 16], // Ring
  [0, 17], [17, 18], [18, 19], [19, 20], // Pinky
  [5, 9], [9, 13], [13, 17],          // Knuckle arch
];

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
 * Hybrid Foreground Matting Engine:
 * 1. MediaPipe ImageSegmenter (Multiclass Hair/Skin/Clothes/BG)
 * 2. MediaPipe HandLandmarker (21-point skeleton for raised hands, fingers & wrist)
 * 3. Self-Calibrating YCbCr Skin-Chroma Capsule Verification (solid fingers, clean gaps)
 * 4. 3x3 RGB-Guided Joint Bilateral Filter + Asymmetric Motion-Aware Temporal EMA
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
  private bilateralBuf: Float32Array | null = null;
  private prevMask: Float32Array | null = null;
  private lastTimestampMs = -1;

  // Calibrated user YCbCr skin tone (updated smoothly each frame)
  private skinMeanCb = 112;
  private skinMeanCr = 152;
  private hasCalibratedSkin = false;

  async init(onStatus?: (msg: string) => void): Promise<ImageSegmenter> {
    if (this.segmenter) return this.segmenter;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      onStatus?.('Loading AI background & hand matting...');
      const hasLocalWasm = await assetExists(`${LOCAL_WASM_PATH}/vision_wasm_internal.js`);
      this.wasmPath = hasLocalWasm ? LOCAL_WASM_PATH : CDN_WASM_PATH;
      const vision = await FilesetResolver.forVisionTasks(this.wasmPath);

      const hasMulticlass = await assetExists(LOCAL_MULTICLASS_MODEL_PATH);
      const hasLocalSeg = hasMulticlass ? false : await assetExists(LOCAL_SEG_MODEL_PATH);
      this.modelPath = hasMulticlass
        ? LOCAL_MULTICLASS_MODEL_PATH
        : hasLocalSeg
          ? LOCAL_SEG_MODEL_PATH
          : CDN_SEG_MODEL_PATH;

      const segOpts = {
        baseOptions: {
          modelAssetPath: this.modelPath,
          delegate: 'GPU' as const,
        },
        runningMode: 'VIDEO' as const,
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      };

      const hasLocalHand = await assetExists(LOCAL_HAND_MODEL_PATH);
      const handPath = hasLocalHand ? LOCAL_HAND_MODEL_PATH : CDN_HAND_MODEL_PATH;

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

      // Initialize HandLandmarker in parallel/best-effort so raised hands & fingers stay 100% solid
      if (!this.handLandmarker) {
        try {
          this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: handPath, delegate: this.currentDelegate },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.3,
            minHandPresenceConfidence: 0.3,
            minTrackingConfidence: 0.3,
          });
        } catch {
          try {
            this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath: handPath, delegate: 'CPU' },
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.3,
              minHandPresenceConfidence: 0.3,
              minTrackingConfidence: 0.3,
            });
          } catch {
            // Optional fallback if hand model unavailable
          }
        }
      }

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
    video: HTMLVideoElement,
    timestampMs: number,
    edgeFeather = 65
  ): SegmentationMaskFrame | null {
    if (!this.segmenter || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const detW = 384;
    const detH = Math.max(2, Math.round((video.videoHeight / video.videoWidth) * detW));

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
    let handLandmarksList: { x: number; y: number }[][] = [];

    try {
      if (this.detCtx) {
        this.detCtx.drawImage(video, 0, 0, detW, detH);
        result = this.segmenter.segmentForVideo(this.detCanvas, ts);
        if (this.handLandmarker) {
          try {
            const handRes = this.handLandmarker.detectForVideo(this.detCanvas, ts);
            handLandmarksList = handRes.landmarks ?? [];
          } catch {
            // ignore transient hand detection glitch
          }
        }
      } else {
        result = this.segmenter.segmentForVideo(video, ts);
      }
    } catch {
      if (this.currentDelegate === 'GPU') {
        void this.fallbackToCpu();
      }
      return null;
    }

    try {
      const masks = result.confidenceMasks;
      if (!masks || masks.length === 0) return null;

      const isMulticlass = masks.length >= 6;
      const targetMask = isMulticlass ? masks[0] : masks.length >= 2 ? masks[1] : masks[0];
      const faceSkinRaw = isMulticlass ? masks[3].getAsFloat32Array() : null;
      const bodySkinRaw = isMulticlass ? masks[2].getAsFloat32Array() : null;
      const mw = targetMask.width;
      const mh = targetMask.height;
      const raw = targetMask.getAsFloat32Array();
      const total = mw * mh;

      // Sample RGB image at mask resolution (mw x mh) for Joint Bilateral Filtering & YCbCr skin matting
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
        this.bilateralBuf = null;
      }
      if (!this.outCtx) return null;
      if (!this.outImageData) this.outImageData = this.outCtx.createImageData(mw, mh);
      if (!this.workBuf || this.workBuf.length !== total) this.workBuf = new Float32Array(total);
      if (!this.bilateralBuf || this.bilateralBuf.length !== total) this.bilateralBuf = new Float32Array(total);
      if (!this.prevMask || this.prevMask.length !== total) {
        this.prevMask = new Float32Array(total);
        for (let i = 0; i < total; i++) {
          this.prevMask[i] = isMulticlass ? 1 - raw[i] : raw[i];
        }
      }

      const work = this.workBuf;

      // Step 1: Base segmentation confidence + adaptive YCbCr skin-tone calibration
      let cbSum = 0;
      let crSum = 0;
      let skinCount = 0;

      for (let i = 0; i < total; i++) {
        let p = isMulticlass ? 1 - raw[i] : raw[i];
        if (bodySkinRaw && bodySkinRaw[i] > 0.1) {
          p = Math.max(p, Math.min(1, bodySkinRaw[i] * 1.45));
        }
        work[i] = p;

        if (rgbData && (i & 3) === 0) {
          const isConfidentSkin = faceSkinRaw ? faceSkinRaw[i] > 0.72 : p > 0.85;
          if (isConfidentSkin) {
            const idx4 = i * 4;
            const r = rgbData[idx4];
            const g = rgbData[idx4 + 1];
            const b = rgbData[idx4 + 2];
            const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
            const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
            cbSum += cb;
            crSum += cr;
            skinCount++;
          }
        }
      }

      if (skinCount > 24) {
        const curCb = cbSum / skinCount;
        const curCr = crSum / skinCount;
        this.skinMeanCb = this.hasCalibratedSkin ? 0.8 * this.skinMeanCb + 0.2 * curCb : curCb;
        this.skinMeanCr = this.hasCalibratedSkin ? 0.8 * this.skinMeanCr + 0.2 * curCr : curCr;
        this.hasCalibratedSkin = true;
      }

      // Step 2: HandLandmarker + YCbCr Skin-Verified Hand/Wrist/Finger Matting
      for (const hand of handLandmarksList) {
        if (hand.length < 21) continue;

        // Compute tight bounding box in mask coordinates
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
        const wristExtX = pts[0].x + (pts[0].x - pts[9].x) * 0.65;
        const wristExtY = pts[0].y + (pts[0].y - pts[9].y) * 0.65;

        const pad = palmLen * 0.55;
        const bx0 = Math.max(0, Math.floor(Math.min(minX, wristExtX) - pad));
        const by0 = Math.max(0, Math.floor(Math.min(minY, wristExtY) - pad));
        const bx1 = Math.min(mw - 1, Math.ceil(Math.max(maxX, wristExtX) + pad));
        const by1 = Math.min(mh - 1, Math.ceil(Math.max(maxY, wristExtY) + pad));

        const palmCx = (pts[0].x + pts[5].x + pts[9].x + pts[17].x) * 0.25;
        const palmCy = (pts[0].y + pts[5].y + pts[9].y + pts[17].y) * 0.25;
        const palmRadiusSq = Math.pow(palmLen * 0.56, 2);
        const fingerRadiusSq = Math.pow(Math.max(3.2, palmLen * 0.19), 2);
        const fingerSearchSq = Math.pow(Math.max(5.5, palmLen * 0.34), 2);
        const wristRadiusSq = Math.pow(Math.max(5, palmLen * 0.42), 2);

        for (let y = by0; y <= by1; y++) {
          for (let x = bx0; x <= bx1; x++) {
            const idx = y * mw + x;

            // Distance to palm core & wrist extension
            const dPalmSq = (x - palmCx) * (x - palmCx) + (y - palmCy) * (y - palmCy);
            const dWristSq = distToSegmentSq(x, y, pts[0].x, pts[0].y, wristExtX, wristExtY);

            // Minimum distance to all 23 hand bone segments
            let minBoneSq = dWristSq;
            for (let b = 0; b < HAND_BONES.length; b++) {
              const [aIdx, bIdx] = HAND_BONES[b];
              const d2 = distToSegmentSq(x, y, pts[aIdx].x, pts[aIdx].y, pts[bIdx].x, pts[bIdx].y);
              if (d2 < minBoneSq) minBoneSq = d2;
            }

            // Core finger/palm bone always solid foreground
            if (dPalmSq <= palmRadiusSq * 0.72 || minBoneSq <= fingerRadiusSq * 0.65 || dWristSq <= wristRadiusSq * 0.65) {
              work[idx] = Math.max(work[idx], 0.96);
              continue;
            }

            // Outer finger/wrist halo: verify skin-chroma match so gaps between spread fingers stay clean!
            if (
              (dPalmSq <= palmRadiusSq * 1.4 || minBoneSq <= fingerSearchSq || dWristSq <= wristRadiusSq * 1.35) &&
              rgbData
            ) {
              const i4 = idx * 4;
              const r = rgbData[i4];
              const g = rgbData[i4 + 1];
              const b = rgbData[i4 + 2];
              const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
              const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
              const chromaDist = Math.hypot(cb - this.skinMeanCb, cr - this.skinMeanCr);

              // Skin match tolerance in YCbCr chroma space (~24 units covers shadows & highlights)
              if (chromaDist < 26) {
                const skinMatch = 1 - chromaDist / 26;
                const boost = Math.min(0.95, 0.45 + skinMatch * 0.65);
                work[idx] = Math.max(work[idx], boost);
              }
            }
          }
        }
      }

      // Step 3: Fast 3x3 RGB-Guided Joint Bilateral Filter (fills tiny holes & snaps mask to real RGB edges)
      const filtered = this.bilateralBuf;
      if (rgbData) {
        const invSigmaColor2 = 1 / (2 * 28 * 28);
        for (let y = 0; y < mh; y++) {
          const yPrev = y > 0 ? y - 1 : 0;
          const yNext = y < mh - 1 ? y + 1 : mh - 1;
          for (let x = 0; x < mw; x++) {
            const cIdx = y * mw + x;
            const centerVal = work[cIdx];
            // Skip interior solid or clear background pixels for extra speed
            if ((centerVal > 0.96 || centerVal < 0.04) && handLandmarksList.length === 0) {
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
                const colorDistSq = dr * dr + dg * dg + db * db;
                const w = Math.exp(-colorDistSq * invSigmaColor2);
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

      // Step 4: Asymmetric Motion-Aware Temporal EMA + Smoothstep Feathering
      const featherSpan = 0.08 + (edgeFeather / 100) * 0.20;
      const lowEdge = Math.max(0.18, 0.42 - featherSpan * 0.5);
      const highEdge = Math.min(0.88, 0.42 + featherSpan * 0.5);

      const data = this.outImageData.data;
      const prev = this.prevMask;

      for (let i = 0; i < total; i++) {
        const personVal = filtered[i];
        const emaWeight = personVal > prev[i] ? 0.95 : 0.72;
        const smoothed = emaWeight * personVal + (1 - emaWeight) * prev[i];
        prev[i] = smoothed;
        const alpha = Math.round(smoothstep(lowEdge, highEdge, smoothed) * 255);
        const p = i * 4;
        data[p] = 255;
        data[p + 1] = 255;
        data[p + 2] = 255;
        data[p + 3] = alpha;
      }

      this.outCtx.putImageData(this.outImageData, 0, 0);
      return { maskCanvas: this.outCanvas, width: mw, height: mh };
    } finally {
      result.close();
    }
  }

  resetSmoothing() {
    this.prevMask = null;
    this.hasCalibratedSkin = false;
  }

  dispose() {
    this.segmenter?.close();
    this.handLandmarker?.close();
    this.segmenter = null;
    this.handLandmarker = null;
    this.loadingPromise = null;
    this.prevMask = null;
  }
}

export const selfieSegmentationService = new SelfieSegmentationService();

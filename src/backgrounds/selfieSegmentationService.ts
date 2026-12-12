import { FilesetResolver, HandLandmarker, ImageSegmenter, PoseLandmarker } from '@mediapipe/tasks-vision';

const BASE = import.meta.env.BASE_URL || '/';
const LOCAL_WASM_PATH = `${BASE}mediapipe/wasm`;
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
// Primary: 6-class full-body human parsing (hair, body skin, face skin, clothes, others)
const LOCAL_MULTICLASS_MODEL_PATH = `${BASE}mediapipe/selfie_multiclass_256x256.tflite`;
const CDN_MULTICLASS_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
// Lightweight fallback if multiclass model is unavailable
const LOCAL_SEG_MODEL_PATH = `${BASE}mediapipe/selfie_segmenter.tflite`;
const CDN_SEG_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const LOCAL_HAND_MODEL_PATH = `${BASE}mediapipe/hand_landmarker.task`;
const CDN_HAND_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const LOCAL_POSE_MODEL_PATH = `${BASE}mediapipe/pose_landmarker_lite.task`;
const CDN_POSE_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';

const HAND_BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

// Full-body skeleton limb segments (arms, elbows, torso, hips, legs, knees, ankles, feet)
const POSE_LIMB_BONES: [number, number, number][] = [
  [11, 13, 0.042], // Left upper arm
  [13, 15, 0.036], // Left forearm -> wrist
  [12, 14, 0.042], // Right upper arm
  [14, 16, 0.036], // Right forearm -> wrist
  [11, 12, 0.055], // Shoulders
  [23, 24, 0.060], // Hips / waist
  [11, 23, 0.055], // Left torso
  [12, 24, 0.055], // Right torso
  [23, 25, 0.052], // Left thigh
  [25, 27, 0.042], // Left shin -> ankle
  [27, 29, 0.036], // Left heel
  [27, 31, 0.036], // Left foot
  [24, 26, 0.052], // Right thigh
  [26, 28, 0.042], // Right shin -> ankle
  [28, 30, 0.036], // Right heel
  [28, 32, 0.036], // Right foot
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

export interface SegPerfOptions {
  maxSide?: number;
  handIntervalMs?: number;
  poseIntervalMs?: number;
  skipBilateral?: boolean;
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
  private poseLandmarker: PoseLandmarker | null = null;
  private loadingPromise: Promise<ImageSegmenter> | null = null;
  private currentDelegate: 'GPU' | 'CPU' = 'GPU';
  private wasmPath = CDN_WASM_PATH;
  private modelPath = CDN_MULTICLASS_MODEL_PATH;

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

  // Cached hand & full-body pose landmarks
  private cachedHands: { x: number; y: number }[][] = [];
  private lastHandCheckMs = 0;
  private cachedPoses: { x: number; y: number; visibility?: number }[][] = [];
  private lastPoseCheckMs = 0;

  private skinMeanCb = 112;
  private skinMeanCr = 152;
  private hasCalibratedSkin = false;
  private errorStreak = 0;
  private lastValidMaskFrame: SegmentationMaskFrame | null = null;
  private lastInferenceMs = 0;

  isReady(): boolean {
    return Boolean(this.segmenter);
  }

  getLastInferenceMs(): number {
    return this.lastInferenceMs;
  }

  getDelegate(): 'GPU' | 'CPU' {
    return this.currentDelegate;
  }

  async init(onStatus?: (msg: string) => void): Promise<ImageSegmenter> {
    if (this.segmenter) return this.segmenter;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      onStatus?.('Loading Full-Body AI Segmentation...');
      const hasLocalWasm = await assetExists(`${LOCAL_WASM_PATH}/vision_wasm_internal.js`);
      this.wasmPath = hasLocalWasm ? LOCAL_WASM_PATH : CDN_WASM_PATH;
      const vision = await FilesetResolver.forVisionTasks(this.wasmPath);

      const hasLocalMulticlass = await assetExists(LOCAL_MULTICLASS_MODEL_PATH);
      const hasLocalSeg = await assetExists(LOCAL_SEG_MODEL_PATH);
      this.modelPath = hasLocalMulticlass
        ? LOCAL_MULTICLASS_MODEL_PATH
        : hasLocalSeg
          ? LOCAL_SEG_MODEL_PATH
          : CDN_MULTICLASS_MODEL_PATH;

      const createSeg = async (modelAssetPath: string, delegate: 'GPU' | 'CPU') =>
        await ImageSegmenter.createFromOptions(vision, {
          baseOptions: { modelAssetPath, delegate },
          runningMode: 'VIDEO' as const,
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });

      try {
        this.currentDelegate = 'GPU';
        this.segmenter = await createSeg(this.modelPath, 'GPU');
      } catch {
        try {
          this.currentDelegate = 'CPU';
          this.segmenter = await createSeg(this.modelPath, 'CPU');
        } catch {
          const fallbackPath = hasLocalSeg ? LOCAL_SEG_MODEL_PATH : CDN_SEG_MODEL_PATH;
          this.modelPath = fallbackPath;
          this.currentDelegate = 'CPU';
          this.segmenter = await createSeg(fallbackPath, 'CPU');
        }
      }

      // Load HandLandmarker & Full-Body PoseLandmarker in background so segmentation starts fast
      const hasLocalHand = await assetExists(LOCAL_HAND_MODEL_PATH);
      const handPath = hasLocalHand ? LOCAL_HAND_MODEL_PATH : CDN_HAND_MODEL_PATH;
      void HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: handPath, delegate: this.currentDelegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.45,
        minHandPresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      })
        .then((hl) => {
          this.handLandmarker = hl;
        })
        .catch(() => {});

      const hasLocalPose = await assetExists(LOCAL_POSE_MODEL_PATH);
      const posePath = hasLocalPose ? LOCAL_POSE_MODEL_PATH : CDN_POSE_MODEL_PATH;
      void PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: posePath, delegate: this.currentDelegate },
        runningMode: 'VIDEO',
        numPoses: 2,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      })
        .then((pl) => {
          this.poseLandmarker = pl;
        })
        .catch(() => {});

      onStatus?.('Full-Body AI Segmentation Active');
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
    faceAnchors?: { centerX: number; centerY: number }[],
    forceFreshDetect = false,
    perfOptions?: SegPerfOptions
  ): SegmentationMaskFrame | null {
    if (!this.segmenter) {
      return this.lastValidMaskFrame;
    }

    const segStartMs = performance.now();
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

    const maxSide = forceFreshDetect ? 512 : Math.max(256, perfOptions?.maxSide ?? 384);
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

        // Stagger Hand and Pose detection on alternating frames during live/recording so
        // peak per-frame AI latency is cut in half while keeping both up-to-date
        let ranHandThisFrame = false;
        const handInterval = forceFreshDetect
          ? 0
          : perfOptions?.handIntervalMs ?? (this.cachedHands.length > 0 ? 45 : 95);
        if (this.handLandmarker && (forceFreshDetect || timestampMs - this.lastHandCheckMs >= handInterval)) {
          this.lastHandCheckMs = timestampMs;
          ranHandThisFrame = true;
          try {
            const handRes = this.handLandmarker.detectForVideo(this.detCanvas, ts);
            this.cachedHands = handRes.landmarks ?? [];
          } catch {
            // ignore transient hand glitch
          }
        }

        const poseInterval = forceFreshDetect ? 0 : perfOptions?.poseIntervalMs ?? 78;
        if (
          this.poseLandmarker &&
          (forceFreshDetect || (!ranHandThisFrame && timestampMs - this.lastPoseCheckMs >= poseInterval))
        ) {
          this.lastPoseCheckMs = timestampMs;
          try {
            const poseRes = this.poseLandmarker.detectForVideo(this.detCanvas, ts);
            this.cachedPoses = poseRes.landmarks ?? [];
          } catch {
            // ignore transient pose glitch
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

      const isMulticlass = masks.length >= 6;
      const refMask = isMulticlass ? masks[0] : masks.length >= 2 ? masks[1] : masks[0];
      const mw = refMask.width;
      const mh = refMask.height;
      const total = mw * mh;

      // Sample RGB at mask resolution for skin/edge refinement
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

      const work = this.workBuf;
      if (isMulticlass) {
        // 6-Class Human Parsing Fusion:
        // [0]=background, [1]=hair, [2]=body-skin, [3]=face-skin, [4]=clothes, [5]=others
        const bgArr = masks[0].getAsFloat32Array();
        const hairArr = masks[1].getAsFloat32Array();
        const bodyArr = masks[2].getAsFloat32Array();
        const faceArr = masks[3].getAsFloat32Array();
        const clothArr = masks[4].getAsFloat32Array();
        const otherArr = masks[5].getAsFloat32Array();
        for (let i = 0; i < total; i++) {
          const fgSum = hairArr[i] + bodyArr[i] + faceArr[i] + clothArr[i] + otherArr[i];
          const invBg = 1 - bgArr[i];
          // Preserve fine curly/wispy hair strands & similar-color clothing edges
          const hairBoost = hairArr[i] > 0.18 ? Math.min(1, hairArr[i] * 1.18) : 0;
          const clothBoost = clothArr[i] > 0.28 ? Math.min(1, clothArr[i] * 1.08) : 0;
          const skinBoost =
            bodyArr[i] + faceArr[i] > 0.28 ? Math.min(1, (bodyArr[i] + faceArr[i]) * 1.1) : 0;
          work[i] = Math.max(invBg, fgSum, hairBoost, clothBoost, skinBoost);
        }
      } else {
        work.set(refMask.getAsFloat32Array());
      }
      if (!this.prevMask || this.prevMask.length !== total) {
        this.prevMask = new Float32Array(work);
      }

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

      // Step 1.5: Full-Body 33-Landmark Pose Skeleton Limb & Torso Protection
      // Prevents missing arms, elbows, chest, waist, legs, knees, and feet during motion or similar clothing color
      for (const pose of this.cachedPoses) {
        if (pose.length < 29) continue;
        const minDim = Math.min(mw, mh);
        for (let b = 0; b < POSE_LIMB_BONES.length; b++) {
          const [aIdx, bIdx, radiusFrac] = POSE_LIMB_BONES[b];
          const la = pose[aIdx];
          const lb = pose[bIdx];
          if (!la || !lb) continue;
          if ((la.visibility ?? 1) < 0.35 || (lb.visibility ?? 1) < 0.35) continue;
          const ax = la.x * mw;
          const ay = la.y * mh;
          const bx = lb.x * mw;
          const by = lb.y * mh;
          const rad = Math.max(2.5, radiusFrac * minDim);
          const radSq = rad * rad;
          const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - rad));
          const y0 = Math.max(0, Math.floor(Math.min(ay, by) - rad));
          const x1 = Math.min(mw - 1, Math.ceil(Math.max(ax, bx) + rad));
          const y1 = Math.min(mh - 1, Math.ceil(Math.max(ay, by) + rad));
          for (let y = y0; y <= y1; y++) {
            const row = y * mw;
            for (let x = x0; x <= x1; x++) {
              const idx = row + x;
              // Reinforce limb region when neural segmenter dipped weakly (preserves elbows, knees, wrists, feet)
              if (work[idx] >= 0.16 && work[idx] < 0.88) {
                const d2 = distToSegmentSq(x, y, ax, ay, bx, by);
                if (d2 <= radSq) {
                  const falloff = 1 - Math.sqrt(d2 / radSq);
                  work[idx] = Math.max(work[idx], 0.62 + falloff * 0.32);
                }
              }
            }
          }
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

      // Step 2.5: Non-Destructive Thresholding + Enclosed Interior Hole Flood-Fill + Full-Body Component Isolation
      const featherNorm = Math.max(0, Math.min(1, edgeFeather / 100));
      const lowEdge = 0.38 + (1 - featherNorm) * 0.12;
      const highEdge = Math.min(0.90, lowEdge + 0.16 + featherNorm * 0.14);
      const fgGate = Math.max(0.32, lowEdge - 0.05);

      for (let i = 0; i < total; i++) {
        if (work[i] < 0.20) {
          work[i] = 0;
        }
      }

      const morphBuf = this.morphBuf;
      const morphMask = this.morphMask;
      morphBuf.set(work);

      // Gentle 1-pixel isolated noise removal (preserves thin fingers, curly hair strands, and clothing edges)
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
          if (countFg <= 1 && v < 0.85) {
            work[cIdx] = 0;
          }
        }
      }

      // Border-Seeded Flood-Fill Interior Hole Closing:
      // Any low-confidence pocket completely enclosed inside the body/clothes (cannot reach frame edges)
      // is filled solidly so shirts, skin, and folds never show transparent holes!
      const ccQueue = this.ccQueue;
      morphMask.fill(0);
      let bHead = 0;
      let bTail = 0;
      for (let x = 0; x < mw; x++) {
        if (work[x] < fgGate && morphMask[x] === 0) {
          morphMask[x] = 1;
          ccQueue[bTail++] = x;
        }
        const bot = (mh - 1) * mw + x;
        if (work[bot] < fgGate && morphMask[bot] === 0) {
          morphMask[bot] = 1;
          ccQueue[bTail++] = bot;
        }
      }
      for (let y = 1; y < mh - 1; y++) {
        const left = y * mw;
        if (work[left] < fgGate && morphMask[left] === 0) {
          morphMask[left] = 1;
          ccQueue[bTail++] = left;
        }
        const right = y * mw + (mw - 1);
        if (work[right] < fgGate && morphMask[right] === 0) {
          morphMask[right] = 1;
          ccQueue[bTail++] = right;
        }
      }
      while (bHead < bTail) {
        const cur = ccQueue[bHead++];
        const cy = Math.floor(cur / mw);
        const cx = cur - cy * mw;
        if (cx > 0 && morphMask[cur - 1] === 0 && work[cur - 1] < fgGate) {
          morphMask[cur - 1] = 1;
          ccQueue[bTail++] = cur - 1;
        }
        if (cx < mw - 1 && morphMask[cur + 1] === 0 && work[cur + 1] < fgGate) {
          morphMask[cur + 1] = 1;
          ccQueue[bTail++] = cur + 1;
        }
        if (cy > 0 && morphMask[cur - mw] === 0 && work[cur - mw] < fgGate) {
          morphMask[cur - mw] = 1;
          ccQueue[bTail++] = cur - mw;
        }
        if (cy < mh - 1 && morphMask[cur + mw] === 0 && work[cur + mw] < fgGate) {
          morphMask[cur + mw] = 1;
          ccQueue[bTail++] = cur + mw;
        }
      }
      for (let i = 0; i < total; i++) {
        if (morphMask[i] === 0 && work[i] < 0.92) {
          work[i] = Math.max(work[i], 0.95);
        }
      }

      // Full-Body Connected-Component Isolation:
      // Keeps ALL components anchored by Face, Pose (shoulders, torso, hips, knees, ankles, feet), or Hand landmarks,
      // as well as the primary body region when anchors are momentarily occluded.
      const ccKeep = this.ccKeep;
      morphMask.fill(0);
      ccKeep.fill(0);
      const minPersonArea = Math.max(20, Math.floor(total * 0.012));
      const minHandArea = Math.max(10, Math.floor(total * 0.003));
      const hasPoseAnchors = this.cachedPoses.length > 0;
      const hasFaceAnchors = Boolean(faceAnchors && faceAnchors.length > 0);

      const compIndices: number[] = [];
      const compOffsets: number[] = [];
      const compLengths: number[] = [];
      const compIsAnchored: boolean[] = [];
      let bestFallbackIdx = -1;
      let bestFallbackScore = 0;

      for (let i = 0; i < total; i++) {
        if (work[i] >= fgGate && morphMask[i] === 0) {
          let head = 0;
          let tail = 0;
          let maxPeak = 0;
          let hitsBodyAnchor = false;
          morphMask[i] = 1;
          ccQueue[tail++] = i;

          while (head < tail) {
            const cur = ccQueue[head++];
            const val = work[cur];
            if (val > maxPeak) maxPeak = val;
            const cy = Math.floor(cur / mw);
            const cx = cur - cy * mw;

            if (!hitsBodyAnchor && faceAnchors && faceAnchors.length > 0) {
              for (let fIdx = 0; fIdx < faceAnchors.length; fIdx++) {
                const fa = faceAnchors[fIdx];
                if (Math.abs(cx - fa.centerX * mw) < 14 && Math.abs(cy - fa.centerY * mh) < 14) {
                  hitsBodyAnchor = true;
                  break;
                }
              }
            }

            if (!hitsBodyAnchor && hasPoseAnchors) {
              for (let pIdx = 0; pIdx < this.cachedPoses.length; pIdx++) {
                const pose = this.cachedPoses[pIdx];
                for (let lmIdx = 0; lmIdx < pose.length; lmIdx++) {
                  const lm = pose[lmIdx];
                  if ((lm.visibility ?? 1) < 0.35) continue;
                  if (Math.abs(cx - lm.x * mw) < 10 && Math.abs(cy - lm.y * mh) < 10) {
                    hitsBodyAnchor = true;
                    break;
                  }
                }
                if (hitsBodyAnchor) break;
              }
            }

            if (!hitsBodyAnchor && this.cachedHands.length > 0) {
              for (let hIdx = 0; hIdx < this.cachedHands.length; hIdx++) {
                const palm = this.cachedHands[hIdx][9];
                if (palm && Math.abs(cx - palm.x * mw) < 8 && Math.abs(cy - palm.y * mh) < 8) {
                  hitsBodyAnchor = true;
                  break;
                }
              }
            }

            if (cx > 0 && morphMask[cur - 1] === 0 && work[cur - 1] >= fgGate) {
              morphMask[cur - 1] = 1;
              ccQueue[tail++] = cur - 1;
            }
            if (cx < mw - 1 && morphMask[cur + 1] === 0 && work[cur + 1] >= fgGate) {
              morphMask[cur + 1] = 1;
              ccQueue[tail++] = cur + 1;
            }
            if (cy > 0 && morphMask[cur - mw] === 0 && work[cur - mw] >= fgGate) {
              morphMask[cur - mw] = 1;
              ccQueue[tail++] = cur - mw;
            }
            if (cy < mh - 1 && morphMask[cur + mw] === 0 && work[cur + mw] >= fgGate) {
              morphMask[cur + mw] = 1;
              ccQueue[tail++] = cur + mw;
            }
          }

          if (tail >= minHandArea && maxPeak >= 0.80) {
            const cIdx = compOffsets.length;
            compOffsets.push(compIndices.length);
            compLengths.push(tail);
            for (let k = 0; k < tail; k++) {
              compIndices.push(ccQueue[k]);
            }
            compIsAnchored.push(hitsBodyAnchor);
            const score = tail * maxPeak;

            if (tail >= minPersonArea && maxPeak >= 0.84 && score > bestFallbackScore) {
              bestFallbackScore = score;
              bestFallbackIdx = cIdx;
            }
          }
        }
      }

      const anyAnchored = (hasFaceAnchors || hasPoseAnchors || this.cachedHands.length > 0) && compIsAnchored.some(Boolean);
      for (let c = 0; c < compOffsets.length; c++) {
        const len = compLengths[c];
        // Keep anchored components, the largest body fallback, OR substantial foreground limbs/clothing (> 3% frame)
        const keep = anyAnchored
          ? compIsAnchored[c] || c === bestFallbackIdx || len >= minPersonArea * 2.2
          : c === bestFallbackIdx || len >= minPersonArea;
        if (keep) {
          const off = compOffsets[c];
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

      // Step 3: LUT-Accelerated Edge-Only 3x3 Joint Bilateral Filter (< 0.8ms; bypassed in Performance mode)
      const filtered = this.bilateralBuf;
      if (rgbData && !perfOptions?.skipBilateral) {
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

      // Step 4: Self-Healing Motion-Adaptive Temporal EMA + Tight Smoothstep Feathering
      const data = this.outImageData.data;
      const prev = this.prevMask;

      let sumDelta = 0;
      for (let i = 0; i < total; i += 8) {
        sumDelta += Math.abs(filtered[i] - prev[i]);
      }
      const meanDelta = sumDelta / Math.max(1, Math.ceil(total / 8));
      // When sudden motion, camera jump, or lighting shift occurs, adapt immediately instead of ghosting
      const rapidReset = forceFreshDetect || meanDelta > 0.14;

      for (let i = 0; i < total; i++) {
        const personVal = filtered[i];
        const delta = Math.abs(personVal - prev[i]);
        const emaWeight = rapidReset
          ? 0.94
          : delta > 0.22
            ? 0.90
            : personVal > prev[i]
              ? 0.72
              : 0.60;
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
      this.lastInferenceMs = performance.now() - segStartMs;
      return this.lastValidMaskFrame;
    } finally {
      result.close();
    }
  }

  resetSmoothing() {
    this.prevMask = null;
    this.cachedHands = [];
    this.cachedPoses = [];
    this.hasCalibratedSkin = false;
    this.lastValidMaskFrame = null;
  }

  dispose() {
    this.segmenter?.close();
    this.handLandmarker?.close();
    this.poseLandmarker?.close();
    this.segmenter = null;
    this.handLandmarker = null;
    this.poseLandmarker = null;
    this.loadingPromise = null;
    this.prevMask = null;
    this.cachedHands = [];
  }
}

export const selfieSegmentationService = new SelfieSegmentationService();

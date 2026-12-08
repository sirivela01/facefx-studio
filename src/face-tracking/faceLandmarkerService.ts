import { FaceLandmarker, FilesetResolver, FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import { TrackedFaceState } from '@/types/studio';

const BASE = import.meta.env.BASE_URL || '/';
const LOCAL_WASM_PATH = `${BASE}mediapipe/wasm`;
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const LOCAL_MODEL_PATH = `${BASE}mediapipe/face_landmarker.task`;
const CDN_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

async function assetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

export class FaceLandmarkerService {
  private landmarker: FaceLandmarker | null = null;
  private loadingPromise: Promise<FaceLandmarker> | null = null;
  private lastTimestampMs = -1;
  private detCanvas: HTMLCanvasElement | null = null;
  private detCtx: CanvasRenderingContext2D | null = null;
  private currentDelegate: 'GPU' | 'CPU' = 'GPU';
  private modelPath = CDN_MODEL_PATH;
  private wasmPath = CDN_WASM_PATH;
  private errorStreak = 0;
  private fallbackPromise: Promise<void> | null = null;
  private lastFallbackAttemptMs = 0;

  async init(onProgress?: (msg: string) => void): Promise<FaceLandmarker> {
    if (this.landmarker) return this.landmarker;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      onProgress?.('Loading MediaPipe vision runtime...');
      const hasLocalWasm = await assetExists(`${LOCAL_WASM_PATH}/vision_wasm_internal.js`);
      this.wasmPath = hasLocalWasm ? LOCAL_WASM_PATH : CDN_WASM_PATH;
      const vision = await FilesetResolver.forVisionTasks(this.wasmPath);

      onProgress?.('Loading AI Face Landmarker model...');
      const hasLocalModel = await assetExists(LOCAL_MODEL_PATH);
      this.modelPath = hasLocalModel ? LOCAL_MODEL_PATH : CDN_MODEL_PATH;

      const options = {
        baseOptions: {
          modelAssetPath: this.modelPath,
          delegate: 'GPU' as const,
        },
        runningMode: 'VIDEO' as const,
        numFaces: 2,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.26,
        minFacePresenceConfidence: 0.26,
        minTrackingConfidence: 0.26,
      };

      try {
        this.currentDelegate = 'GPU';
        this.landmarker = await FaceLandmarker.createFromOptions(vision, options);
      } catch {
        this.currentDelegate = 'CPU';
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          ...options,
          baseOptions: { modelAssetPath: this.modelPath, delegate: 'CPU' },
        });
      }
      onProgress?.('Face tracking ready');
      return this.landmarker;
    })();

    try {
      return await this.loadingPromise;
    } catch (err) {
      this.loadingPromise = null;
      throw err;
    }
  }

  private async switchToCpuFallback() {
    if (this.currentDelegate === 'CPU' || this.fallbackPromise) return;
    const now = performance.now();
    if (now - this.lastFallbackAttemptMs < 5000) return;
    this.lastFallbackAttemptMs = now;

    this.fallbackPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(this.wasmPath);
        const cpuLandmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: this.modelPath, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numFaces: 2,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
          minFaceDetectionConfidence: 0.26,
          minFacePresenceConfidence: 0.26,
          minTrackingConfidence: 0.26,
        });
        const old = this.landmarker;
        this.landmarker = cpuLandmarker;
        this.currentDelegate = 'CPU';
        this.lastTimestampMs = -1;
        old?.close();
      } catch {
        // Keep existing landmarker alive if fallback initialization fails
      } finally {
        this.fallbackPromise = null;
      }
    })();

    await this.fallbackPromise;
  }

  detectVideoFrame(
    source: HTMLVideoElement | HTMLCanvasElement,
    timestampMs: number
  ): TrackedFaceState[] {
    if (!this.landmarker) return [];

    let srcW = 0;
    let srcH = 0;
    if (source instanceof HTMLVideoElement) {
      if (source.readyState < 2 || source.ended || source.videoWidth === 0 || source.videoHeight === 0) {
        return [];
      }
      srcW = source.videoWidth;
      srcH = source.videoHeight;
    } else {
      if (source.width === 0 || source.height === 0) return [];
      srcW = source.width;
      srcH = source.height;
    }

    // Downscale frame max dimension to 512px for crisp face lock even at distance or under dim light
    const maxDim = Math.max(srcW, srcH);
    const detScale = Math.min(1, 512 / maxDim);
    const targetW = Math.max(2, Math.round(srcW * detScale));
    const targetH = Math.max(2, Math.round(srcH * detScale));
    if (!this.detCanvas) {
      this.detCanvas = document.createElement('canvas');
      this.detCtx = this.detCanvas.getContext('2d', { willReadFrequently: false });
    }
    if (this.detCanvas.width !== targetW || this.detCanvas.height !== targetH) {
      this.detCanvas.width = targetW;
      this.detCanvas.height = targetH;
    }

    const ts = Math.max(this.lastTimestampMs + 1, Math.floor(timestampMs));
    this.lastTimestampMs = ts;

    try {
      if (this.detCtx) {
        this.detCtx.drawImage(source, 0, 0, targetW, targetH);
        const result = this.landmarker.detectForVideo(this.detCanvas, ts);
        this.errorStreak = 0;
        return this.parseResult(result);
      }
      const result = this.landmarker.detectForVideo(source, ts);
      this.errorStreak = 0;
      return this.parseResult(result);
    } catch {
      this.errorStreak += 1;
      if (this.currentDelegate === 'GPU' && this.errorStreak >= 3) {
        this.errorStreak = 0;
        void this.switchToCpuFallback();
      }
      return [];
    }
  }

  private parseResult(result: FaceLandmarkerResult): TrackedFaceState[] {
    const faces: TrackedFaceState[] = [];
    const count = result.faceLandmarks?.length ?? 0;

    for (let i = 0; i < count; i++) {
      const lm = result.faceLandmarks[i];
      if (!lm || lm.length < 468) continue;

      const bsMap = new Map<string, number>();
      const categories = result.faceBlendshapes?.[i]?.categories ?? [];
      for (const cat of categories) {
        bsMap.set(cat.categoryName, cat.score);
      }
      const bs = (name: string) => bsMap.get(name) ?? 0;

      // Key landmarks
      const nose = lm[1];
      const leftEyeOuter = lm[33];
      const leftEyeInner = lm[133];
      const leftEyeTop = lm[159];
      const leftEyeBottom = lm[145];

      const rightEyeInner = lm[362];
      const rightEyeOuter = lm[263];
      const rightEyeTop = lm[386];
      const rightEyeBottom = lm[374];

      const forehead = lm[10];
      const chin = lm[152];
      const mouthTop = lm[13];
      const mouthBottom = lm[14];

      const leftEyeCenter = {
        x: (leftEyeOuter.x + leftEyeInner.x) * 0.5,
        y: (leftEyeTop.y + leftEyeBottom.y) * 0.5,
      };
      const rightEyeCenter = {
        x: (rightEyeOuter.x + rightEyeInner.x) * 0.5,
        y: (rightEyeTop.y + rightEyeBottom.y) * 0.5,
      };

      const eyeDx = rightEyeCenter.x - leftEyeCenter.x;
      const eyeDy = rightEyeCenter.y - leftEyeCenter.y;
      const interOcular = Math.hypot(eyeDx, eyeDy);

      // Head pose from transformation matrix if available, otherwise geometric fallback
      let pitch = 0;
      let yaw = 0;
      let roll = Math.atan2(eyeDy, eyeDx);

      const matrixData = result.facialTransformationMatrixes?.[i]?.data;
      if (matrixData && matrixData.length >= 16) {
        // Column-major 4x4 matrix from MediaPipe
        const m00 = matrixData[0];
        const m10 = matrixData[1];
        const m20 = matrixData[2];
        const m21 = matrixData[6];
        const m22 = matrixData[10];
        const sy = Math.hypot(m00, m10);
        if (sy > 1e-6) {
          pitch = Math.atan2(-m21, m22);
          yaw = Math.atan2(-m20, sy);
          roll = Math.atan2(m10, m00);
        }
      } else {
        // Landmark geometry fallback
        const faceMidX = (leftEyeCenter.x + rightEyeCenter.x) * 0.5;
        yaw = (nose.x - faceMidX) * 2.4;
        const faceH = Math.max(0.01, chin.y - forehead.y);
        const noseRelY = (nose.y - forehead.y) / faceH;
        pitch = (noseRelY - 0.55) * 1.6;
      }

      // Eye Aspect Ratio (EAR) combined with MediaPipe blendshapes for ultra-reliable blink/wink
      const leftW = Math.max(0.001, Math.hypot(leftEyeInner.x - leftEyeOuter.x, leftEyeInner.y - leftEyeOuter.y));
      const leftH = Math.hypot(leftEyeTop.x - leftEyeBottom.x, leftEyeTop.y - leftEyeBottom.y);
      const leftEarOpen = Math.min(1, Math.max(0, (leftH / leftW - 0.14) / 0.19));

      const rightW = Math.max(0.001, Math.hypot(rightEyeOuter.x - rightEyeInner.x, rightEyeOuter.y - rightEyeInner.y));
      const rightH = Math.hypot(rightEyeTop.x - rightEyeBottom.x, rightEyeTop.y - rightEyeBottom.y);
      const rightEarOpen = Math.min(1, Math.max(0, (rightH / rightW - 0.14) / 0.19));

      // MediaPipe blendshapes: amplify blink sensitivity so quick natural blinks hit full closure
      const bsLeftOpen = 1 - Math.min(1, bs('eyeBlinkLeft') * 1.55);
      const bsRightOpen = 1 - Math.min(1, bs('eyeBlinkRight') * 1.55);

      const hasBlendshapes = categories.length > 0;
      const leftEyeOpen = hasBlendshapes
        ? bsLeftOpen * 0.8 + Math.min(bsLeftOpen, rightEarOpen) * 0.2
        : rightEarOpen;
      const rightEyeOpen = hasBlendshapes
        ? bsRightOpen * 0.8 + Math.min(bsRightOpen, leftEarOpen) * 0.2
        : leftEarOpen;

      // Pupil gaze from blendshapes + iris landmarks (468..477)
      let pupilX = 0;
      let pupilY = 0;
      if (hasBlendshapes) {
        const lookRight = (bs('eyeLookOutRight') + bs('eyeLookInLeft')) * 0.5;
        const lookLeft = (bs('eyeLookInRight') + bs('eyeLookOutLeft')) * 0.5;
        const lookUp = (bs('eyeLookUpLeft') + bs('eyeLookUpRight')) * 0.5;
        const lookDown = (bs('eyeLookDownLeft') + bs('eyeLookDownRight')) * 0.5;
        pupilX = Math.max(-1, Math.min(1, (lookRight - lookLeft) * 1.8));
        pupilY = Math.max(-1, Math.min(1, (lookUp - lookDown) * 1.8));
      } else if (lm.length >= 478) {
        const irisL = lm[468];
        const relX = (irisL.x - leftEyeCenter.x) / Math.max(0.005, leftW * 0.35);
        const relY = (leftEyeCenter.y - irisL.y) / Math.max(0.005, leftW * 0.22);
        pupilX = Math.max(-1, Math.min(1, relX));
        pupilY = Math.max(-1, Math.min(1, relY));
      }

      // Jaw & Smile (responsive to both MediaPipe jawOpen blendshape & lip distance)
      const mouthGap = Math.hypot(mouthTop.x - mouthBottom.x, mouthTop.y - mouthBottom.y);
      const bsJaw = Math.min(1, bs('jawOpen') * 1.5);
      const geomJaw = Math.min(1, Math.max(0, (mouthGap / Math.max(0.01, interOcular) - 0.03) / 0.28));
      const jawOpen = hasBlendshapes ? Math.max(bsJaw, geomJaw) : geomJaw;
      const smile = hasBlendshapes
        ? (bs('mouthSmileLeft') + bs('mouthSmileRight')) * 0.5
        : 0;
      const browRaiseLeft = hasBlendshapes ? Math.min(1, (bs('browOuterUpLeft') + bs('browInnerUp')) * 0.7) : 0;
      const browRaiseRight = hasBlendshapes ? Math.min(1, (bs('browOuterUpRight') + bs('browInnerUp')) * 0.7) : 0;
      const browFurrow = hasBlendshapes ? (bs('browDownLeft') + bs('browDownRight')) * 0.5 : 0;

      const centerX = (leftEyeCenter.x + rightEyeCenter.x + nose.x) / 3;
      const centerY = (leftEyeCenter.y + rightEyeCenter.y + nose.y * 1.1) / 3.1;

      faces.push({
        id: i,
        confidence: 0.96,
        centerX,
        centerY,
        faceScale: interOcular,
        pitch,
        yaw,
        roll,
        leftEyeOpen,
        rightEyeOpen,
        leftWink: leftEyeOpen < 0.35 && rightEyeOpen > 0.6,
        rightWink: rightEyeOpen < 0.35 && leftEyeOpen > 0.6,
        bothBlinking: leftEyeOpen < 0.35 && rightEyeOpen < 0.35,
        pupilX,
        pupilY,
        jawOpen,
        smile,
        browRaiseLeft,
        browRaiseRight,
        browFurrow,
        cheekPuff: bs('cheekPuff'),
        noseTip: { x: nose.x, y: nose.y, z: nose.z },
        leftEyeCenter,
        rightEyeCenter,
        mouthCenter: {
          x: (mouthTop.x + mouthBottom.x) * 0.5,
          y: (mouthTop.y + mouthBottom.y) * 0.5,
        },
        foreheadCenter: { x: forehead.x, y: forehead.y },
        chin: { x: chin.x, y: chin.y },
      });
    }

    return faces;
  }

  dispose() {
    this.landmarker?.close();
    this.landmarker = null;
    this.loadingPromise = null;
  }
}

export const faceLandmarkerService = new FaceLandmarkerService();

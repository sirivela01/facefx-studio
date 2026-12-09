import { FaceLandmarker, FilesetResolver, FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import { TrackedFaceState } from '@/types/studio';

const BASE = import.meta.env.BASE_URL || '/';
const LOCAL_WASM_PATH = `${BASE}mediapipe/wasm`;
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const LOCAL_MODEL_PATH = `${BASE}mediapipe/face_landmarker.task`;
const CDN_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const JAWLINE_INDICES = [
  234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454,
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normVec3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function crossVec3(
  a: [number, number, number],
  b: [number, number, number]
): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

async function assetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

interface MouthBaseline {
  philtrum: number;
  philtrumL: number;
  philtrumR: number;
  width: number;
  upperThickness: number;
  lowerToChin: number;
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
  private mouthBaselines = new Map<number, MouthBaseline>();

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

    const aspect = srcW / Math.max(1, srcH);

    try {
      if (this.detCtx) {
        this.detCtx.drawImage(source, 0, 0, targetW, targetH);
        const result = this.landmarker.detectForVideo(this.detCanvas, ts);
        this.errorStreak = 0;
        return this.parseResult(result, aspect);
      }
      const result = this.landmarker.detectForVideo(source, ts);
      this.errorStreak = 0;
      return this.parseResult(result, aspect);
    } catch {
      this.errorStreak += 1;
      if (this.currentDelegate === 'GPU' && this.errorStreak >= 3) {
        this.errorStreak = 0;
        void this.switchToCpuFallback();
      }
      return [];
    }
  }

  private parseResult(result: FaceLandmarkerResult, aspect = 16 / 9): TrackedFaceState[] {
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

      // Key anatomical landmarks (full 468-478 landmark model)
      const noseTipLm = lm[1];
      const noseBaseLm = lm[2];
      const noseBridgeLm = lm[6];
      const leftNostrilLm = lm[98];
      const rightNostrilLm = lm[327];

      const leftEyeOuter = lm[33];
      const leftEyeInner = lm[133];
      const leftEyeTop = lm[159];
      const leftEyeBottom = lm[145];

      const rightEyeInner = lm[362];
      const rightEyeOuter = lm[263];
      const rightEyeTop = lm[386];
      const rightEyeBottom = lm[374];

      const leftCheekLm = lm[234];
      const rightCheekLm = lm[454];
      const forehead = lm[10];
      const chin = lm[152];
      const upperLipOuterLm = lm[0];
      const mouthTop = lm[13];
      const upperLipLeftLm = lm[37];
      const upperLipRightLm = lm[267];
      const mouthBottom = lm[14];
      const lowerLipOuterLm = lm[17];
      const mouthLeftLm = lm[61];
      const mouthRightLm = lm[291];

      // Use iris center landmarks (468 / 473) blended with eye socket corners for rock-solid eye center
      const leftEyeCenter =
        lm.length >= 478
          ? {
              x: (leftEyeOuter.x + leftEyeInner.x) * 0.35 + lm[468].x * 0.3,
              y: (leftEyeTop.y + leftEyeBottom.y) * 0.35 + lm[468].y * 0.3,
            }
          : {
              x: (leftEyeOuter.x + leftEyeInner.x) * 0.5,
              y: (leftEyeTop.y + leftEyeBottom.y) * 0.5,
            };
      const rightEyeCenter =
        lm.length >= 478
          ? {
              x: (rightEyeOuter.x + rightEyeInner.x) * 0.35 + lm[473].x * 0.3,
              y: (rightEyeTop.y + rightEyeBottom.y) * 0.35 + lm[473].y * 0.3,
            }
          : {
              x: (rightEyeOuter.x + rightEyeInner.x) * 0.5,
              y: (rightEyeTop.y + rightEyeBottom.y) * 0.5,
            };

      const eyeMid = {
        x: (leftEyeCenter.x + rightEyeCenter.x) * 0.5,
        y: (leftEyeCenter.y + rightEyeCenter.y) * 0.5,
      };
      const mouthCenter = {
        x: (mouthTop.x + mouthBottom.x + mouthLeftLm.x + mouthRightLm.x) * 0.25,
        y: (mouthTop.y + mouthBottom.y) * 0.5,
      };

      // Aspect-corrected isotropic distances (so 16:9 and 9:16 produce physically accurate proportions & roll)
      const eyeDxIso = (rightEyeCenter.x - leftEyeCenter.x) * aspect;
      const eyeDyIso = rightEyeCenter.y - leftEyeCenter.y;
      const interOcularIso = Math.max(0.01, Math.hypot(eyeDxIso, eyeDyIso));
      const interOcular = Math.hypot(rightEyeCenter.x - leftEyeCenter.x, rightEyeCenter.y - leftEyeCenter.y);

      const faceWidth = Math.hypot((rightCheekLm.x - leftCheekLm.x) * aspect, rightCheekLm.y - leftCheekLm.y);
      const faceHeight = Math.hypot((chin.x - forehead.x) * aspect, chin.y - forehead.y);
      const eyeToMouthDist = Math.hypot((mouthCenter.x - eyeMid.x) * aspect, mouthCenter.y - eyeMid.y);
      const eyeToNoseDist = Math.hypot((noseTipLm.x - eyeMid.x) * aspect, noseTipLm.y - eyeMid.y);

      // 3D Orthonormal Face Pose Basis in Three.js camera space (+X right, +Y up, +Z toward viewer)
      // Scale X and Z by aspect so pitch/yaw/roll are physically isotropic regardless of frame aspect ratio
      const rawRight = normVec3(
        ((rightCheekLm.x - leftCheekLm.x) * 0.65 + (rightEyeCenter.x - leftEyeCenter.x) * 0.35) * aspect,
        -((rightCheekLm.y - leftCheekLm.y) * 0.65 + (rightEyeCenter.y - leftEyeCenter.y) * 0.35),
        -((rightCheekLm.z - leftCheekLm.z) * aspect)
      );
      const rawUp = normVec3(
        (forehead.x - chin.x) * aspect,
        -(forehead.y - chin.y),
        -(forehead.z - chin.z) * aspect
      );
      const fwdVec = normVec3(...crossVec3(rawRight, rawUp));
      const upVec = normVec3(...crossVec3(fwdVec, rawRight));
      const rightVec = normVec3(...crossVec3(upVec, fwdVec));

      // Extract YXZ Euler angles matching Three.js camera-space Euler('YXZ'):
      // fwdVec = (sin(yaw)*cos(pitch), -sin(pitch), cos(yaw)*cos(pitch))
      const pitchBasis = Math.asin(clamp(-fwdVec[1], -0.92, 0.92));
      const yawBasis = Math.atan2(fwdVec[0], Math.max(0.08, fwdVec[2]));
      const rollBasis = Math.atan2(rightVec[1], rightVec[0]);

      let pitch = pitchBasis;
      let yaw = yawBasis;
      let roll = rollBasis;
      let translationZ = 0;

      const matrixDataRaw = result.facialTransformationMatrixes?.[i]?.data;
      const matrixData = matrixDataRaw ? Array.from(matrixDataRaw) : undefined;
      if (matrixData && matrixData.length >= 16) {
        // MediaPipe column-major 4x4 transformation matrix in camera coords (+X right, +Y up, +Z toward viewer)
        const c0x = matrixData[0];
        const c0y = matrixData[1];
        const c0z = matrixData[2];
        const c2x = matrixData[8];
        const c2y = matrixData[9];
        const c2z = matrixData[10];
        const scale0 = Math.hypot(c0x, c0y, c0z);
        const scale2 = Math.hypot(c2x, c2y, c2z);
        if (scale0 > 1e-4 && scale2 > 1e-4) {
          const fx = c2x / scale2;
          const fy = c2y / scale2;
          const fz = c2z / scale2;
          const rx = c0x / scale0;
          const ry = c0y / scale0;
          const pitchMat = Math.asin(clamp(-fy, -0.92, 0.92));
          const yawMat = Math.atan2(fx, Math.max(0.08, fz));
          const rollMat = Math.atan2(ry, rx);

          // Blend matrix pose with 3D landmark basis (guards against sign flips or jitter)
          pitch = Math.abs(pitchMat - pitchBasis) < 0.65 ? pitchMat * 0.72 + pitchBasis * 0.28 : pitchBasis;
          yaw = Math.abs(yawMat - yawBasis) < 0.65 ? yawMat * 0.72 + yawBasis * 0.28 : yawBasis;
          roll = Math.abs(rollMat - rollBasis) < 0.65 ? rollMat * 0.75 + rollBasis * 0.25 : rollBasis;
          translationZ = matrixData[14];
        }
      }

      // Eye Aspect Ratio (EAR) in aspect-corrected coordinates + MediaPipe blendshapes
      const leftW = Math.max(0.001, Math.hypot((leftEyeInner.x - leftEyeOuter.x) * aspect, leftEyeInner.y - leftEyeOuter.y));
      const leftH = Math.hypot((leftEyeTop.x - leftEyeBottom.x) * aspect, leftEyeTop.y - leftEyeBottom.y);
      const leftEarOpen = clamp((leftH / leftW - 0.14) / 0.19, 0, 1);

      const rightW = Math.max(0.001, Math.hypot((rightEyeOuter.x - rightEyeInner.x) * aspect, rightEyeOuter.y - rightEyeInner.y));
      const rightH = Math.hypot((rightEyeTop.x - rightEyeBottom.x) * aspect, rightEyeTop.y - rightEyeBottom.y);
      const rightEarOpen = clamp((rightH / rightW - 0.14) / 0.19, 0, 1);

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
        pupilX = clamp((lookRight - lookLeft) * 1.8, -1, 1);
        pupilY = clamp((lookUp - lookDown) * 1.8, -1, 1);
      } else if (lm.length >= 478) {
        const irisL = lm[468];
        const relX = ((irisL.x - leftEyeCenter.x) * aspect) / Math.max(0.005, leftW * 0.35);
        const relY = (leftEyeCenter.y - irisL.y) / Math.max(0.005, leftW * 0.22);
        pupilX = clamp(relX, -1, 1);
        pupilY = clamp(relY, -1, 1);
      }

      // Independent Upper Lip, Lower Lip, Speech Shape & Jaw Tracking
      // Project vectors onto the head's own vertical axis so tilt/roll never corrupts lip measurements
      const faceAxisDx = (chin.x - noseBridgeLm.x) * aspect;
      const faceAxisDy = chin.y - noseBridgeLm.y;
      const faceAxisLen = Math.max(0.01, Math.hypot(faceAxisDx, faceAxisDy));
      const fdx = faceAxisDx / faceAxisLen;
      const fdy = faceAxisDy / faceAxisLen;
      const projDown = (a: { x: number; y: number }, b: { x: number; y: number }) =>
        (b.x - a.x) * aspect * fdx + (b.y - a.y) * fdy;

      const curPhiltrum = projDown(noseBaseLm, mouthTop) / interOcularIso;
      const curPhiltrumL = projDown(leftNostrilLm, upperLipLeftLm) / interOcularIso;
      const curPhiltrumR = projDown(rightNostrilLm, upperLipRightLm) / interOcularIso;
      const curMouthWidth =
        Math.hypot((mouthRightLm.x - mouthLeftLm.x) * aspect, mouthRightLm.y - mouthLeftLm.y) / interOcularIso;
      const curUpperThickness = Math.max(0.01, projDown(upperLipOuterLm, mouthTop) / interOcularIso);
      const curLowerToChin = Math.max(0.01, projDown(mouthBottom, chin) / interOcularIso);
      const outerHeightNorm =
        Math.hypot((lowerLipOuterLm.x - upperLipOuterLm.x) * aspect, lowerLipOuterLm.y - upperLipOuterLm.y) /
        interOcularIso;

      const mouthGapIso = Math.hypot((mouthTop.x - mouthBottom.x) * aspect, mouthTop.y - mouthBottom.y);
      const geomOpen = clamp((mouthGapIso / interOcularIso - 0.025) / 0.28, 0, 1);

      const bsJaw = Math.min(1, bs('jawOpen') * 1.45);
      const bsUpperL = bs('mouthUpperUpLeft');
      const bsUpperR = bs('mouthUpperUpRight');
      const bsLowerL = bs('mouthLowerDownLeft');
      const bsLowerR = bs('mouthLowerDownRight');
      const bsSmileL = bs('mouthSmileLeft');
      const bsSmileR = bs('mouthSmileRight');
      const bsFrownL = bs('mouthFrownLeft');
      const bsFrownR = bs('mouthFrownRight');
      const bsStretchL = bs('mouthStretchLeft');
      const bsStretchR = bs('mouthStretchRight');
      const bsPucker = bs('mouthPucker');
      const bsFunnel = bs('mouthFunnel');
      const bsPress = (bs('mouthPressLeft') + bs('mouthPressRight')) * 0.5;
      const bsClose = bs('mouthClose');
      const bsRollUpper = bs('mouthRollUpper');
      const bsRollLower = bs('mouthRollLower');
      const bsShrugUpper = bs('mouthShrugUpper');
      const bsShrugLower = bs('mouthShrugLower');

      let base = this.mouthBaselines.get(i);
      if (!base) {
        base = {
          philtrum: clamp(curPhiltrum, 0.18, 0.42),
          philtrumL: clamp(curPhiltrumL, 0.14, 0.38),
          philtrumR: clamp(curPhiltrumR, 0.14, 0.38),
          width: clamp(curMouthWidth, 0.62, 1.05),
          upperThickness: clamp(curUpperThickness, 0.05, 0.18),
          lowerToChin: clamp(curLowerToChin, 0.32, 0.72),
        };
        this.mouthBaselines.set(i, base);
      } else if (
        geomOpen < 0.06 &&
        bsJaw < 0.08 &&
        bsPucker < 0.14 &&
        bsFunnel < 0.14 &&
        (bsSmileL + bsSmileR) * 0.5 < 0.18
      ) {
        base.philtrum = base.philtrum * 0.94 + clamp(curPhiltrum, 0.18, 0.42) * 0.06;
        base.philtrumL = base.philtrumL * 0.94 + clamp(curPhiltrumL, 0.14, 0.38) * 0.06;
        base.philtrumR = base.philtrumR * 0.94 + clamp(curPhiltrumR, 0.14, 0.38) * 0.06;
        base.width = base.width * 0.94 + clamp(curMouthWidth, 0.62, 1.05) * 0.06;
        base.upperThickness = base.upperThickness * 0.94 + clamp(curUpperThickness, 0.05, 0.18) * 0.06;
        base.lowerToChin = base.lowerToChin * 0.94 + clamp(curLowerToChin, 0.32, 0.72) * 0.06;
      }

      const geomUpperLiftC = clamp((base.philtrum - curPhiltrum) / 0.11, 0, 1.25);
      const geomUpperLiftL = clamp((base.philtrumL - curPhiltrumL) / 0.10, 0, 1.25);
      const geomUpperLiftR = clamp((base.philtrumR - curPhiltrumR) / 0.10, 0, 1.25);
      const geomWidthRel = clamp(curMouthWidth / Math.max(0.4, base.width), 0.55, 1.42);
      const geomPucker = clamp((0.92 - geomWidthRel) / 0.28, 0, 1);
      const geomStretch = clamp((geomWidthRel - 1.04) / 0.24, 0, 1);
      const geomLowerDrop = clamp((base.lowerToChin - curLowerToChin) / 0.14, 0, 1.2);
      const geomUpperCompress = clamp((base.upperThickness - curUpperThickness) / Math.max(0.03, base.upperThickness * 0.65), 0, 1);

      const cornerMid = {
        x: (mouthLeftLm.x + mouthRightLm.x) * 0.5,
        y: (mouthLeftLm.y + mouthRightLm.y) * 0.5,
      };
      // Positive curvature when mouth corners pull above the upper-lip-corner baseline (smile), negative on frown
      const cornerCurvGeom = clamp((-projDown(upperLipOuterLm, cornerMid) / interOcularIso + 0.06) * 4.5, -1, 1);

      const pucker = clamp(hasBlendshapes ? Math.max(bsPucker * 1.35, geomPucker * 0.95) : geomPucker, 0, 1.15);
      const funnel = clamp(hasBlendshapes ? Math.max(bsFunnel * 1.35, geomOpen * geomPucker * 0.85) : geomOpen * geomPucker, 0, 1.15);
      const lipCompress = clamp(
        hasBlendshapes
          ? Math.max(bsPress * 1.5, bsClose * 0.35, (bsRollUpper + bsRollLower) * 0.55, geomUpperCompress * 0.7) *
              clamp(1 - geomOpen * 3.8, 0, 1)
          : geomUpperCompress * clamp(1 - geomOpen * 3.8, 0, 1),
        0,
        1.1
      );
      const upperLipShrug = clamp(hasBlendshapes ? Math.max(bsShrugUpper, bsRollUpper) : geomUpperCompress * 0.7, 0, 1.1);
      const lowerLipTuck = clamp(
        hasBlendshapes ? Math.max(bsRollLower * 1.55, bsShrugLower * 0.95) * (1 - bsJaw * 0.45) : 0,
        0,
        1.1
      );

      const upperLipUpLeft = clamp(
        hasBlendshapes
          ? Math.max(bsUpperL * 2.15, geomUpperLiftL * 1.2, geomUpperLiftC * 0.95) + funnel * 0.34 + bsSmileL * 0.25
          : Math.max(geomUpperLiftL * 1.2, geomUpperLiftC * 0.95),
        0,
        1.35
      );
      const upperLipUpRight = clamp(
        hasBlendshapes
          ? Math.max(bsUpperR * 2.15, geomUpperLiftR * 1.2, geomUpperLiftC * 0.95) + funnel * 0.34 + bsSmileR * 0.25
          : Math.max(geomUpperLiftR * 1.2, geomUpperLiftC * 0.95),
        0,
        1.35
      );
      const upperLipRaise = clamp(
        Math.max((upperLipUpLeft + upperLipUpRight) * 0.5, geomUpperLiftC * 1.25),
        0,
        1.35
      );

      const jawOpen = hasBlendshapes ? Math.max(bsJaw, geomOpen) : geomOpen;
      const lowerLipDownLeft = clamp(
        hasBlendshapes ? Math.max(bsLowerL * 1.75, geomLowerDrop * 1.05, jawOpen * 0.85) : Math.max(geomLowerDrop, geomOpen * 0.9),
        0,
        1.35
      );
      const lowerLipDownRight = clamp(
        hasBlendshapes ? Math.max(bsLowerR * 1.75, geomLowerDrop * 1.05, jawOpen * 0.85) : Math.max(geomLowerDrop, geomOpen * 0.9),
        0,
        1.35
      );
      const lowerLipDrop = (lowerLipDownLeft + lowerLipDownRight) * 0.5;

      const smileLeft = clamp(hasBlendshapes ? bsSmileL : Math.max(0, cornerCurvGeom * 0.7), 0, 1.1);
      const smileRight = clamp(hasBlendshapes ? bsSmileR : Math.max(0, cornerCurvGeom * 0.7), 0, 1.1);
      const smile = (smileLeft + smileRight) * 0.5;
      const stretchLeft = clamp(hasBlendshapes ? Math.max(bsStretchL * 1.25, geomStretch * 0.85) : geomStretch, 0, 1.1);
      const stretchRight = clamp(hasBlendshapes ? Math.max(bsStretchR * 1.25, geomStretch * 0.85) : geomStretch, 0, 1.1);
      const lipCurvature = clamp(
        cornerCurvGeom * 0.45 + smile * 0.65 - (hasBlendshapes ? (bsFrownL + bsFrownR) * 0.55 : 0),
        -1,
        1
      );

      const avgStretch = (stretchLeft + stretchRight) * 0.5;
      let viseme: TrackedFaceState['mouth'] extends infer T
        ? T extends { viseme: infer V }
          ? V
          : never
        : never = 'rest';
      if (geomOpen < 0.08 && lipCompress > 0.44) {
        viseme = 'M/B/P';
      } else if (geomOpen < 0.28 && (lowerLipTuck > 0.24 || (upperLipRaise > 0.24 && bsRollLower > 0.14))) {
        viseme = 'F/V';
      } else if (pucker > 0.32 && geomOpen < 0.34 && geomWidthRel < 0.94) {
        viseme = 'U';
      } else if ((funnel > 0.26 || pucker > 0.24) && geomOpen >= 0.2) {
        viseme = 'O';
      } else if (avgStretch > 0.26 || (geomWidthRel > 1.06 && geomOpen >= 0.07 && smile > 0.16)) {
        viseme = 'E/I';
      } else if (jawOpen >= 0.22 || upperLipRaise >= 0.28) {
        viseme = 'A';
      }

      const browRaiseLeft = hasBlendshapes ? Math.min(1, (bs('browOuterUpLeft') + bs('browInnerUp')) * 0.7) : 0;
      const browRaiseRight = hasBlendshapes ? Math.min(1, (bs('browOuterUpRight') + bs('browInnerUp')) * 0.7) : 0;
      const browFurrow = hasBlendshapes ? (bs('browDownLeft') + bs('browDownRight')) * 0.5 : 0;

      const centerX = (leftEyeCenter.x + rightEyeCenter.x + noseTipLm.x) / 3;
      const centerY = (leftEyeCenter.y + rightEyeCenter.y + noseTipLm.y * 1.1) / 3.1;

      const confidence = clamp(
        0.55 +
          (hasBlendshapes ? 0.18 : 0) +
          (matrixData ? 0.15 : 0) +
          (lm.length >= 478 ? 0.1 : 0),
        0,
        0.99
      );

      faces.push({
        id: i,
        confidence,
        centerX,
        centerY,
        faceScale: interOcular,
        faceWidth,
        faceHeight,
        eyeToMouthDist,
        eyeToNoseDist,
        translationZ,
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
        mouth: {
          upperLipUpLeft,
          upperLipUpRight,
          upperLipRaise,
          upperLipShrug,
          lowerLipDownLeft,
          lowerLipDownRight,
          lowerLipDrop,
          lowerLipTuck,
          mouthOpen: geomOpen,
          mouthWidth: geomWidthRel,
          mouthHeight: outerHeightNorm,
          lipCurvature,
          smileLeft,
          smileRight,
          stretchLeft,
          stretchRight,
          pucker,
          funnel,
          lipCompress,
          viseme,
          upperLipOuter: { x: upperLipOuterLm.x, y: upperLipOuterLm.y },
          upperLipInner: { x: mouthTop.x, y: mouthTop.y },
          lowerLipInner: { x: mouthBottom.x, y: mouthBottom.y },
          lowerLipOuter: { x: lowerLipOuterLm.x, y: lowerLipOuterLm.y },
        },
        noseTip: { x: noseTipLm.x, y: noseTipLm.y, z: noseTipLm.z },
        noseBridge: { x: noseBridgeLm.x, y: noseBridgeLm.y, z: noseBridgeLm.z },
        leftNostril: { x: leftNostrilLm.x, y: leftNostrilLm.y },
        rightNostril: { x: rightNostrilLm.x, y: rightNostrilLm.y },
        leftEyeCenter,
        rightEyeCenter,
        mouthCenter,
        mouthLeft: { x: mouthLeftLm.x, y: mouthLeftLm.y },
        mouthRight: { x: mouthRightLm.x, y: mouthRightLm.y },
        leftCheek: { x: leftCheekLm.x, y: leftCheekLm.y },
        rightCheek: { x: rightCheekLm.x, y: rightCheekLm.y },
        foreheadCenter: { x: forehead.x, y: forehead.y },
        chin: { x: chin.x, y: chin.y },
        jawline: JAWLINE_INDICES.map((idx) => ({ x: lm[idx].x, y: lm[idx].y })),
        landmarks: lm.map((p) => ({ x: p.x, y: p.y, z: p.z })),
        transformMatrix: matrixData,
      });
    }

    return faces;
  }

  dispose() {
    this.landmarker?.close();
    this.landmarker = null;
    this.loadingPromise = null;
    this.mouthBaselines.clear();
  }
}

export const faceLandmarkerService = new FaceLandmarkerService();

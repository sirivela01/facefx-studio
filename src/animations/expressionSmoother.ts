import { TrackedFaceState, TrackedLandmarkPoint } from '@/types/studio';
import { OneEuroFilter } from '@/animations/oneEuroFilter';

export interface SmoothedExpressionState {
  centerX: number;
  centerY: number;
  eyeMidX: number;
  eyeMidY: number;
  eyeSpanX: number;
  eyeSpanY: number;
  faceScale: number;
  faceWidth?: number;
  faceHeight?: number;
  eyeToMouthDist?: number;
  eyeToNoseDist?: number;
  translationZ?: number;
  confidence?: number;
  pitch: number;
  yaw: number;
  roll: number;
  leftEyeOpen: number;
  rightEyeOpen: number;
  leftWink: boolean;
  rightWink: boolean;
  bothBlinking: boolean;
  pupilX: number;
  pupilY: number;
  jawOpen: number;
  smile: number;
  browRaiseLeft: number;
  browRaiseRight: number;
  browFurrow: number;
  leftEyeCenter?: { x: number; y: number };
  rightEyeCenter?: { x: number; y: number };
  noseBridge?: { x: number; y: number; z: number };
  noseTip?: { x: number; y: number; z: number };
  mouthCenter?: { x: number; y: number };
  mouthLeft?: { x: number; y: number };
  mouthRight?: { x: number; y: number };
  leftCheek?: { x: number; y: number };
  rightCheek?: { x: number; y: number };
  foreheadCenter?: { x: number; y: number };
  chin?: { x: number; y: number };
  jawline?: { x: number; y: number }[];
  landmarks?: TrackedLandmarkPoint[];
}

interface FilterBank {
  centerX: OneEuroFilter;
  centerY: OneEuroFilter;
  eyeMidX: OneEuroFilter;
  eyeMidY: OneEuroFilter;
  eyeSpanX: OneEuroFilter;
  eyeSpanY: OneEuroFilter;
  faceScale: OneEuroFilter;
  faceWidth: OneEuroFilter;
  faceHeight: OneEuroFilter;
  eyeToMouthDist: OneEuroFilter;
  eyeToNoseDist: OneEuroFilter;
  translationZ: OneEuroFilter;
  pitch: OneEuroFilter;
  yaw: OneEuroFilter;
  roll: OneEuroFilter;
  leftEyeX: OneEuroFilter;
  leftEyeY: OneEuroFilter;
  rightEyeX: OneEuroFilter;
  rightEyeY: OneEuroFilter;
  noseBridgeX: OneEuroFilter;
  noseBridgeY: OneEuroFilter;
  noseTipX: OneEuroFilter;
  noseTipY: OneEuroFilter;
  mouthX: OneEuroFilter;
  mouthY: OneEuroFilter;
  cheekLX: OneEuroFilter;
  cheekLY: OneEuroFilter;
  cheekRX: OneEuroFilter;
  cheekRY: OneEuroFilter;
  foreheadX: OneEuroFilter;
  foreheadY: OneEuroFilter;
  chinX: OneEuroFilter;
  chinY: OneEuroFilter;
  leftEyeOpen: OneEuroFilter;
  rightEyeOpen: OneEuroFilter;
  pupilX: OneEuroFilter;
  pupilY: OneEuroFilter;
  jawOpen: OneEuroFilter;
  smile: OneEuroFilter;
  browRaiseLeft: OneEuroFilter;
  browRaiseRight: OneEuroFilter;
  browFurrow: OneEuroFilter;
}

function createFilterBank(): FilterBank {
  // Position & orientation: ultra-steady at rest (minCutoff 1.4-1.8) + instant high-speed response (beta 0.12-0.2)
  const pose = () => new OneEuroFilter(1.6, 0.18, 1.0);
  const rot = () => new OneEuroFilter(1.5, 0.14, 1.0);
  const prop = () => new OneEuroFilter(1.1, 0.08, 1.0);
  const expr = () => new OneEuroFilter(2.4, 0.12, 1.0);
  const eye = () => new OneEuroFilter(4.5, 0.25, 1.0);
  return {
    centerX: pose(),
    centerY: pose(),
    eyeMidX: pose(),
    eyeMidY: pose(),
    eyeSpanX: prop(),
    eyeSpanY: prop(),
    faceScale: prop(),
    faceWidth: prop(),
    faceHeight: prop(),
    eyeToMouthDist: prop(),
    eyeToNoseDist: prop(),
    translationZ: prop(),
    pitch: rot(),
    yaw: rot(),
    roll: rot(),
    leftEyeX: pose(),
    leftEyeY: pose(),
    rightEyeX: pose(),
    rightEyeY: pose(),
    noseBridgeX: pose(),
    noseBridgeY: pose(),
    noseTipX: pose(),
    noseTipY: pose(),
    mouthX: pose(),
    mouthY: pose(),
    cheekLX: prop(),
    cheekLY: prop(),
    cheekRX: prop(),
    cheekRY: prop(),
    foreheadX: prop(),
    foreheadY: prop(),
    chinX: pose(),
    chinY: pose(),
    leftEyeOpen: eye(),
    rightEyeOpen: eye(),
    pupilX: expr(),
    pupilY: expr(),
    jawOpen: expr(),
    smile: expr(),
    browRaiseLeft: expr(),
    browRaiseRight: expr(),
    browFurrow: expr(),
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Smooths raw MediaPipe 478-landmark states via adaptive One Euro Filters with
 * hysteresis blink/wink states and 1400ms occlusion hold so masks lock tightly
 * without shaking, lagging, or dropping during movement.
 */
export class ExpressionSmoother {
  private states = new Map<number, SmoothedExpressionState>();
  private banks = new Map<number, FilterBank>();
  private lastSeen = new Map<number, number>();

  update(raw: TrackedFaceState, nowMs = performance.now()): SmoothedExpressionState {
    let bank = this.banks.get(raw.id);
    if (!bank) {
      bank = createFilterBank();
      this.banks.set(raw.id, bank);
    }

    const prev = this.states.get(raw.id);
    const rawEyeMidX = (raw.leftEyeCenter.x + raw.rightEyeCenter.x) * 0.5;
    const rawEyeMidY = (raw.leftEyeCenter.y + raw.rightEyeCenter.y) * 0.5;
    const rawEyeSpanX = raw.rightEyeCenter.x - raw.leftEyeCenter.x;
    const rawEyeSpanY = raw.rightEyeCenter.y - raw.leftEyeCenter.y;

    const leftEyeOpen = clamp(bank.leftEyeOpen.filter(raw.leftEyeOpen, nowMs), 0, 1);
    const rightEyeOpen = clamp(bank.rightEyeOpen.filter(raw.rightEyeOpen, nowMs), 0, 1);

    const closeThresh = 0.34;
    const openThresh = 0.52;
    const leftClosed = prev && (prev.leftWink || prev.bothBlinking)
      ? leftEyeOpen < openThresh
      : leftEyeOpen < closeThresh;
    const rightClosed = prev && (prev.rightWink || prev.bothBlinking)
      ? rightEyeOpen < openThresh
      : rightEyeOpen < closeThresh;

    const bothBlinking = leftClosed && rightClosed;
    const leftWink = leftClosed && !rightClosed && rightEyeOpen > 0.55;
    const rightWink = rightClosed && !leftClosed && leftEyeOpen > 0.55;

    const next: SmoothedExpressionState = {
      centerX: bank.centerX.filter(raw.centerX, nowMs),
      centerY: bank.centerY.filter(raw.centerY, nowMs),
      eyeMidX: bank.eyeMidX.filter(rawEyeMidX, nowMs),
      eyeMidY: bank.eyeMidY.filter(rawEyeMidY, nowMs),
      eyeSpanX: bank.eyeSpanX.filter(rawEyeSpanX, nowMs),
      eyeSpanY: bank.eyeSpanY.filter(rawEyeSpanY, nowMs),
      faceScale: bank.faceScale.filter(raw.faceScale, nowMs),
      faceWidth: bank.faceWidth.filter(raw.faceWidth, nowMs),
      faceHeight: bank.faceHeight.filter(raw.faceHeight, nowMs),
      eyeToMouthDist: bank.eyeToMouthDist.filter(raw.eyeToMouthDist, nowMs),
      eyeToNoseDist: bank.eyeToNoseDist.filter(raw.eyeToNoseDist, nowMs),
      translationZ: bank.translationZ.filter(raw.translationZ, nowMs),
      confidence: raw.confidence,
      pitch: bank.pitch.filter(raw.pitch, nowMs),
      yaw: bank.yaw.filter(raw.yaw, nowMs),
      roll: bank.roll.filter(raw.roll, nowMs),
      leftEyeOpen,
      rightEyeOpen,
      leftWink,
      rightWink,
      bothBlinking,
      pupilX: clamp(bank.pupilX.filter(raw.pupilX, nowMs), -1, 1),
      pupilY: clamp(bank.pupilY.filter(raw.pupilY, nowMs), -1, 1),
      jawOpen: clamp(bank.jawOpen.filter(raw.jawOpen, nowMs), 0, 1),
      smile: clamp(bank.smile.filter(raw.smile, nowMs), 0, 1),
      browRaiseLeft: clamp(bank.browRaiseLeft.filter(raw.browRaiseLeft, nowMs), 0, 1),
      browRaiseRight: clamp(bank.browRaiseRight.filter(raw.browRaiseRight, nowMs), 0, 1),
      browFurrow: clamp(bank.browFurrow.filter(raw.browFurrow, nowMs), 0, 1),
      leftEyeCenter: {
        x: bank.leftEyeX.filter(raw.leftEyeCenter.x, nowMs),
        y: bank.leftEyeY.filter(raw.leftEyeCenter.y, nowMs),
      },
      rightEyeCenter: {
        x: bank.rightEyeX.filter(raw.rightEyeCenter.x, nowMs),
        y: bank.rightEyeY.filter(raw.rightEyeCenter.y, nowMs),
      },
      noseBridge: {
        x: bank.noseBridgeX.filter(raw.noseBridge.x, nowMs),
        y: bank.noseBridgeY.filter(raw.noseBridge.y, nowMs),
        z: raw.noseBridge.z,
      },
      noseTip: {
        x: bank.noseTipX.filter(raw.noseTip.x, nowMs),
        y: bank.noseTipY.filter(raw.noseTip.y, nowMs),
        z: raw.noseTip.z,
      },
      mouthCenter: {
        x: bank.mouthX.filter(raw.mouthCenter.x, nowMs),
        y: bank.mouthY.filter(raw.mouthCenter.y, nowMs),
      },
      mouthLeft: raw.mouthLeft,
      mouthRight: raw.mouthRight,
      leftCheek: {
        x: bank.cheekLX.filter(raw.leftCheek.x, nowMs),
        y: bank.cheekLY.filter(raw.leftCheek.y, nowMs),
      },
      rightCheek: {
        x: bank.cheekRX.filter(raw.rightCheek.x, nowMs),
        y: bank.cheekRY.filter(raw.rightCheek.y, nowMs),
      },
      foreheadCenter: {
        x: bank.foreheadX.filter(raw.foreheadCenter.x, nowMs),
        y: bank.foreheadY.filter(raw.foreheadCenter.y, nowMs),
      },
      chin: {
        x: bank.chinX.filter(raw.chin.x, nowMs),
        y: bank.chinY.filter(raw.chin.y, nowMs),
      },
      jawline: raw.jawline,
      landmarks: raw.landmarks,
    };

    this.states.set(raw.id, next);
    this.lastSeen.set(raw.id, nowMs);
    return next;
  }

  /**
   * Temporary occlusion hold: keeps last valid smoothed pose up to 1400ms
   * during quick head turns, hand occlusion, or brief MediaPipe stalls while recording.
   */
  getWithOcclusionHold(id = 0, nowMs = performance.now()): SmoothedExpressionState | null {
    const seen = this.lastSeen.get(id);
    const prev = this.states.get(id);
    if (!seen || !prev) return null;
    const elapsed = nowMs - seen;
    if (elapsed > 1400) return null;
    if (elapsed <= 350) return prev;

    const relaxT = clamp((elapsed - 350) / 700, 0, 1);
    return {
      ...prev,
      leftEyeOpen: lerp(prev.leftEyeOpen, 1, relaxT * 0.6),
      rightEyeOpen: lerp(prev.rightEyeOpen, 1, relaxT * 0.6),
      bothBlinking: false,
      leftWink: false,
      rightWink: false,
      jawOpen: lerp(prev.jawOpen, 0, relaxT * 0.7),
    };
  }

  /**
   * Holds all recently seen tracked faces up to 1400ms so re-indexed or multi-face
   * locks never flicker off during video capture.
   */
  getAllWithOcclusionHold(nowMs = performance.now()): SmoothedExpressionState[] {
    const held: SmoothedExpressionState[] = [];
    for (const id of this.states.keys()) {
      const state = this.getWithOcclusionHold(id, nowMs);
      if (state) held.push(state);
    }
    return held;
  }

  reset() {
    this.states.clear();
    this.banks.clear();
    this.lastSeen.clear();
  }
}

import { TrackedFaceState } from '@/types/studio';

export interface SmoothedExpressionState {
  centerX: number;
  centerY: number;
  eyeMidX: number;
  eyeMidY: number;
  eyeSpanX: number;
  eyeSpanY: number;
  faceScale: number;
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
}

const DEFAULT_SMOOTHED: SmoothedExpressionState = {
  centerX: 0.5,
  centerY: 0.48,
  eyeMidX: 0.5,
  eyeMidY: 0.45,
  eyeSpanX: 0.2,
  eyeSpanY: 0,
  faceScale: 0.2,
  pitch: 0,
  yaw: 0,
  roll: 0,
  leftEyeOpen: 1,
  rightEyeOpen: 1,
  leftWink: false,
  rightWink: false,
  bothBlinking: false,
  pupilX: 0,
  pupilY: 0,
  jawOpen: 0,
  smile: 0,
  browRaiseLeft: 0,
  browRaiseRight: 0,
  browFurrow: 0,
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Smooths raw MediaPipe face landmarks + blendshapes with anti-flicker hysteresis
 * for natural blinking, independent winking, gaze tracking, and head pose.
 */
export class ExpressionSmoother {
  private states = new Map<number, SmoothedExpressionState>();
  private lastSeen = new Map<number, number>();

  update(raw: TrackedFaceState, nowMs = performance.now()): SmoothedExpressionState {
    const rawEyeMidX = (raw.leftEyeCenter.x + raw.rightEyeCenter.x) * 0.5;
    const rawEyeMidY = (raw.leftEyeCenter.y + raw.rightEyeCenter.y) * 0.5;
    const rawEyeSpanX = raw.rightEyeCenter.x - raw.leftEyeCenter.x;
    const rawEyeSpanY = raw.rightEyeCenter.y - raw.leftEyeCenter.y;

    const prev = this.states.get(raw.id) ?? {
      ...DEFAULT_SMOOTHED,
      centerX: raw.centerX,
      centerY: raw.centerY,
      eyeMidX: rawEyeMidX,
      eyeMidY: rawEyeMidY,
      eyeSpanX: rawEyeSpanX,
      eyeSpanY: rawEyeSpanY,
      faceScale: raw.faceScale,
      pitch: raw.pitch,
      yaw: raw.yaw,
      roll: raw.roll,
    };

    // Velocity-adaptive pose smoothing: rock-steady when still, instant lock on fast turns/zoom
    const posDelta = Math.hypot(rawEyeMidX - prev.eyeMidX, rawEyeMidY - prev.eyeMidY);
    const rotDelta = Math.max(
      Math.abs(raw.yaw - prev.yaw),
      Math.abs(raw.pitch - prev.pitch),
      Math.abs(raw.roll - prev.roll)
    );
    const scaleDelta = Math.abs(raw.faceScale - prev.faceScale);
    const motionFactor = clamp(Math.max(posDelta * 18, rotDelta * 3.2), 0, 1);
    const poseAlpha = lerp(0.32, 0.86, motionFactor);
    const scaleAlpha = lerp(0.26, 0.78, clamp(scaleDelta * 22, 0, 1));

    const exprAlpha = 0.68;
    const eyeAlpha = 0.84; // snappy blink response on fast natural blinks

    const leftEyeOpen = clamp(lerp(prev.leftEyeOpen, raw.leftEyeOpen, eyeAlpha), 0, 1);
    const rightEyeOpen = clamp(lerp(prev.rightEyeOpen, raw.rightEyeOpen, eyeAlpha), 0, 1);

    // Hysteresis for blink / wink booleans
    const closeThresh = 0.34;
    const openThresh = 0.52;
    const leftClosed = prev.leftWink || prev.bothBlinking
      ? leftEyeOpen < openThresh
      : leftEyeOpen < closeThresh;
    const rightClosed = prev.rightWink || prev.bothBlinking
      ? rightEyeOpen < openThresh
      : rightEyeOpen < closeThresh;

    const bothBlinking = leftClosed && rightClosed;
    const leftWink = leftClosed && !rightClosed && rightEyeOpen > 0.55;
    const rightWink = rightClosed && !leftClosed && leftEyeOpen > 0.55;

    const next: SmoothedExpressionState = {
      centerX: lerp(prev.centerX, raw.centerX, poseAlpha),
      centerY: lerp(prev.centerY, raw.centerY, poseAlpha),
      eyeMidX: lerp(prev.eyeMidX, rawEyeMidX, poseAlpha),
      eyeMidY: lerp(prev.eyeMidY, rawEyeMidY, poseAlpha),
      eyeSpanX: lerp(prev.eyeSpanX, rawEyeSpanX, scaleAlpha),
      eyeSpanY: lerp(prev.eyeSpanY, rawEyeSpanY, scaleAlpha),
      faceScale: lerp(prev.faceScale, raw.faceScale, scaleAlpha),
      pitch: lerp(prev.pitch, raw.pitch, poseAlpha),
      yaw: lerp(prev.yaw, raw.yaw, poseAlpha),
      roll: lerp(prev.roll, raw.roll, poseAlpha),
      leftEyeOpen,
      rightEyeOpen,
      leftWink,
      rightWink,
      bothBlinking,
      pupilX: clamp(lerp(prev.pupilX, raw.pupilX, 0.55), -1, 1),
      pupilY: clamp(lerp(prev.pupilY, raw.pupilY, 0.55), -1, 1),
      jawOpen: clamp(lerp(prev.jawOpen, raw.jawOpen, exprAlpha), 0, 1),
      smile: clamp(lerp(prev.smile, raw.smile, exprAlpha), 0, 1),
      browRaiseLeft: clamp(lerp(prev.browRaiseLeft, raw.browRaiseLeft, exprAlpha), 0, 1),
      browRaiseRight: clamp(lerp(prev.browRaiseRight, raw.browRaiseRight, exprAlpha), 0, 1),
      browFurrow: clamp(lerp(prev.browFurrow, raw.browFurrow, exprAlpha), 0, 1),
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

    // Gently relax active blink/mouth extremes toward neutral while holding head pose steady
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
    this.lastSeen.clear();
  }
}

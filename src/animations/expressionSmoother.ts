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

    // Pose & position smoothing (responsive yet jitter-free)
    const poseAlpha = 0.42;
    const exprAlpha = 0.52;
    const eyeAlpha = 0.65; // snappy blink response without jitter

    // Anti-flicker deadband on subtle eye noise when wide open
    const rawLeft = raw.leftEyeOpen > 0.88 && prev.leftEyeOpen > 0.88
      ? lerp(prev.leftEyeOpen, 1.0, 0.25)
      : raw.leftEyeOpen;
    const rawRight = raw.rightEyeOpen > 0.88 && prev.rightEyeOpen > 0.88
      ? lerp(prev.rightEyeOpen, 1.0, 0.25)
      : raw.rightEyeOpen;

    const leftEyeOpen = clamp(lerp(prev.leftEyeOpen, rawLeft, eyeAlpha), 0, 1);
    const rightEyeOpen = clamp(lerp(prev.rightEyeOpen, rawRight, eyeAlpha), 0, 1);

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
      eyeSpanX: lerp(prev.eyeSpanX, rawEyeSpanX, 0.38),
      eyeSpanY: lerp(prev.eyeSpanY, rawEyeSpanY, 0.38),
      faceScale: lerp(prev.faceScale, raw.faceScale, 0.35),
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
   * Temporary occlusion hold: keeps last valid smoothed pose briefly (up to 450ms)
   * if face detection momentarily drops a frame.
   */
  getWithOcclusionHold(id = 0, nowMs = performance.now()): SmoothedExpressionState | null {
    const seen = this.lastSeen.get(id);
    if (!seen || nowMs - seen > 450) return null;
    return this.states.get(id) ?? null;
  }

  reset() {
    this.states.clear();
    this.lastSeen.clear();
  }
}

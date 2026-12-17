import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import { OneEuroFilter } from '@/animations/oneEuroFilter';
import { EyeContactConfig, EyeContactPreset, IrisStyleId } from '@/types/studio';

export interface IrisStyleSpec {
  id: IrisStyleId;
  label: string;
  imageUrl?: string;
  outerColor: string;
  midColor: string;
  innerColor: string;
  limbalColor: string;
  fiberColor: string;
  swatchGradient: string;
}

const IRIS_BASE = `${import.meta.env.BASE_URL || '/'}assets/irises`;

export const EYE_CONTACT_PRESET_STRENGTH: Record<Exclude<EyeContactPreset, 'custom'>, number> = {
  off: 0,
  low: 38,
  medium: 72,
  high: 95,
};

export const IRIS_STYLE_CATALOG: IrisStyleSpec[] = [
  {
    id: 'original',
    label: 'Original Eyes',
    outerColor: '#4b5563',
    midColor: '#6b7280',
    innerColor: '#9ca3af',
    limbalColor: '#1f2937',
    fiberColor: 'rgba(255,255,255,0.2)',
    swatchGradient: 'radial-gradient(circle, #111827 24%, #6b7280 55%, #1f2937 95%)',
  },
  {
    id: 'natural-blue',
    label: 'Natural Blue',
    imageUrl: `${IRIS_BASE}/natural-blue.png`,
    outerColor: '#1d4ed8',
    midColor: '#3b82f6',
    innerColor: '#93c5fd',
    limbalColor: '#0f172a',
    fiberColor: 'rgba(219, 234, 254, 0.42)',
    swatchGradient: 'radial-gradient(circle, #0b0f19 23%, #93c5fd 36%, #2563eb 68%, #0f172a 96%)',
  },
  {
    id: 'emerald-green',
    label: 'Emerald Green',
    imageUrl: `${IRIS_BASE}/emerald-green.png`,
    outerColor: '#047857',
    midColor: '#10b981',
    innerColor: '#a7f3d0',
    limbalColor: '#064e3b',
    fiberColor: 'rgba(236, 253, 245, 0.38)',
    swatchGradient: 'radial-gradient(circle, #06130e 23%, #a7f3d0 35%, #059669 68%, #022c22 96%)',
  },
  {
    id: 'warm-brown',
    label: 'Warm Brown',
    imageUrl: `${IRIS_BASE}/warm-brown.png`,
    outerColor: '#5c2d16',
    midColor: '#854d0e',
    innerColor: '#d97706',
    limbalColor: '#29150a',
    fiberColor: 'rgba(254, 243, 199, 0.3)',
    swatchGradient: 'radial-gradient(circle, #0c0704 23%, #d97706 36%, #78350f 70%, #29150a 96%)',
  },
  {
    id: 'royal-purple',
    label: 'Violet Purple',
    imageUrl: `${IRIS_BASE}/royal-purple.png`,
    outerColor: '#6d28d9',
    midColor: '#8b5cf6',
    innerColor: '#ddd6fe',
    limbalColor: '#2e1065',
    fiberColor: 'rgba(245, 243, 255, 0.38)',
    swatchGradient: 'radial-gradient(circle, #0f071c 23%, #ddd6fe 35%, #7c3aed 68%, #2e1065 96%)',
  },
  {
    id: 'light-grey',
    label: 'Light Grey',
    imageUrl: `${IRIS_BASE}/light-grey.png`,
    outerColor: '#64748b',
    midColor: '#94a3b8',
    innerColor: '#e2e8f0',
    limbalColor: '#334155',
    fiberColor: 'rgba(248, 250, 252, 0.45)',
    swatchGradient: 'radial-gradient(circle, #0f172a 23%, #e2e8f0 36%, #94a3b8 68%, #334155 96%)',
  },
  {
    id: 'golden-amber',
    label: 'Golden Amber',
    imageUrl: `${IRIS_BASE}/golden-amber.png`,
    outerColor: '#b45309',
    midColor: '#f59e0b',
    innerColor: '#fde68a',
    limbalColor: '#451a03',
    fiberColor: 'rgba(254, 249, 195, 0.45)',
    swatchGradient: 'radial-gradient(circle, #140b02 23%, #fde68a 36%, #d97706 68%, #451a03 96%)',
  },
  {
    id: 'forest-hazel',
    label: 'Forest Hazel',
    imageUrl: `${IRIS_BASE}/forest-hazel.png`,
    outerColor: '#3f6212',
    midColor: '#84cc16',
    innerColor: '#ca8a04',
    limbalColor: '#1a2e05',
    fiberColor: 'rgba(254, 240, 138, 0.34)',
    swatchGradient: 'radial-gradient(circle, #0c1204 23%, #ca8a04 38%, #4d7c0f 70%, #1a2e05 96%)',
  },
  {
    id: 'ocean-cyan',
    label: 'Ocean Cyan',
    imageUrl: `${IRIS_BASE}/ocean-cyan.png`,
    outerColor: '#0e7490',
    midColor: '#06b6d4',
    innerColor: '#a5f3fc',
    limbalColor: '#083344',
    fiberColor: 'rgba(207, 250, 254, 0.44)',
    swatchGradient: 'radial-gradient(circle, #04151c 23%, #a5f3fc 36%, #0891b2 68%, #083344 96%)',
  },
  {
    id: 'deep-brown',
    label: 'Deep Brown',
    imageUrl: `${IRIS_BASE}/deep-brown.png`,
    outerColor: '#451a03',
    midColor: '#78350f',
    innerColor: '#b45309',
    limbalColor: '#1c0a02',
    fiberColor: 'rgba(253, 230, 138, 0.28)',
    swatchGradient: 'radial-gradient(circle, #0a0401 23%, #b45309 35%, #5c2d16 68%, #1c0a02 96%)',
  },
];

// MediaPipe FaceLandmarker 16-point eyelid contours
const LEFT_EYE_CONTOUR = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE_CONTOUR = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function toScreen(
  nx: number,
  ny: number,
  w: number,
  h: number,
  mirrored: boolean,
  zoom: number
): [number, number] {
  const zx = 0.5 + (nx - 0.5) * zoom;
  const zy = 0.5 + (ny - 0.5) * zoom;
  return [(mirrored ? 1 - zx : zx) * w, zy * h];
}

interface SmoothEyeTrack {
  irisXFilter: OneEuroFilter;
  irisYFilter: OneEuroFilter;
  dxFilter: OneEuroFilter;
  dyFilter: OneEuroFilter;
  rxFilter: OneEuroFilter;
  ryFilter: OneEuroFilter;
  rollFilter: OneEuroFilter;
  contourXFilters: OneEuroFilter[];
  contourYFilters: OneEuroFilter[];
  irisX: number;
  irisY: number;
  dx: number;
  dy: number;
  irisRx: number;
  irisRy: number;
  rollRad: number;
  lastRawX: number;
  lastRawY: number;
  rawDeltaPx: number;
  filteredDeltaPx: number;
  lastReliableMs: number;
  initialized: boolean;
}

function createSmoothEyeTrack(): SmoothEyeTrack {
  return {
    irisXFilter: new OneEuroFilter(1.15, 0.22, 1.0),
    irisYFilter: new OneEuroFilter(1.15, 0.22, 1.0),
    dxFilter: new OneEuroFilter(1.0, 0.14, 1.0),
    dyFilter: new OneEuroFilter(1.0, 0.14, 1.0),
    rxFilter: new OneEuroFilter(0.55, 0.04, 1.0),
    ryFilter: new OneEuroFilter(0.55, 0.04, 1.0),
    rollFilter: new OneEuroFilter(0.8, 0.06, 1.0),
    contourXFilters: Array.from({ length: 16 }, () => new OneEuroFilter(1.5, 0.16, 1.0)),
    contourYFilters: Array.from({ length: 16 }, () => new OneEuroFilter(1.5, 0.16, 1.0)),
    irisX: 0,
    irisY: 0,
    dx: 0,
    dy: 0,
    irisRx: 8,
    irisRy: 8,
    rollRad: 0,
    lastRawX: 0,
    lastRawY: 0,
    rawDeltaPx: 0,
    filteredDeltaPx: 0,
    lastReliableMs: 0,
    initialized: false,
  };
}

function resetSmoothEyeTrack(t: SmoothEyeTrack) {
  t.irisXFilter.reset();
  t.irisYFilter.reset();
  t.dxFilter.reset();
  t.dyFilter.reset();
  t.rxFilter.reset();
  t.ryFilter.reset();
  t.rollFilter.reset();
  for (let i = 0; i < t.contourXFilters.length; i++) {
    t.contourXFilters[i].reset();
    t.contourYFilters[i].reset();
  }
  t.rawDeltaPx = 0;
  t.filteredDeltaPx = 0;
  t.lastReliableMs = 0;
  t.initialized = false;
}

export interface EyeContactTelemetry {
  active: boolean;
  correctedEyes: number;
  gazeShiftPx: number;
  blinkGated: boolean;
}

export interface IrisDebugEyeInfo {
  contour: Array<[number, number]>;
  origCenter: [number, number];
  origRx: number;
  origRy: number;
  destCenter: [number, number];
  destRx: number;
  destRy: number;
  rollRad: number;
  openFactor: number;
  rawDeltaPx: number;
  filteredDeltaPx: number;
}

export interface IrisDebugOverlayInfo {
  left: IrisDebugEyeInfo;
  right: IrisDebugEyeInfo;
  confidence: number;
  latencyMs: number;
  minCutoff: number;
  beta: number;
}

interface EyeSampleGeometry {
  contour: Array<[number, number]>;
  outerPt: [number, number];
  innerPt: [number, number];
  topPt: [number, number];
  bottomPt: [number, number];
  irisCenter: [number, number];
  irisRadius: number;
  irisRx: number;
  irisRy: number;
  eyeRollRad: number;
  eyeWidth: number;
  eyeHeight: number;
  socketCenter: [number, number];
  targetCenter: [number, number];
  openFactor: number;
}

export class EyeContactEngine {
  private irisPatchCanvas: HTMLCanvasElement;
  private irisPatchCtx: CanvasRenderingContext2D | null;
  private irisStyleCache = new Map<IrisStyleId, HTMLCanvasElement>();
  private irisImageCache = new Map<IrisStyleId, HTMLImageElement>();
  private smoothEyes: [SmoothEyeTrack, SmoothEyeTrack] = [
    createSmoothEyeTrack(),
    createSmoothEyeTrack(),
  ];
  private telemetry: EyeContactTelemetry = {
    active: false,
    correctedEyes: 0,
    gazeShiftPx: 0,
    blinkGated: false,
  };
  private lastDebugInfo: IrisDebugOverlayInfo | null = null;
  private lastFrameTimestampMs = 0;

  constructor() {
    this.irisPatchCanvas = document.createElement('canvas');
    this.irisPatchCanvas.width = 96;
    this.irisPatchCanvas.height = 96;
    this.irisPatchCtx = this.irisPatchCanvas.getContext('2d');
  }

  getLastTelemetry(): EyeContactTelemetry {
    return this.telemetry;
  }

  getLastDebugInfo(): IrisDebugOverlayInfo | null {
    return this.lastDebugInfo;
  }

  reset() {
    resetSmoothEyeTrack(this.smoothEyes[0]);
    resetSmoothEyeTrack(this.smoothEyes[1]);
    this.telemetry = { active: false, correctedEyes: 0, gazeShiftPx: 0, blinkGated: false };
    this.lastDebugInfo = null;
    this.lastFrameTimestampMs = 0;
  }

  private getOrBuildIrisTexture(styleId: IrisStyleId): HTMLCanvasElement | HTMLImageElement | null {
    if (styleId === 'original') return null;

    const spec = IRIS_STYLE_CATALOG.find((s) => s.id === styleId);
    if (!spec) return null;

    if (spec.imageUrl) {
      let img = this.irisImageCache.get(styleId);
      if (!img) {
        img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = spec.imageUrl;
        this.irisImageCache.set(styleId, img);
      }
      if (img.complete && img.naturalWidth > 0) {
        return img;
      }
    }

    const cached = this.irisStyleCache.get(styleId);
    if (cached) return cached;

    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    if (!g) return null;

    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.46;

    // 1. Base radial iris gradient
    const baseGrad = g.createRadialGradient(cx, cy, r * 0.24, cx, cy, r);
    baseGrad.addColorStop(0, '#090b10');
    baseGrad.addColorStop(0.28, '#090b10');
    baseGrad.addColorStop(0.32, spec.innerColor);
    baseGrad.addColorStop(0.62, spec.midColor);
    baseGrad.addColorStop(0.88, spec.outerColor);
    baseGrad.addColorStop(1, spec.limbalColor);

    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = baseGrad;
    g.fill();

    // 2. Radial stromal iris fibers for natural organic depth
    g.save();
    g.beginPath();
    g.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
    g.clip();
    g.strokeStyle = spec.fiberColor;
    const rayCount = 72;
    for (let i = 0; i < rayCount; i++) {
      const angle = (i / rayCount) * Math.PI * 2 + Math.sin(i * 1.7) * 0.03;
      const r0 = r * (0.31 + (i % 3) * 0.03);
      const r1 = r * (0.86 + (i % 4) * 0.025);
      g.lineWidth = i % 2 === 0 ? 1.15 : 0.7;
      g.beginPath();
      g.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
      g.lineTo(cx + Math.cos(angle + 0.03) * r1, cy + Math.sin(angle + 0.03) * r1);
      g.stroke();
    }

    // 3. Collarette ring around pupil
    g.strokeStyle = spec.innerColor;
    g.globalAlpha = 0.45;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
    g.stroke();
    g.restore();

    // 4. Crisp pupil core
    g.beginPath();
    g.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
    g.fillStyle = '#07090d';
    g.fill();

    // 5. Soft outer limbal feather
    g.globalCompositeOperation = 'destination-in';
    const maskGrad = g.createRadialGradient(cx, cy, r * 0.78, cx, cy, r);
    maskGrad.addColorStop(0, 'rgba(0,0,0,1)');
    maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = maskGrad;
    g.fillRect(0, 0, size, size);

    this.irisStyleCache.set(styleId, c);
    return c;
  }

  private extractEyeGeometry(
    face: SmoothedExpressionState,
    isLeft: boolean,
    w: number,
    h: number,
    mirrored: boolean,
    zoom: number
  ): EyeSampleGeometry | null {
    const lm = face.landmarks;
    if (!lm || lm.length < 478) return null;

    const contourIdx = isLeft ? LEFT_EYE_CONTOUR : RIGHT_EYE_CONTOUR;
    const contour: Array<[number, number]> = [];
    for (let i = 0; i < contourIdx.length; i++) {
      const p = lm[contourIdx[i]];
      contour.push(toScreen(p.x, p.y, w, h, mirrored, zoom));
    }

    const outerPt = toScreen(lm[isLeft ? 33 : 263].x, lm[isLeft ? 33 : 263].y, w, h, mirrored, zoom);
    const innerPt = toScreen(lm[isLeft ? 133 : 362].x, lm[isLeft ? 133 : 362].y, w, h, mirrored, zoom);
    const topPt = toScreen(lm[isLeft ? 159 : 386].x, lm[isLeft ? 159 : 386].y, w, h, mirrored, zoom);
    const bottomPt = toScreen(lm[isLeft ? 145 : 374].x, lm[isLeft ? 145 : 374].y, w, h, mirrored, zoom);

    const irisIdx = isLeft ? 468 : 473;
    const irisCenter = toScreen(lm[irisIdx].x, lm[irisIdx].y, w, h, mirrored, zoom);

    // Measure elliptical horizontal & vertical iris radii from MediaPipe 469..472 / 474..477
    // (469/471 are horizontal rim; 470/472 are vertical rim)
    const rimRight = toScreen(lm[irisIdx + 1].x, lm[irisIdx + 1].y, w, h, mirrored, zoom);
    const rimTop = toScreen(lm[irisIdx + 2].x, lm[irisIdx + 2].y, w, h, mirrored, zoom);
    const rimLeft = toScreen(lm[irisIdx + 3].x, lm[irisIdx + 3].y, w, h, mirrored, zoom);
    const rimBottom = toScreen(lm[irisIdx + 4].x, lm[irisIdx + 4].y, w, h, mirrored, zoom);

    const eyeWidth = Math.max(8, Math.hypot(innerPt[0] - outerPt[0], innerPt[1] - outerPt[1]));
    const eyeHeight = Math.max(2, Math.hypot(bottomPt[0] - topPt[0], bottomPt[1] - topPt[1]));

    const rawRx = Math.hypot(rimRight[0] - rimLeft[0], rimRight[1] - rimLeft[1]) * 0.5;
    const rawRy = Math.hypot(rimBottom[0] - rimTop[0], rimBottom[1] - rimTop[1]) * 0.5;
    // Slight 1.08 expansion covers the outer limbal ring cleanly so no original iris shows around edges
    const irisRx = clamp(rawRx * 1.08, eyeWidth * 0.19, eyeWidth * 0.31);
    const irisRy = clamp(rawRy * 1.08, eyeWidth * 0.18, eyeWidth * 0.31);
    const irisRadius = (irisRx + irisRy) * 0.5;
    const eyeRollRad = Math.atan2(innerPt[1] - outerPt[1], innerPt[0] - outerPt[0]);

    // Slightly inset the 16-point eyelid contour vertically toward eye center so colored pixels never touch lashes/skin
    const socketCx = (outerPt[0] + innerPt[0]) * 0.5;
    const socketCy = topPt[1] * 0.48 + bottomPt[1] * 0.52;
    for (let i = 0; i < contour.length; i++) {
      contour[i] = [
        socketCx + (contour[i][0] - socketCx) * 0.96,
        socketCy + (contour[i][1] - socketCy) * 0.92,
      ];
    }

    // Anatomical camera-facing socket center, subtly compensated for head yaw & pitch
    const yawSign = mirrored ? -1 : 1;
    const targetX = socketCx + clamp(face.yaw * yawSign * 0.13, -0.09, 0.09) * eyeWidth;
    const targetY = socketCy + clamp(face.pitch * 0.11, -0.08, 0.08) * eyeHeight;

    const rawOpen = isLeft ? face.leftEyeOpen : face.rightEyeOpen;
    const earGate = smoothstep(0.15, 0.32, eyeHeight / eyeWidth);
    const openFactor = clamp(rawOpen, 0, 1) * earGate;

    return {
      contour,
      outerPt,
      innerPt,
      topPt,
      bottomPt,
      irisCenter,
      irisRadius,
      irisRx,
      irisRy,
      eyeRollRad,
      eyeWidth,
      eyeHeight,
      socketCenter: [socketCx, socketCy],
      targetCenter: [targetX, targetY],
      openFactor,
    };
  }

  private traceSmoothEyePath(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>) {
    if (pts.length < 3) return;
    ctx.beginPath();
    const last = pts[pts.length - 1];
    const first = pts[0];
    ctx.moveTo((last[0] + first[0]) * 0.5, (last[1] + first[1]) * 0.5);
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      ctx.quadraticCurveTo(curr[0], curr[1], (curr[0] + next[0]) * 0.5, (curr[1] + next[1]) * 0.5);
    }
    ctx.closePath();
  }

  private sampleScleraColor(
    ctx: CanvasRenderingContext2D,
    eye: EyeSampleGeometry,
    w: number,
    h: number
  ): string {
    // Sample clean sclera pixels near inner & outer eye corners (away from iris)
    const samplePts: Array<[number, number]> = [
      [
        eye.outerPt[0] * 0.68 + eye.socketCenter[0] * 0.32,
        eye.outerPt[1] * 0.55 + eye.socketCenter[1] * 0.45,
      ],
      [
        eye.innerPt[0] * 0.68 + eye.socketCenter[0] * 0.32,
        eye.innerPt[1] * 0.55 + eye.socketCenter[1] * 0.45,
      ],
    ];
    let rAcc = 0;
    let gAcc = 0;
    let bAcc = 0;
    let count = 0;

    for (const [sx, sy] of samplePts) {
      const px = clamp(Math.round(sx), 1, w - 2);
      const py = clamp(Math.round(sy), 1, h - 2);
      try {
        const data = ctx.getImageData(px - 1, py - 1, 3, 3).data;
        for (let i = 0; i < data.length; i += 4) {
          rAcc += data[i];
          gAcc += data[i + 1];
          bAcc += data[i + 2];
          count += 1;
        }
      } catch {
        // Ignore security/readback failures
      }
    }

    if (count === 0) return 'rgb(218, 214, 212)';
    const r = Math.round(rAcc / count);
    const g = Math.round(gAcc / count);
    const b = Math.round(bAcc / count);
    return `rgb(${r}, ${g}, ${b})`;
  }

  apply(
    ctx: CanvasRenderingContext2D,
    faces: SmoothedExpressionState[],
    config: EyeContactConfig,
    w: number,
    h: number,
    mirrored: boolean,
    zoom: number,
    timestampMs = performance.now()
  ) {
    const gazeStrength = config.enabled ? clamp(config.strength / 100, 0, 1) : 0;
    const hasIrisStyle = config.irisStyle !== 'original' && config.irisIntensity > 0;

    if (gazeStrength <= 0.01 && !hasIrisStyle) {
      this.telemetry = { active: false, correctedEyes: 0, gazeShiftPx: 0, blinkGated: false };
      this.lastDebugInfo = null;
      return;
    }
    if (faces.length === 0 || w < 16 || h < 16) {
      this.telemetry = { active: false, correctedEyes: 0, gazeShiftPx: 0, blinkGated: false };
      this.lastDebugInfo = null;
      return;
    }

    const face = faces[0];
    const leftEye = this.extractEyeGeometry(face, true, w, h, mirrored, zoom);
    const rightEye = this.extractEyeGeometry(face, false, w, h, mirrored, zoom);
    if (!leftEye || !rightEye) {
      this.telemetry = { active: false, correctedEyes: 0, gazeShiftPx: 0, blinkGated: false };
      this.lastDebugInfo = null;
      return;
    }

    // Compute binocular-coherent raw displacement vectors (prevents cross-eyed drift)
    const eyes = [leftEye, rightEye];
    const rawDisps = eyes.map((e) => {
      const maxDx = e.eyeWidth * 0.25;
      const maxDy = e.eyeHeight * 0.24;
      return {
        dx: clamp(e.targetCenter[0] - e.irisCenter[0], -maxDx, maxDx),
        dy: clamp(e.targetCenter[1] - e.irisCenter[1], -maxDy, maxDy),
      };
    });

    const avgDx = (rawDisps[0].dx + rawDisps[1].dx) * 0.5;
    const avgDy = (rawDisps[0].dy + rawDisps[1].dy) * 0.5;

    let correctedCount = 0;
    let totalShift = 0;
    let anyBlinkGated = false;
    const irisSizeScale = clamp(config.irisSizeScale ?? 1.0, 0.8, 1.3);
    const frameLatencyMs =
      this.lastFrameTimestampMs > 0 ? Math.max(0, timestampMs - this.lastFrameTimestampMs) : 16.7;
    this.lastFrameTimestampMs = timestampMs;
    const faceConf = face.confidence ?? 0.9;

    const debugPair: [IrisDebugEyeInfo, IrisDebugEyeInfo] = [
      {
        contour: leftEye.contour,
        origCenter: leftEye.irisCenter,
        origRx: leftEye.irisRx,
        origRy: leftEye.irisRy,
        destCenter: leftEye.irisCenter,
        destRx: leftEye.irisRx * irisSizeScale,
        destRy: leftEye.irisRy * irisSizeScale,
        rollRad: leftEye.eyeRollRad,
        openFactor: leftEye.openFactor,
        rawDeltaPx: 0,
        filteredDeltaPx: 0,
      },
      {
        contour: rightEye.contour,
        origCenter: rightEye.irisCenter,
        origRx: rightEye.irisRx,
        origRy: rightEye.irisRy,
        destCenter: rightEye.irisCenter,
        destRx: rightEye.irisRx * irisSizeScale,
        destRy: rightEye.irisRy * irisSizeScale,
        rollRad: rightEye.eyeRollRad,
        openFactor: rightEye.openFactor,
        rawDeltaPx: 0,
        filteredDeltaPx: 0,
      },
    ];

    for (let idx = 0; idx < 2; idx++) {
      const eye = eyes[idx];
      const tracker = this.smoothEyes[idx];

      // Preserve natural blinking & hide iris behind closed eyelids
      const blinkGate = config.preserveBlinking
        ? smoothstep(0.18, 0.45, eye.openFactor)
        : smoothstep(0.08, 0.22, eye.openFactor);

      if (blinkGate < 0.08) {
        anyBlinkGated = true;
        continue;
      }

      // Blend individual + binocular average for synchronized left/right gaze
      const cohDx = rawDisps[idx].dx * 0.8 + avgDx * 0.2;
      const cohDy = rawDisps[idx].dy * 0.8 + avgDy * 0.2;

      // Temporal OneEuroFilter tracking with outlier & confidence recovery
      const rawX = eye.irisCenter[0];
      const rawY = eye.irisCenter[1];
      const prevFiltX = tracker.irisX;
      const prevFiltY = tracker.irisY;

      if (!tracker.initialized) {
        tracker.irisX = tracker.irisXFilter.filter(rawX, timestampMs);
        tracker.irisY = tracker.irisYFilter.filter(rawY, timestampMs);
        tracker.dx = tracker.dxFilter.filter(cohDx, timestampMs);
        tracker.dy = tracker.dyFilter.filter(cohDy, timestampMs);
        tracker.irisRx = tracker.rxFilter.filter(eye.irisRx, timestampMs);
        tracker.irisRy = tracker.ryFilter.filter(eye.irisRy, timestampMs);
        tracker.rollRad = tracker.rollFilter.filter(eye.eyeRollRad, timestampMs);
        for (let c = 0; c < eye.contour.length && c < 16; c++) {
          eye.contour[c] = [
            tracker.contourXFilters[c].filter(eye.contour[c][0], timestampMs),
            tracker.contourYFilters[c].filter(eye.contour[c][1], timestampMs),
          ];
        }
        tracker.lastRawX = rawX;
        tracker.lastRawY = rawY;
        tracker.rawDeltaPx = 0;
        tracker.filteredDeltaPx = 0;
        tracker.lastReliableMs = timestampMs;
        tracker.initialized = true;
      } else {
        const rawStep = Math.hypot(rawX - tracker.lastRawX, rawY - tracker.lastRawY);
        tracker.lastRawX = rawX;
        tracker.lastRawY = rawY;
        tracker.rawDeltaPx = tracker.rawDeltaPx * 0.7 + rawStep * 0.3;

        // If confidence temporarily drops or a huge single-frame outlier occurs, hold briefly (<220ms)
        const isOutlier =
          faceConf < 0.42 ||
          (rawStep > eye.eyeWidth * 0.45 && timestampMs - tracker.lastReliableMs < 220);

        if (!isOutlier) {
          tracker.irisX = tracker.irisXFilter.filter(rawX, timestampMs);
          tracker.irisY = tracker.irisYFilter.filter(rawY, timestampMs);
          tracker.dx = tracker.dxFilter.filter(cohDx, timestampMs);
          tracker.dy = tracker.dyFilter.filter(cohDy, timestampMs);
          // Guard radius against sudden spikes
          const clampedRx = clamp(eye.irisRx, tracker.irisRx * 0.82, tracker.irisRx * 1.18);
          const clampedRy = clamp(eye.irisRy, tracker.irisRy * 0.82, tracker.irisRy * 1.18);
          tracker.irisRx = tracker.rxFilter.filter(clampedRx, timestampMs);
          tracker.irisRy = tracker.ryFilter.filter(clampedRy, timestampMs);
          tracker.rollRad = tracker.rollFilter.filter(eye.eyeRollRad, timestampMs);
          for (let c = 0; c < eye.contour.length && c < 16; c++) {
            eye.contour[c] = [
              tracker.contourXFilters[c].filter(eye.contour[c][0], timestampMs),
              tracker.contourYFilters[c].filter(eye.contour[c][1], timestampMs),
            ];
          }
          tracker.lastReliableMs = timestampMs;
        }

        const filtStep = Math.hypot(tracker.irisX - prevFiltX, tracker.irisY - prevFiltY);
        tracker.filteredDeltaPx = tracker.filteredDeltaPx * 0.7 + filtStep * 0.3;
      }

      const effStrength = gazeStrength * blinkGate;
      const shiftX = tracker.dx * effStrength;
      const shiftY = tracker.dy * effStrength;
      const shiftDist = Math.hypot(shiftX, shiftY);
      const destX = tracker.irisX + shiftX;
      const destY = tracker.irisY + shiftY;
      const r = (tracker.irisRx + tracker.irisRy) * 0.5;
      const rx = tracker.irisRx * irisSizeScale;
      const ry = tracker.irisRy * irisSizeScale;

      debugPair[idx].contour = eye.contour;
      debugPair[idx].destCenter = [destX, destY];
      debugPair[idx].destRx = rx;
      debugPair[idx].destRy = ry;
      debugPair[idx].rollRad = tracker.rollRad;
      debugPair[idx].rawDeltaPx = tracker.rawDeltaPx;
      debugPair[idx].filteredDeltaPx = tracker.filteredDeltaPx;

      // 1. Capture user's real iris + pupil patch BEFORE painting sclera
      const patchCtx = this.irisPatchCtx;
      const patchSize = Math.max(24, Math.round(r * 2.4));
      if (patchCtx && shiftDist > 0.35) {
        if (this.irisPatchCanvas.width !== patchSize) {
          this.irisPatchCanvas.width = patchSize;
          this.irisPatchCanvas.height = patchSize;
        }
        patchCtx.clearRect(0, 0, patchSize, patchSize);
        patchCtx.save();
        patchCtx.beginPath();
        patchCtx.arc(patchSize / 2, patchSize / 2, patchSize * 0.46, 0, Math.PI * 2);
        patchCtx.clip();
        patchCtx.drawImage(
          ctx.canvas,
          tracker.irisX - patchSize / 2,
          tracker.irisY - patchSize / 2,
          patchSize,
          patchSize,
          0,
          0,
          patchSize,
          patchSize
        );
        // Smooth radial alpha feather at limbus
        patchCtx.globalCompositeOperation = 'destination-in';
        const feather = patchCtx.createRadialGradient(
          patchSize / 2,
          patchSize / 2,
          r * 0.72,
          patchSize / 2,
          patchSize / 2,
          patchSize * 0.46
        );
        feather.addColorStop(0, 'rgba(0,0,0,1)');
        feather.addColorStop(0.75, 'rgba(0,0,0,0.85)');
        feather.addColorStop(1, 'rgba(0,0,0,0)');
        patchCtx.fillStyle = feather;
        patchCtx.fillRect(0, 0, patchSize, patchSize);
        patchCtx.restore();
      }

      // 2. Clip strictly inside the 16-point eyelid contour so eyelids/lashes are untouched
      ctx.save();
      this.traceSmoothEyePath(ctx, eye.contour);
      ctx.clip();

      if (shiftDist > 0.35 && gazeStrength > 0.01) {
        // 2a. Feathered sclera fill over the original iris spot
        const scleraRgb = this.sampleScleraColor(ctx, eye, w, h);
        const fillR = r * 1.18;
        const scleraGrad = ctx.createRadialGradient(
          tracker.irisX,
          tracker.irisY,
          r * 0.25,
          tracker.irisX,
          tracker.irisY,
          fillR
        );
        const fillAlpha = clamp(0.65 + effStrength * 0.3, 0, 0.95);
        scleraGrad.addColorStop(0, scleraRgb.replace('rgb(', 'rgba(').replace(')', `, ${fillAlpha})`));
        scleraGrad.addColorStop(0.72, scleraRgb.replace('rgb(', 'rgba(').replace(')', `, ${fillAlpha * 0.8})`));
        scleraGrad.addColorStop(1, scleraRgb.replace('rgb(', 'rgba(').replace(')', ', 0)'));
        ctx.fillStyle = scleraGrad;
        ctx.beginPath();
        ctx.arc(tracker.irisX, tracker.irisY, fillR, 0, Math.PI * 2);
        ctx.fill();

        // 2b. Draw user's real iris at the camera-facing target position
        if (patchCtx) {
          ctx.drawImage(
            this.irisPatchCanvas,
            0,
            0,
            patchSize,
            patchSize,
            destX - patchSize / 2,
            destY - patchSize / 2,
            patchSize,
            patchSize
          );
        }
      }

      // 3. Optional Iris Appearance Style (elliptical perspective-warped & full limbus coverage)
      if (hasIrisStyle) {
        const irisTex = this.getOrBuildIrisTexture(config.irisStyle);
        if (irisTex) {
          const intensity = clamp(config.irisIntensity / 100, 0, 1);
          const irisAlpha = intensity * blinkGate;
          // 2.18x accounts for the soft limbal margin in the 256x256 PNG so color covers 100% of original iris
          const drawW = rx * 2.18;
          const drawH = ry * 2.18;
          ctx.save();
          ctx.translate(destX, destY);
          ctx.rotate(eye.eyeRollRad);
          ctx.beginPath();
          ctx.ellipse(0, 0, rx * 1.03, ry * 1.03, 0, 0, Math.PI * 2);
          ctx.clip();

          // Rich base replacement so original iris color does not bleed around edges
          ctx.globalAlpha = clamp(irisAlpha * 0.92, 0, 0.95);
          ctx.drawImage(irisTex, -drawW / 2, -drawH / 2, drawW, drawH);

          // Soft-light pass preserves natural ambient eye shading & depth
          ctx.globalCompositeOperation = 'soft-light';
          ctx.globalAlpha = clamp(irisAlpha * 0.42, 0, 0.55);
          ctx.drawImage(irisTex, -drawW / 2, -drawH / 2, drawW, drawH);

          // Subtle natural limbal ring at outer iris boundary
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = `rgba(10, 14, 22, ${(0.35 * blinkGate).toFixed(2)})`;
          ctx.lineWidth = Math.max(1, rx * 0.08);
          ctx.beginPath();
          ctx.ellipse(0, 0, rx * 0.98, ry * 0.98, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 4. Natural upper-eyelid ambient shadow (so iris sits naturally under the upper lid)
      const shadowGrad = ctx.createLinearGradient(
        eye.topPt[0],
        eye.topPt[1] - 1,
        eye.bottomPt[0],
        eye.topPt[1] + eye.eyeHeight * 0.45
      );
      shadowGrad.addColorStop(0, 'rgba(12, 10, 18, 0.34)');
      shadowGrad.addColorStop(1, 'rgba(12, 10, 18, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.fillRect(
        eye.outerPt[0] - eye.eyeWidth * 0.4,
        eye.topPt[1] - 4,
        eye.eyeWidth * 1.8,
        eye.eyeHeight * 0.55
      );

      // 5. Subtle corneal catchlight reflection
      if (config.naturalCatchlight && (shiftDist > 0.35 || hasIrisStyle)) {
        const glR = Math.max(1.2, r * 0.16);
        const glX = destX - r * 0.28;
        const glY = destY - r * 0.28;
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.52 * blinkGate).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(glX, glY, glR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      correctedCount += 1;
      totalShift += shiftDist;
    }

    this.lastDebugInfo = {
      left: debugPair[0],
      right: debugPair[1],
      confidence: faceConf,
      latencyMs: frameLatencyMs,
      minCutoff: 1.15,
      beta: 0.22,
    };
    this.telemetry = {
      active: true,
      correctedEyes: correctedCount,
      gazeShiftPx: correctedCount > 0 ? totalShift / correctedCount : 0,
      blinkGated: anyBlinkGated,
    };
  }
}

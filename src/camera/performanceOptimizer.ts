import { PerformanceMode } from '@/types/studio';

export interface DeviceCapabilityReport {
  cores: number;
  memoryGb: number;
  isMobile: boolean;
  hasHardwareGpu: boolean;
  gpuRenderer: string;
  recommendedMode: PerformanceMode;
  reason: string;
}

export interface RuntimePerformanceProfile {
  mode: PerformanceMode;
  segMaxSide: number;
  faceMaxSide: number;
  maskMaxW: number;
  faceIntervalMs: number;
  segIntervalMs: number;
  handIntervalMs: number;
  poseIntervalMs: number;
  skipBilateral: boolean;
  bitrateScale: number;
  throttled: boolean;
}

let cachedCapabilityReport: DeviceCapabilityReport | null = null;

export function detectDeviceCapabilities(): DeviceCapabilityReport {
  if (cachedCapabilityReport) return cachedCapabilityReport;

  const cores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 4;
  const memoryGb =
    typeof navigator !== 'undefined' &&
    typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === 'number'
      ? ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4)
      : 8;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

  let gpuRenderer = 'WebGL';
  let hasHardwareGpu = true;
  if (typeof document !== 'undefined') {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) {
        hasHardwareGpu = false;
        gpuRenderer = 'Software';
      } else {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          const r = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
          gpuRenderer = r;
          if (/SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(r)) {
            hasHardwareGpu = false;
          }
        }
      }
    } catch {
      hasHardwareGpu = false;
    }
  }

  let recommendedMode: PerformanceMode = 'balanced';
  let reason = `${cores} CPU threads · Hardware WebGL`;

  if (isMobile || !hasHardwareGpu || cores <= 4 || memoryGb <= 4) {
    recommendedMode = 'performance';
    reason = !hasHardwareGpu
      ? `Software WebGL detected · Performance Mode recommended`
      : isMobile
        ? `Mobile device (${cores} cores) · Performance Mode recommended`
        : `${cores} CPU cores / ${memoryGb}GB RAM · Performance Mode recommended`;
  } else if (cores >= 10 && memoryGb >= 8 && hasHardwareGpu) {
    recommendedMode = 'high';
    reason = `${cores} CPU threads · Dedicated/Fast GPU · High Quality ready`;
  } else {
    recommendedMode = 'balanced';
    reason = `${cores} CPU threads · Balanced Mode recommended for smooth 30 FPS`;
  }

  cachedCapabilityReport = {
    cores,
    memoryGb,
    isMobile,
    hasHardwareGpu,
    gpuRenderer,
    recommendedMode,
    reason,
  };
  return cachedCapabilityReport;
}

export function resolvePerformanceProfile(
  mode: PerformanceMode,
  rollingAiMs: number,
  isRecording: boolean
): RuntimePerformanceProfile {
  // Base profiles tuned for coordinated Face + Segmentation + 3D Mask + MediaRecorder encoding
  let profile: RuntimePerformanceProfile;
  if (mode === 'performance') {
    profile = {
      mode,
      segMaxSide: 288,
      faceMaxSide: 384,
      maskMaxW: 640,
      faceIntervalMs: 42,
      segIntervalMs: 36,
      handIntervalMs: 85,
      poseIntervalMs: 105,
      skipBilateral: true,
      bitrateScale: 0.65,
      throttled: false,
    };
  } else if (mode === 'high') {
    profile = {
      mode,
      segMaxSide: 448,
      faceMaxSide: 512,
      maskMaxW: 960,
      faceIntervalMs: 16,
      segIntervalMs: 16,
      handIntervalMs: 45,
      poseIntervalMs: 60,
      skipBilateral: false,
      bitrateScale: 1.0,
      throttled: false,
    };
  } else {
    // 'balanced'
    profile = {
      mode: 'balanced',
      segMaxSide: 352,
      faceMaxSide: 448,
      maskMaxW: 800,
      faceIntervalMs: 28,
      segIntervalMs: 28,
      handIntervalMs: 65,
      poseIntervalMs: 78,
      skipBilateral: false,
      bitrateScale: 0.82,
      throttled: false,
    };
  }

  // Adaptive frame-budget guard: if AI inference exceeds 28ms during live/recording,
  // dynamically step down internal inference grid without dropping 30 FPS video output
  const budgetLimitMs = isRecording ? 26 : 31;
  if (rollingAiMs > budgetLimitMs) {
    profile = {
      ...profile,
      segMaxSide: Math.min(profile.segMaxSide, rollingAiMs > 40 ? 256 : 304),
      faceMaxSide: Math.min(profile.faceMaxSide, 384),
      faceIntervalMs: Math.max(profile.faceIntervalMs, 38),
      segIntervalMs: Math.max(profile.segIntervalMs, 34),
      handIntervalMs: Math.max(profile.handIntervalMs, 95),
      poseIntervalMs: Math.max(profile.poseIntervalMs, 115),
      skipBilateral: rollingAiMs > 38 ? true : profile.skipBilateral,
      throttled: true,
    };
  }

  return profile;
}

export function getLiveHeapMb(): number | null {
  if (typeof performance === 'undefined') return null;
  const mem = (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory;
  if (!mem || typeof mem.usedJSHeapSize !== 'number') return null;
  return Math.round(mem.usedJSHeapSize / (1024 * 1024));
}

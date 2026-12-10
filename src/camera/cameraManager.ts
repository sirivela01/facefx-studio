export interface MediaDeviceLists {
  cameras: MediaDeviceInfo[];
  microphones: MediaDeviceInfo[];
}

export async function enumerateMediaDevices(): Promise<MediaDeviceLists> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return { cameras: [], microphones: [] };
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  return {
    cameras: devices.filter((d) => d.kind === 'videoinput'),
    microphones: devices.filter((d) => d.kind === 'audioinput'),
  };
}

export interface CameraStartOptions {
  facingMode?: 'user' | 'environment';
  deviceId?: string;
  micDeviceId?: string;
  width?: number;
  height?: number;
  fps?: number;
  exposureBias?: number;
  withAudio?: boolean;
  noiseSuppression?: boolean;
  echoCancellation?: boolean;
  autoGainControl?: boolean;
}

export interface CameraTrackDiagnostics {
  width: number;
  height: number;
  frameRate: number;
  focusMode: string;
  exposureMode: string;
  whiteBalanceMode: string;
  hasExposureCompensation: boolean;
}

export async function optimizeCameraVideoTrack(
  stream: MediaStream | null,
  opts: { exposureBias?: number; width?: number; height?: number; fps?: number } = {}
): Promise<CameraTrackDiagnostics | null> {
  if (!stream) return null;
  const track = stream.getVideoTracks()[0];
  if (!track) return null;

  try {
    const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
      focusMode?: string[];
      exposureMode?: string[];
      whiteBalanceMode?: string[];
      exposureCompensation?: { min: number; max: number; step?: number };
      resizeMode?: string[];
      width?: { min?: number; max?: number };
      height?: { min?: number; max?: number };
      frameRate?: { min?: number; max?: number };
    };

    const advancedSet: Record<string, unknown> = {};
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
      advancedSet.focusMode = 'continuous';
    }
    if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
      advancedSet.exposureMode = 'continuous';
    }
    if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) {
      advancedSet.whiteBalanceMode = 'continuous';
    }
    if (
      caps.exposureCompensation &&
      typeof opts.exposureBias === 'number' &&
      Number.isFinite(opts.exposureBias)
    ) {
      const clampedEv = Math.max(
        caps.exposureCompensation.min,
        Math.min(caps.exposureCompensation.max, opts.exposureBias)
      );
      advancedSet.exposureCompensation = clampedEv;
    }

    const baseConstraints: MediaTrackConstraints & { resizeMode?: string } = {};
    if (Array.isArray(caps.resizeMode) && caps.resizeMode.includes('none')) {
      baseConstraints.resizeMode = 'none';
    }
    if (opts.width && caps.width?.max) {
      baseConstraints.width = { ideal: Math.min(opts.width, caps.width.max) };
    }
    if (opts.height && caps.height?.max) {
      baseConstraints.height = { ideal: Math.min(opts.height, caps.height.max) };
    }
    if (opts.fps && caps.frameRate?.max) {
      baseConstraints.frameRate = { ideal: Math.min(opts.fps, caps.frameRate.max) };
    }

    if (Object.keys(baseConstraints).length > 0 || Object.keys(advancedSet).length > 0) {
      await track.applyConstraints({
        ...baseConstraints,
        ...(Object.keys(advancedSet).length > 0 ? { advanced: [advancedSet as MediaTrackConstraintSet] } : {}),
      });
    }
  } catch {
    // Hardware camera capabilities are driver-specific; ignore unsupported constraints
  }

  return getCameraTrackDiagnostics(stream);
}

export function getCameraTrackDiagnostics(stream: MediaStream | null): CameraTrackDiagnostics | null {
  if (!stream) return null;
  const track = stream.getVideoTracks()[0];
  if (!track) return null;
  const settings = (track.getSettings?.() ?? {}) as MediaTrackSettings & {
    focusMode?: string;
    exposureMode?: string;
    whiteBalanceMode?: string;
  };
  const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
    exposureCompensation?: { min: number; max: number };
  };
  return {
    width: settings.width ?? 0,
    height: settings.height ?? 0,
    frameRate: Math.round(settings.frameRate ?? 0),
    focusMode: settings.focusMode ?? 'auto',
    exposureMode: settings.exposureMode ?? 'auto',
    whiteBalanceMode: settings.whiteBalanceMode ?? 'auto',
    hasExposureCompensation: Boolean(caps.exposureCompensation),
  };
}

export async function startCameraStream(opts: CameraStartOptions = {}): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access is not supported in this browser or requires HTTPS/localhost.');
  }

  const targetWidth = opts.width ?? 1920;
  const targetHeight = opts.height ?? 1080;
  const targetFps = opts.fps ?? 30;

  const videoConstraints: MediaTrackConstraints & { resizeMode?: string } = {
    width: { ideal: targetWidth },
    height: { ideal: targetHeight },
    frameRate: { ideal: targetFps },
    resizeMode: 'none',
  };

  if (opts.deviceId) {
    videoConstraints.deviceId = { exact: opts.deviceId };
  } else {
    videoConstraints.facingMode = { ideal: opts.facingMode ?? 'user' };
  }

  const echoCancellation = opts.echoCancellation ?? true;
  const noiseSuppression = opts.noiseSuppression ?? true;
  const autoGainControl = opts.autoGainControl ?? true;

  const audioConstraints: boolean | MediaTrackConstraints =
    opts.withAudio === false
      ? false
      : opts.micDeviceId
        ? {
            deviceId: { exact: opts.micDeviceId },
            echoCancellation,
            noiseSuppression,
            autoGainControl,
          }
        : {
            echoCancellation,
            noiseSuppression,
            autoGainControl,
          };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: audioConstraints,
    });
  } catch (err) {
    // Retry without resizeMode / strict audio constraints before failing
    try {
      const relaxedVideo: MediaTrackConstraints = {
        width: { ideal: targetWidth },
        height: { ideal: targetHeight },
        frameRate: { ideal: targetFps },
        ...(opts.deviceId ? { deviceId: { exact: opts.deviceId } } : { facingMode: { ideal: opts.facingMode ?? 'user' } }),
      };
      stream = await navigator.mediaDevices.getUserMedia({
        video: relaxedVideo,
        audio: opts.withAudio !== false ? true : false,
      });
    } catch {
      if (opts.withAudio !== false) {
        stream = await navigator.mediaDevices.getUserMedia({
          video: opts.deviceId ? { deviceId: opts.deviceId } : { facingMode: opts.facingMode ?? 'user' },
          audio: false,
        });
      } else {
        throw err;
      }
    }
  }

  await optimizeCameraVideoTrack(stream, {
    exposureBias: opts.exposureBias,
    width: targetWidth,
    height: targetHeight,
    fps: targetFps,
  });

  return stream;
}

export function stopMediaStream(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((track) => track.stop());
}

export async function applyHardwareZoomIfSupported(
  stream: MediaStream | null,
  zoom: number
): Promise<boolean> {
  if (!stream) return false;
  const track = stream.getVideoTracks()[0];
  if (!track) return false;
  try {
    const caps = track.getCapabilities?.() as MediaTrackCapabilities & {
      zoom?: { min: number; max: number };
    };
    if (caps?.zoom) {
      const clamped = Math.max(caps.zoom.min, Math.min(caps.zoom.max, zoom));
      await track.applyConstraints({ advanced: [{ zoom: clamped } as MediaTrackConstraintSet] });
      return true;
    }
  } catch {
    // Hardware zoom unsupported; caller falls back to digital canvas zoom
  }
  return false;
}

export function captureCanvasPhoto(canvas: HTMLCanvasElement, filename = 'facefx-photo.png'): string {
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return dataUrl;
}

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
  withAudio?: boolean;
  noiseSuppression?: boolean;
  echoCancellation?: boolean;
  autoGainControl?: boolean;
}

export async function startCameraStream(opts: CameraStartOptions = {}): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access is not supported in this browser or requires HTTPS/localhost.');
  }

  const videoConstraints: MediaTrackConstraints = {
    width: { ideal: opts.width ?? 1280 },
    height: { ideal: opts.height ?? 720 },
    frameRate: { ideal: opts.fps ?? 30 },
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

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: audioConstraints,
    });
  } catch (err) {
    // Fallback without strict constraints if requested mic/cam fails
    if (opts.withAudio !== false) {
      return await navigator.mediaDevices.getUserMedia({
        video: opts.deviceId ? { deviceId: opts.deviceId } : { facingMode: opts.facingMode ?? 'user' },
        audio: false,
      });
    }
    throw err;
  }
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

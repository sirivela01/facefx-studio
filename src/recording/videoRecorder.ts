export interface RecordingResult {
  blob: Blob;
  objectUrl: string;
  mimeType: string;
  durationSec: number;
}

export function getBestSupportedRecorderMimeType(preferMp4 = false): string {
  const candidates = preferMp4
    ? [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=h264,opus',
        'video/webm',
        'video/mp4',
      ];

  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export class CompositedVideoRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private combinedStream: MediaStream | null = null;
  private startTimeMs = 0;
  private accumulatedPauseMs = 0;
  private pauseStartMs = 0;
  private mimeType = 'video/webm';

  start(
    canvas: HTMLCanvasElement,
    audioStream: MediaStream | null,
    fps = 30,
    videoBitsPerSecond = 8_000_000
  ) {
    this.chunks = [];
    const canvasStream = canvas.captureStream(fps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    if (audioStream) {
      audioStream.getAudioTracks().forEach((t) => {
        if (t.readyState === 'live') tracks.push(t);
      });
    }

    this.combinedStream = new MediaStream(tracks);
    this.mimeType = getBestSupportedRecorderMimeType(false);
    const options: MediaRecorderOptions = {
      videoBitsPerSecond,
      audioBitsPerSecond: 128_000,
    };
    if (this.mimeType) options.mimeType = this.mimeType;

    this.recorder = new MediaRecorder(this.combinedStream, options);
    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    this.startTimeMs = performance.now();
    this.accumulatedPauseMs = 0;
    this.pauseStartMs = 0;
    this.recorder.start(250);
  }

  pause() {
    if (this.recorder && this.recorder.state === 'recording') {
      this.recorder.pause();
      this.pauseStartMs = performance.now();
    }
  }

  resume() {
    if (this.recorder && this.recorder.state === 'paused') {
      this.recorder.resume();
      if (this.pauseStartMs > 0) {
        this.accumulatedPauseMs += performance.now() - this.pauseStartMs;
        this.pauseStartMs = 0;
      }
    }
  }

  getElapsedSeconds(): number {
    if (!this.recorder) return 0;
    const now = this.pauseStartMs > 0 ? this.pauseStartMs : performance.now();
    return Math.max(0, (now - this.startTimeMs - this.accumulatedPauseMs) / 1000);
  }

  stop(): Promise<RecordingResult> {
    return new Promise((resolve, reject) => {
      if (!this.recorder || this.recorder.state === 'inactive') {
        reject(new Error('Recorder is not active'));
        return;
      }

      const durationSec = this.getElapsedSeconds();
      const rec = this.recorder;

      rec.onstop = () => {
        const type = rec.mimeType || this.mimeType || 'video/webm';
        const blob = new Blob(this.chunks, { type });
        const objectUrl = URL.createObjectURL(blob);
        this.cleanupStream();
        resolve({
          blob,
          objectUrl,
          mimeType: type,
          durationSec,
        });
      };

      rec.onerror = (ev) => {
        this.cleanupStream();
        reject(new Error(`Recording error: ${String((ev as unknown as { error?: Error }).error?.message || 'unknown')}`));
      };

      rec.stop();
    });
  }

  private cleanupStream() {
    this.combinedStream?.getVideoTracks().forEach((t) => t.stop());
    this.combinedStream = null;
    this.recorder = null;
  }
}

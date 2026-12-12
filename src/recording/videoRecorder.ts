export interface RecordingResult {
  blob: Blob;
  objectUrl: string;
  mimeType: string;
  durationSec: number;
}

export function getBestSupportedRecorderMimeType(preferMp4 = true, hasAudio = true): string {
  const candidates = preferMp4
    ? hasAudio
      ? [
          'video/mp4;codecs=avc1.640028,mp4a.40.2',
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/mp4',
          'video/webm;codecs=h264,opus',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ]
      : [
          'video/mp4;codecs=avc1.640028',
          'video/mp4;codecs=avc1.42E01E',
          'video/mp4',
          'video/webm;codecs=h264',
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm',
        ]
    : hasAudio
      ? [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=h264,opus',
          'video/mp4;codecs=avc1.640028,mp4a.40.2',
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/webm;codecs=vp8,opus',
          'video/webm',
          'video/mp4',
        ]
      : [
          'video/webm;codecs=vp9',
          'video/webm;codecs=h264',
          'video/mp4;codecs=avc1.640028',
          'video/mp4;codecs=avc1.42E01E',
          'video/webm;codecs=vp8',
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

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 10_000);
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
    videoBitsPerSecond = 14_000_000,
    preferMp4 = true
  ) {
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        // ignore stale recorder stop
      }
    }
    this.cleanupStream();
    this.chunks = [];
    const canvasStream = canvas.captureStream(fps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    let hasAudio = false;
    if (audioStream) {
      audioStream.getAudioTracks().forEach((t) => {
        if (t.readyState === 'live') {
          tracks.push(t);
          hasAudio = true;
        }
      });
    }

    this.combinedStream = new MediaStream(tracks);
    this.mimeType = getBestSupportedRecorderMimeType(preferMp4, hasAudio);
    const pixelFloorBps = Math.round(canvas.width * canvas.height * fps * 0.14);
    const options: MediaRecorderOptions = {
      videoBitsPerSecond: Math.max(videoBitsPerSecond, pixelFloorBps),
    };
    if (hasAudio) options.audioBitsPerSecond = 192_000;
    if (this.mimeType) options.mimeType = this.mimeType;

    try {
      this.recorder = new MediaRecorder(this.combinedStream, options);
    } catch {
      // Fallback without explicit mimeType/options if codec string rejected
      this.recorder = new MediaRecorder(this.combinedStream);
    }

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

  getRecordedStats(): { chunkCount: number; elapsedSec: number; mimeType: string } {
    return {
      chunkCount: this.chunks.length,
      elapsedSec: this.getElapsedSeconds(),
      mimeType: this.mimeType,
    };
  }

  stop(): Promise<RecordingResult> {
    return new Promise((resolve, reject) => {
      if (!this.recorder || this.recorder.state === 'inactive') {
        reject(new Error('Recorder is not active'));
        return;
      }

      const durationSec = Math.max(0.2, this.getElapsedSeconds());
      const rec = this.recorder;

      rec.onstop = () => {
        const type = rec.mimeType || this.mimeType || 'video/webm';
        const blob = new Blob(this.chunks, { type });
        this.cleanupStream();
        if (blob.size === 0) {
          reject(new Error('Recorded video buffer was empty. Please record for at least 1 second.'));
          return;
        }
        const objectUrl = URL.createObjectURL(blob);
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

      try {
        if (rec.state === 'recording') rec.requestData();
      } catch {
        // ignore if unsupported
      }
      rec.stop();
    });
  }

  cancel() {
    if (this.recorder) {
      this.recorder.ondataavailable = null;
      this.recorder.onstop = null;
      this.recorder.onerror = null;
      if (this.recorder.state !== 'inactive') {
        try {
          this.recorder.stop();
        } catch {
          // ignore
        }
      }
    }
    this.chunks = [];
    this.startTimeMs = 0;
    this.accumulatedPauseMs = 0;
    this.pauseStartMs = 0;
    this.cleanupStream();
  }

  private cleanupStream() {
    this.combinedStream?.getVideoTracks().forEach((t) => t.stop());
    this.combinedStream = null;
    this.recorder = null;
  }
}

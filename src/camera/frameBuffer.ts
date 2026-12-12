/**
 * Double-buffered video frame stabilizer for real-time camera & editor canvases.
 *
 * Root causes prevented:
 * 1. Drawing a <video> directly with ctx.filter on Chromium/ANGLE D3D11 can produce
 *    intermittent black frames; copying into a clean offscreen buffer first avoids this.
 * 2. When a camera frame or seek frame is temporarily unavailable (readyState < 2,
 *    seeking, brief track mute, or pure 0,0,0 dropped decoder buffer), returning the
 *    last valid captured frame prevents black-screen flickering in both live preview
 *    and canvas.captureStream() recordings.
 * 3. Compositing everything onto an offscreen compositeCanvas before blitting onto the
 *    visible <canvas> guarantees MediaRecorder never captures half-drawn or cleared buffers.
 */
export class CanvasFrameStabilizer {
  private rawCanvas: HTMLCanvasElement | null = null;
  private rawCtx: CanvasRenderingContext2D | null = null;
  private validCanvas: HTMLCanvasElement | null = null;
  private validCtx: CanvasRenderingContext2D | null = null;
  private compositeCanvas: HTMLCanvasElement | null = null;
  private compositeCtx: CanvasRenderingContext2D | null = null;
  private probeCanvas: HTMLCanvasElement | null = null;
  private probeCtx: CanvasRenderingContext2D | null = null;

  private hasValid = false;
  private validWidth = 0;
  private validHeight = 0;
  private probeCounter = 0;

  private ensureSize(
    canvas: HTMLCanvasElement | null,
    ctx: CanvasRenderingContext2D | null,
    w: number,
    h: number
  ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
    const c = canvas ?? document.createElement('canvas');
    const context = ctx ?? c.getContext('2d', { alpha: false });
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    if (context) {
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
    }
    return { canvas: c, ctx: context };
  }

  /**
   * Samples a tiny 16x9 downscaled proxy to detect completely uninitialized/dropped
   * pure-zero (0,0,0,0 or 0,0,0) GPU video frames without rejecting dark real rooms
   * (real camera sensors have thermal noise > 0 and non-zero samples).
   */
  private isBlankFrame(source: HTMLCanvasElement): boolean {
    if (!this.probeCanvas) {
      this.probeCanvas = document.createElement('canvas');
      this.probeCanvas.width = 16;
      this.probeCanvas.height = 9;
      this.probeCtx = this.probeCanvas.getContext('2d', { willReadFrequently: true });
    }
    const pCtx = this.probeCtx;
    if (!pCtx) return false;
    try {
      pCtx.clearRect(0, 0, 16, 9);
      pCtx.drawImage(source, 0, 0, 16, 9);
      const data = pCtx.getImageData(0, 0, 16, 9).data;
      let maxRgb = 0;
      let maxAlpha = 0;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a > maxAlpha) maxAlpha = a;
        const m = Math.max(data[i], data[i + 1], data[i + 2]);
        if (m > maxRgb) maxRgb = m;
        if (maxAlpha > 0 && maxRgb > 2) return false;
      }
      return maxAlpha === 0 || maxRgb === 0;
    } catch {
      return false;
    }
  }

  /**
   * Captures a fresh frame from `video` if ready and valid; otherwise preserves and
   * returns the previous valid captured frame canvas so callers never paint black.
   */
  captureVideoFrame(
    video: HTMLVideoElement,
    targetW: number,
    targetH: number
  ): HTMLCanvasElement | null {
    const canSample =
      video.readyState >= 2 &&
      !video.ended &&
      video.videoWidth > 0 &&
      video.videoHeight > 0 &&
      !video.seeking;

    if (canSample) {
      // Probe for pure-zero dropped decoder frames only at startup and ~0.7Hz (avoids 60Hz double-copy + GPU readback)
      const shouldProbe = !this.hasValid || this.probeCounter < 2 || this.probeCounter % 45 === 0;
      this.probeCounter += 1;

      const targetPair = shouldProbe
        ? this.ensureSize(this.rawCanvas, this.rawCtx, targetW, targetH)
        : this.ensureSize(this.validCanvas, this.validCtx, targetW, targetH);
      if (shouldProbe) {
        this.rawCanvas = targetPair.canvas;
        this.rawCtx = targetPair.ctx;
      } else {
        this.validCanvas = targetPair.canvas;
        this.validCtx = targetPair.ctx;
      }

      const drawCtx = targetPair.ctx;
      if (drawCtx) {
        try {
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const srcAspect = vw / Math.max(1, vh);
          const dstAspect = targetW / Math.max(1, targetH);
          if (Math.abs(srcAspect - dstAspect) > 0.02) {
            let sx = 0;
            let sy = 0;
            let sw = vw;
            let sh = vh;
            if (srcAspect > dstAspect) {
              sw = Math.round(vh * dstAspect);
              sx = Math.round((vw - sw) / 2);
            } else {
              sh = Math.round(vw / dstAspect);
              sy = Math.round((vh - sh) / 2);
            }
            drawCtx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
          } else {
            drawCtx.drawImage(video, 0, 0, targetW, targetH);
          }
          if (shouldProbe && this.rawCanvas) {
            const blank = this.hasValid && this.isBlankFrame(this.rawCanvas);
            if (!blank) {
              const validPair = this.ensureSize(this.validCanvas, this.validCtx, targetW, targetH);
              this.validCanvas = validPair.canvas;
              this.validCtx = validPair.ctx;
              if (this.validCtx) {
                this.validCtx.drawImage(this.rawCanvas, 0, 0, targetW, targetH);
                this.validWidth = targetW;
                this.validHeight = targetH;
                this.hasValid = true;
              }
            }
          } else {
            this.validWidth = targetW;
            this.validHeight = targetH;
            this.hasValid = true;
          }
        } catch {
          // Keep existing validCanvas when transient GPU upload/read error occurs
        }
      }
    }

    if (this.hasValid && this.validCanvas && this.validWidth > 0 && this.validHeight > 0) {
      return this.validCanvas;
    }
    return null;
  }

  /**
   * Returns a double-buffered offscreen 2D context sized cleanly to `w x h`.
   */
  getCompositeSurface(w: number, h: number): {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
  } | null {
    const pair = this.ensureSize(this.compositeCanvas, this.compositeCtx, w, h);
    this.compositeCanvas = pair.canvas;
    this.compositeCtx = pair.ctx;
    if (!this.compositeCtx) return null;
    return { canvas: this.compositeCanvas, ctx: this.compositeCtx };
  }

  /**
   * Atomically blits the finished composite buffer onto the display canvas, only resizing
   * the display canvas when not locked by an active MediaRecorder captureStream.
   */
  commitToDisplayCanvas(
    displayCanvas: HTMLCanvasElement,
    lockResolution: boolean
  ): void {
    if (!this.compositeCanvas || !this.hasValid) return;
    const cw = this.compositeCanvas.width;
    const ch = this.compositeCanvas.height;
    if (!lockResolution && (displayCanvas.width !== cw || displayCanvas.height !== ch)) {
      displayCanvas.width = cw;
      displayCanvas.height = ch;
    }
    const dstW = displayCanvas.width || cw;
    const dstH = displayCanvas.height || ch;
    if (displayCanvas.width === 0) displayCanvas.width = cw;
    if (displayCanvas.height === 0) displayCanvas.height = ch;
    const dCtx = displayCanvas.getContext('2d');
    if (!dCtx) return;
    dCtx.imageSmoothingEnabled = true;
    dCtx.imageSmoothingQuality = 'high';
    dCtx.drawImage(this.compositeCanvas, 0, 0, dstW, dstH);
  }

  hasValidFrame(): boolean {
    return this.hasValid;
  }

  reset(): void {
    this.hasValid = false;
    this.validWidth = 0;
    this.validHeight = 0;
    this.probeCounter = 0;
  }
}

export function isStreamVideoLive(stream: MediaStream | null): boolean {
  if (!stream || !stream.active) return false;
  const track = stream.getVideoTracks()[0];
  return Boolean(track && track.readyState === 'live');
}

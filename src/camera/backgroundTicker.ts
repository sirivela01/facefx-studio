/**
 * Background-safe render ticker using an inline Web Worker.
 * Browsers throttle requestAnimationFrame to 0-1 FPS when a tab is hidden or
 * behind another desktop application (VS Code, Word, Chrome, etc.).
 * Switching to this Web Worker ticker keeps FaceFX mask tracking, AI background
 * replacement, Document PiP, and MediaRecorder recording running smoothly.
 */
export class BackgroundRenderTicker {
  private worker: Worker | null = null;
  private fallbackTimer: number | null = null;
  private callback: ((now: number) => void) | null = null;
  private active = false;

  start(fps: number, onTick: (now: number) => void) {
    this.stop();
    this.callback = onTick;
    this.active = true;
    const intervalMs = Math.max(16, Math.round(1000 / Math.max(15, Math.min(60, fps))));

    if (typeof Worker !== 'undefined') {
      try {
        const src = `
          let timer = null;
          self.onmessage = (e) => {
            if (e.data && e.data.cmd === 'start') {
              if (timer !== null) clearInterval(timer);
              timer = setInterval(() => self.postMessage('tick'), e.data.intervalMs || 33);
            } else if (e.data && e.data.cmd === 'stop') {
              if (timer !== null) { clearInterval(timer); timer = null; }
            }
          };
        `;
        const blob = new Blob([src], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        const w = new Worker(url);
        URL.revokeObjectURL(url);
        w.onmessage = () => {
          if (this.active && this.callback) {
            this.callback(performance.now());
          }
        };
        w.postMessage({ cmd: 'start', intervalMs });
        this.worker = w;
        return;
      } catch {
        // Fallback to setInterval below if CSP/worker creation fails
      }
    }

    this.fallbackTimer = window.setInterval(() => {
      if (this.active && this.callback) {
        this.callback(performance.now());
      }
    }, intervalMs);
  }

  stop() {
    this.active = false;
    this.callback = null;
    if (this.worker) {
      try {
        this.worker.postMessage({ cmd: 'stop' });
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
    }
    if (this.fallbackTimer !== null) {
      window.clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }

  isRunning(): boolean {
    return this.active;
  }
}

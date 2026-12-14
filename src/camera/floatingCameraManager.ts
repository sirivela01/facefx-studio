export type FloatingCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type FloatingControlAction =
  | 'record-start'
  | 'record-pause'
  | 'record-resume'
  | 'record-stop'
  | 'toggle-camera'
  | 'toggle-mic'
  | 'download-mp4'
  | 'close-floating';

export interface FloatingCameraState {
  recState: 'idle' | 'recording' | 'paused';
  recElapsed: number;
  cameraActive: boolean;
  micMuted: boolean;
  alwaysOnTop: boolean;
  compact: boolean;
  hasLastRecording: boolean;
  activeMaskName: string | null;
}

export interface FaceFxDesktopBridge {
  isDesktop: boolean;
  openFloatingWindow: () => Promise<boolean>;
  closeFloatingWindow: () => Promise<void>;
  minimizeFloatingWindow: () => Promise<void>;
  setAlwaysOnTop: (enabled: boolean) => Promise<boolean>;
  setCompactMode: (compact: boolean) => Promise<void>;
  snapCorner: (corner: FloatingCorner) => Promise<void>;
  pushState: (state: FloatingCameraState) => void;
  pushFrame: (dataUrl: string) => void;
  onControlAction: (cb: (action: FloatingControlAction) => void) => () => void;
  onFloatingClosed: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    facefxDesktop?: FaceFxDesktopBridge;
    documentPictureInPicture?: {
      requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
      window: Window | null;
    };
  }
}

export function isDesktopCompanion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.facefxDesktop?.isDesktop);
}

export function isDocumentPipSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.documentPictureInPicture?.requestWindow === 'function'
  );
}

export function isStandardPipSupported(): boolean {
  return (
    typeof document !== 'undefined' &&
    'pictureInPictureEnabled' in document &&
    Boolean((document as Document & { pictureInPictureEnabled?: boolean }).pictureInPictureEnabled)
  );
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = Math.floor(sec % 60)
    .toString()
    .padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * Manages the OS-level Always-on-Top Floating Camera Window:
 * 1. Electron Desktop Companion (`window.facefxDesktop`) when running as desktop app
 * 2. Browser Document Picture-in-Picture (`window.documentPictureInPicture`) with full controls
 * 3. Standard `<video>` Picture-in-Picture fallback
 */
export class FloatingCameraController {
  private pipWindow: Window | null = null;
  private pipVideo: HTMLVideoElement | null = null;
  private fallbackVideo: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private activeMode: 'none' | 'electron' | 'doc-pip' | 'video-pip' = 'none';
  private onActionCb: ((action: FloatingControlAction) => void) | null = null;
  private onCloseCb: (() => void) | null = null;
  private unsubDesktopControl: (() => void) | null = null;
  private unsubDesktopClose: (() => void) | null = null;
  private lastElectronFrameAt = 0;

  getMode(): 'none' | 'electron' | 'doc-pip' | 'video-pip' {
    return this.activeMode;
  }

  isOpen(): boolean {
    return this.activeMode !== 'none';
  }

  async open(
    sourceCanvas: HTMLCanvasElement,
    fps: number,
    initialState: FloatingCameraState,
    onAction: (action: FloatingControlAction) => void,
    onClose: () => void
  ): Promise<'electron' | 'doc-pip' | 'video-pip'> {
    this.onActionCb = onAction;
    this.onCloseCb = onClose;

    // 1. Electron Native Always-on-Top Window
    if (isDesktopCompanion() && window.facefxDesktop) {
      await this.close();
      this.onActionCb = onAction;
      this.onCloseCb = onClose;
      this.unsubDesktopControl = window.facefxDesktop.onControlAction((act) => {
        this.onActionCb?.(act);
      });
      this.unsubDesktopClose = window.facefxDesktop.onFloatingClosed(() => {
        this.activeMode = 'none';
        this.onCloseCb?.();
      });
      const ok = await window.facefxDesktop.openFloatingWindow();
      if (ok) {
        this.activeMode = 'electron';
        window.facefxDesktop.pushState(initialState);
        return 'electron';
      }
    }

    // Share single composited canvas stream (zero duplicate camera/AI)
    if (!this.stream) {
      this.stream = sourceCanvas.captureStream(fps);
    }

    // 2. Document Picture-in-Picture (Chrome/Edge OS-level always-on-top floating window with controls)
    if (isDocumentPipSupported() && window.documentPictureInPicture) {
      await this.close();
      this.onActionCb = onAction;
      this.onCloseCb = onClose;
      this.stream = sourceCanvas.captureStream(fps);

      const pipWin = await window.documentPictureInPicture.requestWindow({
        width: initialState.compact ? 360 : 520,
        height: initialState.compact ? 275 : 385,
      });
      this.pipWindow = pipWin;
      this.activeMode = 'doc-pip';

      this.buildDocumentPipUi(pipWin, this.stream, initialState);
      pipWin.addEventListener('pagehide', () => {
        if (this.activeMode === 'doc-pip') {
          this.activeMode = 'none';
          this.pipWindow = null;
          this.pipVideo = null;
          this.onCloseCb?.();
        }
      });
      return 'doc-pip';
    }

    // 3. Standard Video Picture-in-Picture fallback
    if (isStandardPipSupported()) {
      await this.close();
      this.onActionCb = onAction;
      this.onCloseCb = onClose;
      this.stream = sourceCanvas.captureStream(fps);
      const vid = document.createElement('video');
      vid.muted = true;
      vid.playsInline = true;
      vid.autoplay = true;
      vid.srcObject = this.stream;
      vid.style.position = 'fixed';
      vid.style.width = '2px';
      vid.style.height = '2px';
      vid.style.opacity = '0.001';
      vid.style.pointerEvents = 'none';
      document.body.appendChild(vid);
      await vid.play();
      await (vid as HTMLVideoElement & { requestPictureInPicture: () => Promise<unknown> }).requestPictureInPicture();
      this.fallbackVideo = vid;
      this.activeMode = 'video-pip';
      vid.addEventListener('leavepictureinpicture', () => {
        if (this.activeMode === 'video-pip') {
          this.activeMode = 'none';
          this.fallbackVideo?.remove();
          this.fallbackVideo = null;
          this.onCloseCb?.();
        }
      });
      return 'video-pip';
    }

    throw new Error(
      'Always-on-top Floating Window requires Chrome/Edge Document Picture-in-Picture or the FaceFX Desktop Companion app.'
    );
  }

  private buildDocumentPipUi(pipWin: Window, stream: MediaStream, state: FloatingCameraState) {
    const doc = pipWin.document;
    doc.title = 'FaceFX Floating Camera';
    doc.body.style.cssText =
      'margin:0;padding:0;background:#09090f;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;height:100vh;overflow:hidden;user-select:none;';

    doc.body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;background:#11111b;border-bottom:1px solid rgba(255,255,255,0.1);font-size:11px;">
        <div style="display:flex;align-items:center;gap:6px;font-weight:700;">
          <span id="fx-rec-dot" style="width:8px;height:8px;border-radius:999px;background:${state.recState === 'recording' ? '#ef4444' : '#22c55e'};display:inline-block;"></span>
          <span>FaceFX Floating Cam</span>
          <span id="fx-rec-timer" style="font-family:monospace;color:${state.recState === 'idle' ? '#a1a1aa' : '#fca5a5'};font-weight:700;">${state.recState === 'idle' ? 'LIVE' : `REC ${formatSec(state.recElapsed)}`}</span>
        </div>
        <div style="display:flex;align-items:center;gap:4px;">
          <button id="fx-expand-btn" title="Expand / Collapse" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#e4e4e7;border-radius:6px;padding:3px 7px;font-size:10px;cursor:pointer;">${state.compact ? 'Expand' : 'Compact'}</button>
          <button id="fx-close-btn" title="Close Floating Window" style="background:rgba(239,68,68,0.18);border:1px solid rgba(239,68,68,0.35);color:#fecaca;border-radius:6px;padding:3px 7px;font-size:10px;cursor:pointer;">Close</button>
        </div>
      </div>
      <div style="position:relative;flex:1;background:#040408;display:flex;align-items:center;justify-content:center;overflow:hidden;">
        <video id="fx-pip-video" autoplay playsinline muted style="width:100%;height:100%;object-fit:contain;"></video>
        <div id="fx-mask-badge" style="position:absolute;top:8px;left:8px;background:rgba(9,9,15,0.72);border:1px solid rgba(255,255,255,0.15);padding:2px 8px;border-radius:999px;font-size:10px;color:#e4e4e7;">
          ${state.activeMaskName || 'Live Camera'}
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;padding:8px;background:#11111b;border-top:1px solid rgba(255,255,255,0.1);">
        <button id="fx-rec-start" style="background:linear-gradient(90deg,#e11d48,#ef4444);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:700;cursor:pointer;">Start Rec</button>
        <button id="fx-rec-pause" style="background:rgba(245,158,11,0.2);border:1px solid rgba(245,158,11,0.45);color:#fde68a;border-radius:8px;padding:6px 9px;font-size:11px;font-weight:600;cursor:pointer;display:none;">Pause</button>
        <button id="fx-rec-stop" style="background:#dc2626;border:none;color:#fff;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:700;cursor:pointer;display:none;">Stop</button>
        <button id="fx-cam-btn" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#e4e4e7;border-radius:8px;padding:6px 9px;font-size:11px;cursor:pointer;">Cam: ON</button>
        <button id="fx-mic-btn" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#e4e4e7;border-radius:8px;padding:6px 9px;font-size:11px;cursor:pointer;">Mic: ON</button>
        <button id="fx-dl-btn" style="background:linear-gradient(90deg,#7c3aed,#06b6d4);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:700;cursor:pointer;display:none;">Download MP4</button>
      </div>
    `;

    const videoEl = doc.getElementById('fx-pip-video') as HTMLVideoElement | null;
    if (videoEl) {
      videoEl.srcObject = stream;
      void videoEl.play().catch(() => {});
      this.pipVideo = videoEl;
    }

    doc.getElementById('fx-rec-start')?.addEventListener('click', () => this.onActionCb?.('record-start'));
    doc.getElementById('fx-rec-pause')?.addEventListener('click', () => {
      const btn = doc.getElementById('fx-rec-pause');
      const isPaused = btn?.textContent === 'Resume';
      this.onActionCb?.(isPaused ? 'record-resume' : 'record-pause');
    });
    doc.getElementById('fx-rec-stop')?.addEventListener('click', () => this.onActionCb?.('record-stop'));
    doc.getElementById('fx-cam-btn')?.addEventListener('click', () => this.onActionCb?.('toggle-camera'));
    doc.getElementById('fx-mic-btn')?.addEventListener('click', () => this.onActionCb?.('toggle-mic'));
    doc.getElementById('fx-dl-btn')?.addEventListener('click', () => this.onActionCb?.('download-mp4'));
    doc.getElementById('fx-close-btn')?.addEventListener('click', () => {
      void this.close();
      this.onCloseCb?.();
    });
    doc.getElementById('fx-expand-btn')?.addEventListener('click', () => {
      if (!this.pipWindow) return;
      const isCurrentlyCompact = this.pipWindow.innerWidth < 430;
      try {
        this.pipWindow.resizeTo(isCurrentlyCompact ? 520 : 360, isCurrentlyCompact ? 385 : 275);
        const expBtn = doc.getElementById('fx-expand-btn');
        if (expBtn) expBtn.textContent = isCurrentlyCompact ? 'Compact' : 'Expand';
      } catch {
        // ignore if browser restricts resizeTo
      }
    });

    this.updateState(state);
  }

  updateState(state: FloatingCameraState) {
    if (this.activeMode === 'electron' && window.facefxDesktop) {
      window.facefxDesktop.pushState(state);
      return;
    }
    if (this.activeMode !== 'doc-pip' || !this.pipWindow || this.pipWindow.closed) return;

    const doc = this.pipWindow.document;
    const dot = doc.getElementById('fx-rec-dot');
    const timer = doc.getElementById('fx-rec-timer');
    const startBtn = doc.getElementById('fx-rec-start');
    const pauseBtn = doc.getElementById('fx-rec-pause');
    const stopBtn = doc.getElementById('fx-rec-stop');
    const camBtn = doc.getElementById('fx-cam-btn');
    const micBtn = doc.getElementById('fx-mic-btn');
    const dlBtn = doc.getElementById('fx-dl-btn');
    const maskBadge = doc.getElementById('fx-mask-badge');

    if (dot) {
      dot.style.background =
        state.recState === 'recording'
          ? '#ef4444'
          : state.recState === 'paused'
            ? '#f59e0b'
            : '#22c55e';
    }
    if (timer) {
      timer.textContent =
        state.recState === 'idle'
          ? 'LIVE'
          : `${state.recState === 'paused' ? 'PAUSED' : 'REC'} ${formatSec(state.recElapsed)}`;
      timer.style.color = state.recState === 'idle' ? '#a1a1aa' : '#fca5a5';
    }
    if (startBtn) startBtn.style.display = state.recState === 'idle' ? 'inline-block' : 'none';
    if (pauseBtn) {
      pauseBtn.style.display = state.recState !== 'idle' ? 'inline-block' : 'none';
      pauseBtn.textContent = state.recState === 'paused' ? 'Resume' : 'Pause';
    }
    if (stopBtn) stopBtn.style.display = state.recState !== 'idle' ? 'inline-block' : 'none';
    if (camBtn) camBtn.textContent = state.cameraActive ? 'Cam: ON' : 'Cam: OFF';
    if (micBtn) micBtn.textContent = state.micMuted ? 'Mic: OFF' : 'Mic: ON';
    if (dlBtn) dlBtn.style.display = state.hasLastRecording && state.recState === 'idle' ? 'inline-block' : 'none';
    if (maskBadge) maskBadge.textContent = state.activeMaskName || 'Live Camera';
  }

  pushCanvasFrameIfElectron(canvas: HTMLCanvasElement, nowMs: number) {
    if (this.activeMode !== 'electron' || !window.facefxDesktop) return;
    if (nowMs - this.lastElectronFrameAt < 32) return;
    this.lastElectronFrameAt = nowMs;
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      window.facefxDesktop.pushFrame(dataUrl);
    } catch {
      // ignore transient frame encode error
    }
  }

  async setAlwaysOnTop(enabled: boolean): Promise<boolean> {
    if (this.activeMode === 'electron' && window.facefxDesktop) {
      return window.facefxDesktop.setAlwaysOnTop(enabled);
    }
    return this.activeMode === 'doc-pip' || this.activeMode === 'video-pip';
  }

  async snapCorner(corner: FloatingCorner) {
    if (this.activeMode === 'electron' && window.facefxDesktop) {
      await window.facefxDesktop.snapCorner(corner);
      return;
    }
    if (this.activeMode === 'doc-pip' && this.pipWindow && !this.pipWindow.closed) {
      const sw = window.screen.availWidth;
      const sh = window.screen.availHeight;
      const w = this.pipWindow.outerWidth || 380;
      const h = this.pipWindow.outerHeight || 290;
      const pad = 20;
      const x = corner.endsWith('right') ? sw - w - pad : pad;
      const y = corner.startsWith('bottom') ? sh - h - pad : pad;
      try {
        this.pipWindow.moveTo(x, y);
      } catch {
        // ignore if browser restricts moveTo
      }
    }
  }

  async close() {
    this.unsubDesktopControl?.();
    this.unsubDesktopControl = null;
    this.unsubDesktopClose?.();
    this.unsubDesktopClose = null;

    if (this.activeMode === 'electron' && window.facefxDesktop) {
      await window.facefxDesktop.closeFloatingWindow();
    }
    if (this.pipWindow && !this.pipWindow.closed) {
      try {
        this.pipWindow.close();
      } catch {
        // ignore
      }
    }
    this.pipWindow = null;
    if (this.pipVideo) {
      this.pipVideo.srcObject = null;
      this.pipVideo = null;
    }
    if (this.fallbackVideo) {
      if ((document as Document & { pictureInPictureElement?: Element | null }).pictureInPictureElement === this.fallbackVideo) {
        await (document as Document & { exitPictureInPicture?: () => Promise<void> }).exitPictureInPicture?.().catch(() => {});
      }
      this.fallbackVideo.srcObject = null;
      this.fallbackVideo.remove();
      this.fallbackVideo = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.activeMode = 'none';
  }
}

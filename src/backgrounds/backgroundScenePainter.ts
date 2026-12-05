import { useEffect, useState } from 'react';
import { VirtualBackgroundPreset } from '@/types/studio';

const BASE = import.meta.env.BASE_URL || '/';
const sceneCanvasCache = new Map<string, HTMLCanvasElement>();
const thumbCache = new Map<string, string>();
const listeners = new Map<string, Set<(url: string) => void>>();
const persistentListeners = new Map<string, Set<(url: string) => void>>();
const photoStarted = new Set<string>();
const queue: VirtualBackgroundPreset[] = [];
let queueActive = false;

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function drawBokehDots(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  color: string,
  minR = 8,
  maxR = 45,
  seedOffset = 1
) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const x = seededRand(i * 3.1 + seedOffset) * w;
    const y = seededRand(i * 7.7 + seedOffset) * h;
    const r = minR + seededRand(i * 11.3 + seedOffset) * (maxR - minR);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPerspectiveFloor(ctx: CanvasRenderingContext2D, w: number, h: number, horizonY: number, color: string) {
  const floor = ctx.createLinearGradient(0, horizonY, 0, h);
  floor.addColorStop(0, 'rgba(0,0,0,0.45)');
  floor.addColorStop(1, color);
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizonY, w, h - horizonY);
}

function paintSceneToCanvas(preset: VirtualBackgroundPreset, w = 1280, h = 720): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const p = preset.primaryColor;
  const s = preset.secondaryColor || preset.primaryColor;
  const a = preset.accentColor || '#ffffff';

  if (preset.sceneKind === 'solid') {
    ctx.fillStyle = p;
    ctx.fillRect(0, 0, w, h);
    // Subtle studio cyclorama edge softness so solid backdrops feel photographic
    const v = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.12, w * 0.5, h * 0.5, w * 0.72);
    v.addColorStop(0, 'rgba(255,255,255,0.06)');
    v.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    return canvas;
  }

  if (preset.sceneKind === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, p);
    g.addColorStop(0.55, s);
    g.addColorStop(1, a);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    drawBokehDots(ctx, w, h, 14, 'rgba(255,255,255,0.14)', 40, 180, 12);
    return canvas;
  }

  // Base backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, p);
  bg.addColorStop(1, s);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  switch (preset.id) {
    case 'studio-minimalist': {
      const sweep = ctx.createRadialGradient(w * 0.5, h * 0.36, 30, w * 0.5, h * 0.5, w * 0.68);
      sweep.addColorStop(0, '#ffffff');
      sweep.addColorStop(0.6, p);
      sweep.addColorStop(1, s);
      ctx.fillStyle = sweep;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = a;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(w * (0.1 + i * 0.22), 0);
        ctx.lineTo(w * (0.2 + i * 0.22), 0);
        ctx.lineTo(w * (0.35 + i * 0.22), h);
        ctx.lineTo(w * (0.22 + i * 0.22), h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      break;
    }

    case 'nature-green-forest': {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#064e3b');
      sky.addColorStop(1, '#022c22');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let r = 0; r < 6; r++) {
        const g = ctx.createLinearGradient(w * 0.2, 0, w * (0.25 + r * 0.14), h);
        g.addColorStop(0, 'rgba(253, 230, 138, 0.25)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(w * 0.18 + r * 20, 0);
        ctx.lineTo(w * 0.24 + r * 20, 0);
        ctx.lineTo(w * (0.28 + r * 0.16), h);
        ctx.lineTo(w * (0.14 + r * 0.16), h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      for (let t = 0; t < 24; t++) {
        const tx = t * (w / 20) - 30;
        const th = 260 + seededRand(t * 4.1) * 280;
        ctx.fillStyle = t % 2 === 0 ? '#065f46' : '#052e16';
        ctx.beginPath();
        ctx.moveTo(tx, h);
        ctx.lineTo(tx + 45, h - th);
        ctx.lineTo(tx + 90, h);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'creative-space-galaxy': {
      ctx.fillStyle = '#030308';
      ctx.fillRect(0, 0, w, h);
      drawBokehDots(ctx, w, h, 14, 'rgba(124, 58, 237, 0.32)', 90, 260, 5);
      drawBokehDots(ctx, w, h, 10, 'rgba(34, 211, 238, 0.25)', 70, 220, 9);
      ctx.fillStyle = '#ffffff';
      for (let st = 0; st < 260; st++) {
        const sx = seededRand(st * 1.7) * w;
        const sy = seededRand(st * 5.3) * h;
        const sr = 0.8 + seededRand(st * 9.1) * 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'creative-abstract-art': {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      [s, a, '#a855f7', '#fbbf24'].forEach((col, idx) => {
        ctx.fillStyle = `${col}55`;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 120) {
          ctx.lineTo(x, h * 0.35 + Math.sin(x * 0.005 + idx * 1.4) * 160 + idx * 55);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      });
      break;
    }

    case 'creative-gaming-room':
    case 'creative-colorful-neon': {
      ctx.fillStyle = '#0a0814';
      ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = 4;
      for (let i = 0; i < 12; i++) {
        const hx = 140 + (i % 4) * 320;
        const hy = 130 + Math.floor(i / 4) * 210;
        const col = i % 2 === 0 ? s : a;
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 22;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (k * Math.PI) / 3;
          const px = hx + Math.cos(ang) * 72;
          const py = hy + Math.sin(ang) * 72;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      break;
    }

    case 'special-royal-palace': {
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = a;
      ctx.lineWidth = 8;
      [0.2, 0.5, 0.8].forEach((xr) => {
        ctx.beginPath();
        ctx.arc(w * xr, h * 0.34, 140, Math.PI, 0);
        ctx.lineTo(w * xr + 140, h * 0.85);
        ctx.moveTo(w * xr - 140, h * 0.34);
        ctx.lineTo(w * xr - 140, h * 0.85);
        ctx.stroke();
      });
      drawBokehDots(ctx, w, h, 24, 'rgba(251, 191, 36, 0.32)', 20, 90, 6);
      drawPerspectiveFloor(ctx, w, h, h * 0.8, '#140c06');
      break;
    }

    case 'hist-imperial-durbar':
    case 'hist-mughal-palace':
    case 'hist-roman-rotunda': {
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = a;
      ctx.lineWidth = 7;
      [0.2, 0.5, 0.8].forEach((xr) => {
        ctx.beginPath();
        ctx.arc(w * xr, h * 0.34, 140, Math.PI, 0);
        ctx.lineTo(w * xr + 140, h * 0.85);
        ctx.moveTo(w * xr - 140, h * 0.34);
        ctx.lineTo(w * xr - 140, h * 0.85);
        ctx.stroke();
      });
      drawBokehDots(ctx, w, h, 20, 'rgba(251, 191, 36, 0.28)', 20, 90, 8);
      drawPerspectiveFloor(ctx, w, h, h * 0.8, '#140c06');
      break;
    }

    case 'hist-medieval-castle':
    case 'special-luxury-living':
    default: {
      const room = ctx.createLinearGradient(0, 0, w, h);
      room.addColorStop(0, '#292524');
      room.addColorStop(1, '#0c0a09');
      ctx.fillStyle = room;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(254, 243, 199, 0.14)';
      ctx.fillRect(w * 0.1, h * 0.08, w * 0.24, h * 0.62);
      drawBokehDots(ctx, w, h, 10, 'rgba(251, 191, 36, 0.26)', 65, 190, 2);
      drawPerspectiveFloor(ctx, w, h, h * 0.74, '#09090b');
      break;
    }
  }

  return canvas;
}

function drawCoverPhoto(canvas: HTMLCanvasElement, img: HTMLImageElement) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx || img.naturalWidth === 0 || img.naturalHeight === 0) return;
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function buildThumbFromCanvas(full: HTMLCanvasElement): string {
  const thumb = document.createElement('canvas');
  thumb.width = 320;
  thumb.height = 180;
  const ctx = thumb.getContext('2d')!;
  ctx.drawImage(full, 0, 0, thumb.width, thumb.height);
  return thumb.toDataURL('image/jpeg', 0.86);
}

function ensureRealPhotoLoaded(preset: VirtualBackgroundPreset, targetCanvas: HTMLCanvasElement) {
  if (preset.sceneKind !== 'scene' || photoStarted.has(preset.id)) return;
  photoStarted.add(preset.id);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    drawCoverPhoto(targetCanvas, img);
    const updatedThumb = buildThumbFromCanvas(targetCanvas);
    thumbCache.set(preset.id, updatedThumb);
    persistentListeners.get(preset.id)?.forEach((cb) => cb(updatedThumb));
  };
  img.src = `${BASE}backgrounds/${preset.id}.jpg`;
}

export function getBackgroundCanvas(preset: VirtualBackgroundPreset): HTMLCanvasElement {
  const cached = sceneCanvasCache.get(preset.id);
  if (cached) {
    ensureRealPhotoLoaded(preset, cached);
    return cached;
  }
  const canvas = paintSceneToCanvas(preset, 1280, 720);
  sceneCanvasCache.set(preset.id, canvas);
  ensureRealPhotoLoaded(preset, canvas);
  return canvas;
}

export function getBackgroundThumbnail(preset: VirtualBackgroundPreset): string {
  const cached = thumbCache.get(preset.id);
  if (cached) return cached;

  const full = getBackgroundCanvas(preset);
  const url = buildThumbFromCanvas(full);
  thumbCache.set(preset.id, url);
  return url;
}

function drainQueue() {
  if (queueActive || queue.length === 0) return;
  queueActive = true;

  const step = () => {
    const batch = queue.splice(0, 4);
    for (const preset of batch) {
      const url = getBackgroundThumbnail(preset);
      const subs = listeners.get(preset.id);
      if (subs) {
        subs.forEach((cb) => cb(url));
        listeners.delete(preset.id);
      }
    }
    if (queue.length > 0) requestAnimationFrame(step);
    else queueActive = false;
  };
  requestAnimationFrame(step);
}

export function useBackgroundThumbnail(preset: VirtualBackgroundPreset): string | null {
  const [url, setUrl] = useState<string | null>(() => thumbCache.get(preset.id) ?? null);

  useEffect(() => {
    const cached = thumbCache.get(preset.id);
    if (cached) {
      setUrl(cached);
    }

    let pSet = persistentListeners.get(preset.id);
    if (!pSet) {
      pSet = new Set();
      persistentListeners.set(preset.id, pSet);
    }
    const cb = (u: string) => setUrl(u);
    pSet.add(cb);

    if (!cached) {
      let set = listeners.get(preset.id);
      if (!set) {
        set = new Set();
        listeners.set(preset.id, set);
        queue.push(preset);
        drainQueue();
      }
      set.add(cb);
    }

    return () => {
      listeners.get(preset.id)?.delete(cb);
      persistentListeners.get(preset.id)?.delete(cb);
    };
  }, [preset]);

  return url;
}

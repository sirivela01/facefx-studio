import { FrameConfig, FrameId } from '@/types/studio';

export interface FrameTemplateMeta {
  id: FrameId;
  name: string;
  tagline: string;
  accent: string;
}

export const FRAME_TEMPLATES: FrameTemplateMeta[] = [
  { id: 'none', name: 'No Frame', tagline: 'Clean full-bleed canvas', accent: '#52525b' },
  { id: 'vintage-35mm', name: 'Vintage 35mm Film', tagline: 'Kodak sprocket holes & frame index', accent: '#f59e0b' },
  { id: 'polaroid', name: 'Polaroid Frame', tagline: 'Classic instant print bottom caption', accent: '#f8fafc' },
  { id: 'cinema-widescreen', name: 'Cinema Widescreen', tagline: '2.39:1 anamorphic letterbox bars', accent: '#18181b' },
  { id: 'retro-camera', name: 'Retro Camera', tagline: 'Viewfinder brackets, AF cross & ISO', accent: '#22d3ee' },
  { id: 'vhs', name: 'VHS Frame', tagline: 'PLAY ▶ tape counter & SP mode HUD', accent: '#a855f7' },
  { id: 'neon', name: 'Neon Frame', tagline: 'Dual gradient glowing studio border', accent: '#8b5cf6' },
  { id: 'bw-border', name: 'Black & White Border', tagline: 'Fine-art gallery double mat frame', accent: '#e4e4e7' },
  { id: 'minimal-white', name: 'Minimal White Border', tagline: 'Clean editorial gallery border', accent: '#ffffff' },
  { id: 'rounded', name: 'Rounded Frame', tagline: 'Soft curved corners with dark mat', accent: '#60a5fa' },
  { id: 'instagram', name: 'Instagram Style', tagline: 'Creator story header & gradient rim', accent: '#ec4899' },
  { id: 'film-strip', name: 'Film Strip Frame', tagline: 'Multi-cell cinema reel border', accent: '#fb923c' },
  { id: 'custom-color', name: 'Custom Color Border', tagline: 'Pick your exact studio frame color', accent: '#34d399' },
];

export function renderFrameOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: FrameConfig,
  timeSec = 0
) {
  if (config.id === 'none' && !config.showTimestamp && !config.retroOverlay) return;

  ctx.save();
  ctx.globalAlpha = config.opacity;

  const scaleFactor = Math.max(0.3, config.size / 50);
  const t = Math.max(4, config.thickness * scaleFactor);
  const insetMargin = config.position === 'inset' ? Math.round(Math.min(width, height) * 0.03) : 0;

  switch (config.id) {
    case 'vintage-35mm': {
      const sideBar = Math.max(24, t * 1.6);
      ctx.fillStyle = '#0c0a09';
      ctx.fillRect(0, 0, sideBar, height);
      ctx.fillRect(width - sideBar, 0, sideBar, height);
      ctx.fillRect(0, 0, width, t * 0.6);
      ctx.fillRect(0, height - t * 0.6, width, t * 0.6);

      // Sprocket holes
      ctx.fillStyle = '#f5f5f4';
      const holeW = Math.max(8, sideBar * 0.42);
      const holeH = Math.max(12, sideBar * 0.55);
      const step = holeH * 1.9;
      for (let y = 14; y < height - 14; y += step) {
        ctx.beginPath();
        ctx.roundRect((sideBar - holeW) / 2, y, holeW, holeH, 3);
        ctx.roundRect(width - sideBar + (sideBar - holeW) / 2, y, holeW, holeH, 3);
        ctx.fill();
      }
      ctx.fillStyle = '#f59e0b';
      ctx.font = `600 ${Math.max(10, Math.round(sideBar * 0.28))}px "JetBrains Mono", monospace`;
      ctx.fillText('KODAK 400TX • 35MM', sideBar + 12, height - t * 0.15);
      break;
    }

    case 'polaroid': {
      const side = Math.max(14, t * 0.9);
      const bottom = Math.max(48, t * 3.1);
      ctx.fillStyle = '#fafaf9';
      ctx.fillRect(0, 0, width, side);
      ctx.fillRect(0, 0, side, height);
      ctx.fillRect(width - side, 0, side, height);
      ctx.fillRect(0, height - bottom, width, bottom);

      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 2;
      ctx.strokeRect(side, side, width - side * 2, height - side - bottom);

      ctx.fillStyle = '#27272a';
      ctx.font = `600 ${Math.max(13, Math.round(bottom * 0.28))}px Outfit, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(config.customText || 'FaceFX Studio • Instant Shot', width / 2, height - bottom * 0.36);
      break;
    }

    case 'cinema-widescreen': {
      const barH = Math.round(height * (0.08 + (config.size / 100) * 0.08));
      ctx.fillStyle = '#050507';
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
      break;
    }

    case 'retro-camera': {
      const pad = Math.max(20, t * 1.2);
      const bracketLen = Math.min(width, height) * 0.09;
      ctx.strokeStyle = config.color || '#22d3ee';
      ctx.lineWidth = 3;
      // 4 corner viewfinder brackets
      const corners = [
        [pad, pad, 1, 1],
        [width - pad, pad, -1, 1],
        [pad, height - pad, 1, -1],
        [width - pad, height - pad, -1, -1],
      ];
      corners.forEach(([cx, cy, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * bracketLen);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * bracketLen, cy);
        ctx.stroke();
      });
      // Center focus reticle
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(width / 2 - 22, height / 2 - 16, 44, 32);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(pad + 14, pad + 18, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText('REC  ISO 800  1/60  f/1.8', pad + 26, pad + 22);
      break;
    }

    case 'vhs': {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
      ctx.lineWidth = Math.max(4, t * 0.4);
      ctx.strokeRect(insetMargin + 8, insetMargin + 8, width - (insetMargin + 8) * 2, height - (insetMargin + 8) * 2);
      const fontSize = Math.max(14, Math.round(height * 0.032));
      ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 4;
      ctx.fillText('▶ PLAY', 28, 42);
      ctx.fillText('SP  HI-FI STEREO', width - 210, 42);
      const mins = Math.floor(timeSec / 60).toString().padStart(2, '0');
      const secs = Math.floor(timeSec % 60).toString().padStart(2, '0');
      const frames = Math.floor((timeSec % 1) * 30).toString().padStart(2, '0');
      ctx.fillText(`SLP 00:${mins}:${secs}:${frames}`, 28, height - 28);
      break;
    }

    case 'neon': {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#a855f7');
      grad.addColorStop(0.5, '#3b82f6');
      grad.addColorStop(1, '#22d3ee');
      ctx.strokeStyle = grad;
      ctx.lineWidth = t;
      ctx.shadowColor = '#8b5cf6';
      ctx.shadowBlur = 26;
      ctx.strokeRect(insetMargin + t / 2, insetMargin + t / 2, width - insetMargin * 2 - t, height - insetMargin * 2 - t);
      break;
    }

    case 'bw-border': {
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = t * 1.4;
      ctx.strokeRect(t * 0.7, t * 0.7, width - t * 1.4, height - t * 1.4);
      ctx.strokeStyle = '#f4f4f5';
      ctx.lineWidth = Math.max(2, t * 0.25);
      ctx.strokeRect(t * 1.5, t * 1.5, width - t * 3, height - t * 3);
      break;
    }

    case 'minimal-white': {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = t;
      ctx.strokeRect(insetMargin + t / 2, insetMargin + t / 2, width - insetMargin * 2 - t, height - insetMargin * 2 - t);
      break;
    }

    case 'rounded': {
      const r = Math.min(width, height) * 0.08;
      ctx.fillStyle = config.color === '#ffffff' ? '#09090f' : config.color;
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.roundRect(t * 0.6, t * 0.6, width - t * 1.2, height - t * 1.2, r);
      ctx.fill('evenodd');
      break;
    }

    case 'instagram': {
      const grad = ctx.createLinearGradient(0, height, width, 0);
      grad.addColorStop(0, '#f59e0b');
      grad.addColorStop(0.5, '#ec4899');
      grad.addColorStop(1, '#8b5cf6');
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(6, t * 0.55);
      ctx.beginPath();
      ctx.roundRect(insetMargin + 10, insetMargin + 10, width - (insetMargin + 10) * 2, height - (insetMargin + 10) * 2, 22);
      ctx.stroke();

      // Story pill badge
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.roundRect(24, 24, 154, 30, 15);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillText('✦ FaceFX Story', 38, 43);
      break;
    }

    case 'film-strip': {
      const topH = Math.max(28, t * 1.5);
      ctx.fillStyle = '#0a0a0c';
      ctx.fillRect(0, 0, width, topH);
      ctx.fillRect(0, height - topH, width, topH);
      ctx.fillStyle = '#e5e7eb';
      const holeW = topH * 0.55;
      const holeH = topH * 0.45;
      for (let x = 16; x < width - 16; x += holeW * 1.8) {
        ctx.beginPath();
        ctx.roundRect(x, (topH - holeH) / 2, holeW, holeH, 3);
        ctx.roundRect(x, height - topH + (topH - holeH) / 2, holeW, holeH, 3);
        ctx.fill();
      }
      break;
    }

    case 'custom-color': {
      ctx.strokeStyle = config.color || '#8b5cf6';
      ctx.lineWidth = t;
      ctx.strokeRect(insetMargin + t / 2, insetMargin + t / 2, width - insetMargin * 2 - t, height - insetMargin * 2 - t);
      break;
    }
  }

  // Optional Retro Timestamp / Overlay
  if (config.showTimestamp) {
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}  ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillStyle = '#fb923c';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 4;
    ctx.textAlign = 'right';
    ctx.fillText(dateStr, width - 24, height - 24);
  }

  if (config.retroOverlay) {
    ctx.fillStyle = 'rgba(255, 195, 110, 0.06)';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(width * 0.333, 0);
    ctx.lineTo(width * 0.333, height);
    ctx.moveTo(width * 0.666, 0);
    ctx.lineTo(width * 0.666, height);
    ctx.moveTo(0, height * 0.333);
    ctx.lineTo(width, height * 0.333);
    ctx.moveTo(0, height * 0.666);
    ctx.lineTo(width, height * 0.666);
    ctx.stroke();
  }

  ctx.restore();
}

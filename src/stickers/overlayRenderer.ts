import { EditorOverlay } from '@/types/studio';

const loadedLogos = new Map<string, HTMLImageElement>();

function getLogoImage(dataUrl: string): HTMLImageElement | null {
  if (loadedLogos.has(dataUrl)) {
    const img = loadedLogos.get(dataUrl)!;
    return img.complete ? img : null;
  }
  const img = new Image();
  img.src = dataUrl;
  loadedLogos.set(dataUrl, img);
  return null;
}

export function renderOverlaysOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  overlays: EditorOverlay[],
  currentTime: number
) {
  for (const ov of overlays) {
    if (currentTime < ov.startTime || currentTime > ov.endTime) continue;

    const elapsed = Math.max(0, currentTime - ov.startTime);
    const remaining = Math.max(0, ov.endTime - currentTime);

    ctx.save();
    let alpha = ov.opacity;
    let animScale = ov.scale;
    let offsetY = 0;
    let displayText = ov.content;

    if (ov.kind === 'timestamp') {
      const now = new Date();
      displayText = `${now.toLocaleDateString()} ${now.toLocaleTimeString()}`;
    }

    // Apply entrance / loop animations
    switch (ov.animation) {
      case 'fade-in':
        alpha *= Math.min(1, elapsed / 0.4) * Math.min(1, remaining / 0.25);
        break;
      case 'pop': {
        const t = Math.min(1, elapsed / 0.28);
        const spring = t < 0.7 ? (t / 0.7) * 1.18 : 1.18 - ((t - 0.7) / 0.3) * 0.18;
        animScale *= spring;
        break;
      }
      case 'slide-up': {
        const t = Math.min(1, elapsed / 0.35);
        offsetY = (1 - t) * 32;
        alpha *= t;
        break;
      }
      case 'pulse':
        animScale *= 1 + Math.sin(elapsed * 5) * 0.08;
        break;
      case 'bounce':
        offsetY = -Math.abs(Math.sin(elapsed * 4.5)) * 18;
        break;
      case 'typewriter': {
        const chars = Math.max(1, Math.floor(elapsed * 18));
        displayText = displayText.slice(0, chars);
        break;
      }
    }

    const px = (ov.x / 100) * width;
    const py = (ov.y / 100) * height + offsetY;

    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(px, py);
    ctx.rotate((ov.rotation * Math.PI) / 180);
    ctx.scale(animScale, animScale);

    if (ov.kind === 'logo' && ov.imageDataUrl) {
      const img = getLogoImage(ov.imageDataUrl);
      if (img) {
        const targetW = 120;
        const targetH = (img.naturalHeight / Math.max(1, img.naturalWidth)) * targetW;
        ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
      }
      ctx.restore();
      continue;
    }

    if (ov.kind === 'emoji' || ov.kind === 'animated-sticker') {
      const size = Math.max(24, ov.fontSize * 1.4);
      ctx.font = `${size}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (ov.kind === 'animated-sticker') {
        const wobble = Math.sin(elapsed * 6) * 0.12;
        ctx.rotate(wobble);
      }
      ctx.fillText(displayText, 0, 0);
      ctx.restore();
      continue;
    }

    // Text, Subtitle, Watermark, Timestamp
    const fontWeight = ov.kind === 'watermark' ? 600 : 700;
    const fontSize = Math.max(12, ov.fontSize);
    ctx.font = `${fontWeight} ${fontSize}px "${ov.fontFamily}", Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lines = displayText.split('\n');
    const lineHeight = fontSize * 1.25;
    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 20);
    const boxW = maxLineW + 26;
    const boxH = lines.length * lineHeight + 16;

    if (ov.bgColor && ov.bgColor !== 'transparent') {
      ctx.fillStyle = ov.bgColor;
      ctx.beginPath();
      ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 10);
      ctx.fill();
    }

    ctx.fillStyle = ov.color;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = ov.kind === 'watermark' ? 2 : 8;
    ctx.shadowOffsetY = 2;

    const startY = -((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, 0, startY + idx * lineHeight);
    });

    ctx.restore();
  }
}

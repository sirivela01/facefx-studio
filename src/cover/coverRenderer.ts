import { CoverBackgroundStyle, CoverDesignConfig, CoverTextLayer } from '@/types/studio';
import { COVER_DIMENSIONS, getCoverTemplateById } from '@/cover/coverTemplates';

const coverImgCache = new Map<string, HTMLImageElement>();

export function getCachedCoverImage(dataUrl?: string): HTMLImageElement | null {
  if (!dataUrl) return null;
  const cached = coverImgCache.get(dataUrl);
  if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = dataUrl;
  coverImgCache.set(dataUrl, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function loadCoverImageAsync(dataUrl?: string): Promise<HTMLImageElement | null> {
  if (!dataUrl) return Promise.resolve(null);
  const existing = getCachedCoverImage(dataUrl);
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      coverImgCache.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function drawAtmosphericBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: CoverBackgroundStyle,
  glowHex: string,
  glowStrengthPct: number,
  customBg: HTMLImageElement | null,
  brightnessPct: number,
  contrastPct: number,
  blurPx: number
) {
  const needsFilter =
    brightnessPct !== 100 ||
    contrastPct !== 100 ||
    (style === 'custom-image' && blurPx > 0);
  ctx.save();
  if (needsFilter) {
    ctx.filter = `brightness(${brightnessPct}%) contrast(${contrastPct}%)${style === 'custom-image' && blurPx > 0 ? ` blur(${blurPx}px)` : ''}`;
  }

  if (style === 'custom-image' && customBg) {
    const scale = Math.max(w / customBg.naturalWidth, h / customBg.naturalHeight) * 1.06;
    const dw = customBg.naturalWidth * scale;
    const dh = customBg.naturalHeight * scale;
    ctx.drawImage(customBg, (w - dw) / 2, (h - dh) / 2, dw, dh);
  } else {
    let topCol = '#140305';
    let midCol = '#5c0c14';
    let botCol = '#050203';

    switch (style) {
      case 'black-red-gradient':
        topCol = '#050407';
        midCol = '#6b0f1a';
        botCol = '#040203';
        break;
      case 'black-gold-luxury':
        topCol = '#090704';
        midCol = '#6b470c';
        botCol = '#040302';
        break;
      case 'dark-blue-futuristic':
        topCol = '#030816';
        midCol = '#0c4a6e';
        botCol = '#02050c';
        break;
      case 'royal-red':
        topCol = '#2a0408';
        midCol = '#991b1b';
        botCol = '#0b0204';
        break;
      case 'dramatic-historical':
        topCol = '#140c04';
        midCol = '#78350f';
        botCol = '#080502';
        break;
      case 'smoke-atmosphere':
        topCol = '#0c0c12';
        midCol = '#3f3f46';
        botCol = '#050507';
        break;
      case 'fire-embers':
        topCol = '#0c0302';
        midCol = '#9a3412';
        botCol = '#050101';
        break;
      case 'pro-studio':
        topCol = '#090d16';
        midCol = '#1e293b';
        botCol = '#05060a';
        break;
      default:
        break;
    }

    const baseGrad = ctx.createLinearGradient(0, 0, w * 0.25, h);
    baseGrad.addColorStop(0, topCol);
    baseGrad.addColorStop(0.45, midCol);
    baseGrad.addColorStop(1, botCol);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(-20, -20, w + 40, h + 40);
  }
  ctx.restore();

  // Radial cinematic spotlight
  const gAlpha = Math.max(0, Math.min(1, glowStrengthPct / 100)) * 0.65;
  const spot = ctx.createRadialGradient(w * 0.5, h * 0.36, 10, w * 0.5, h * 0.36, Math.max(w, h) * 0.62);
  spot.addColorStop(0, hexToRgba(glowHex, gAlpha));
  spot.addColorStop(0.55, hexToRgba(glowHex, gAlpha * 0.25));
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawTemplateAtmosphereAndFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  templateId: CoverDesignConfig['templateId']
) {
  const tpl = getCoverTemplateById(templateId);

  // Subtle smoke/particles deterministic per template
  if (tpl.frameAccent === 'sparks' || tpl.frameAccent === 'double-gold') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 42; i++) {
      const rx = ((Math.sin(i * 19.73) * 0.5 + 0.5) * 0.94 + 0.03) * w;
      const ry = ((Math.cos(i * 7.41) * 0.5 + 0.5) * 0.92 + 0.04) * h;
      const rad = 1.8 + (i % 5) * 1.4;
      const alpha = 0.22 + (i % 4) * 0.14;
      const g = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad * 3.5);
      g.addColorStop(0, hexToRgba(tpl.accentHex, alpha));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(rx, ry, rad * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Light streaks / flare
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const streak = ctx.createLinearGradient(0, h * 0.55, w, h * 0.64);
  streak.addColorStop(0, 'rgba(0,0,0,0)');
  streak.addColorStop(0.5, hexToRgba(tpl.glowHex, 0.22));
  streak.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, h * 0.52, w, h * 0.14);
  ctx.restore();

  // Frame accents
  const margin = Math.round(Math.min(w, h) * 0.035);
  ctx.save();
  if (tpl.frameAccent === 'double-gold') {
    ctx.strokeStyle = hexToRgba(tpl.accentHex, 0.72);
    ctx.lineWidth = 3;
    ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);
    ctx.strokeStyle = hexToRgba(tpl.highlightColor, 0.42);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(margin + 10, margin + 10, w - (margin + 10) * 2, h - (margin + 10) * 2);
  } else if (tpl.frameAccent === 'brackets' || tpl.frameAccent === 'hud-grid') {
    const arm = Math.round(Math.min(w, h) * 0.075);
    ctx.strokeStyle = hexToRgba(tpl.accentHex, 0.85);
    ctx.lineWidth = 5;
    const corners: Array<[number, number, number, number]> = [
      [margin, margin, 1, 1],
      [w - margin, margin, -1, 1],
      [margin, h - margin, 1, -1],
      [w - margin, h - margin, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * arm);
      ctx.stroke();
    }
  } else if (tpl.frameAccent === 'filmbars') {
    const barH = Math.round(h * 0.045);
    ctx.fillStyle = 'rgba(0,0,0,0.88)';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  } else if (tpl.frameAccent === 'minimal') {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);
  }
  ctx.restore();
}

function drawSubjectIntegration(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  config: CoverDesignConfig,
  subjectImg: HTMLImageElement | null,
  tplGlowHex: string
) {
  if (!config.subjectVisible || !subjectImg) return;

  const aspect = subjectImg.naturalWidth / Math.max(1, subjectImg.naturalHeight);
  const targetH = h * 0.72 * config.subjectZoom;
  const targetW = targetH * aspect;
  const cx = w * (0.5 + config.subjectX / 100);
  const cy = h * (0.44 + config.subjectY / 100);

  // Backlight halo behind subject so dark masks separate cleanly from dark background
  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy - targetH * 0.08, 10, cx, cy, Math.max(targetW, targetH) * 0.56);
  halo.addColorStop(0, hexToRgba(tplGlowHex, 0.55));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Soft-edged radial feathered cutout into offscreen or clip-feather via oval path + gradient
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - targetW / 2, cy - targetH / 2, targetW, targetH, Math.round(Math.min(targetW, targetH) * 0.06));
  ctx.clip();

  if (config.subjectShadow > 0) {
    ctx.shadowColor = `rgba(0,0,0,${(config.subjectShadow / 100) * 0.9})`;
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
  }
  ctx.filter = `brightness(${config.subjectBrightness}%) contrast(${config.subjectContrast}%)`;
  ctx.drawImage(subjectImg, cx - targetW / 2, cy - targetH / 2, targetW, targetH);
  ctx.restore();

  // Bottom dramatic shadow gradient over chest/lower area so Telugu headline pops with maximum contrast
  const botGrad = ctx.createLinearGradient(0, h * 0.44, 0, h);
  botGrad.addColorStop(0, 'rgba(4,4,8,0)');
  botGrad.addColorStop(0.42, 'rgba(6,4,8,0.68)');
  botGrad.addColorStop(1, 'rgba(4,3,6,0.96)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.44, w, h * 0.56);
}

function renderCoverTextLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  layer: CoverTextLayer
) {
  if (!layer.visible || !layer.text.trim()) return;

  const scaleRef = h >= w ? w / 1080 : h / 720;
  const fontSize = Math.max(16, Math.round(layer.fontSize * scaleRef));
  const lineH = fontSize * layer.lineSpacing;
  const maxW = w * (layer.maxWidthPct / 100);
  const hlSet = new Set(layer.highlightWords.map((hw) => hw.trim().toLowerCase()).filter(Boolean));

  ctx.save();
  ctx.translate((layer.x / 100) * w, (layer.y / 100) * h);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.font = `${layer.fontWeight} ${fontSize}px "${layer.fontFamily}", "Noto Sans Telugu", Outfit, sans-serif`;
  ctx.textBaseline = 'middle';

  // Split explicit newlines then wrap words cleanly per paragraph
  const paragraphs = layer.text.split('\n');
  const wrappedLines: Array<{ words: Array<{ text: string; isHl: boolean }>; totalW: number }> = [];
  const spaceW = ctx.measureText(' ').width;

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    let curLine: Array<{ text: string; isHl: boolean }> = [];
    let curW = 0;

    for (const wd of words) {
      const cleanWord = wd.replace(/[.,!?;:"'()]/g, '').toLowerCase();
      const isHl = hlSet.has(cleanWord) || hlSet.has(wd.toLowerCase());
      const wordW = ctx.measureText(wd).width;
      const needed = curLine.length === 0 ? wordW : curW + spaceW + wordW;
      if (curLine.length > 0 && needed > maxW) {
        wrappedLines.push({ words: curLine, totalW: curW });
        curLine = [{ text: wd, isHl }];
        curW = wordW;
      } else {
        curLine.push({ text: wd, isHl });
        curW = needed;
      }
    }
    if (curLine.length > 0) {
      wrappedLines.push({ words: curLine, totalW: curW });
    }
  }

  let cursorY = -((wrappedLines.length - 1) * lineH) / 2;
  const strokeW = Math.max(0, (layer.outlineWidth / 72) * fontSize);

  for (const line of wrappedLines) {
    let cursorX =
      layer.align === 'left'
        ? -maxW / 2
        : layer.align === 'right'
          ? maxW / 2 - line.totalW
          : -line.totalW / 2;

    for (const wordObj of line.words) {
      const wordW = ctx.measureText(wordObj.text).width;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.shadowColor = 'rgba(0,0,0,0.92)';
      ctx.shadowBlur = layer.shadowBlur;
      ctx.shadowOffsetY = Math.max(3, fontSize * 0.06);

      if (strokeW > 0) {
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.lineWidth = strokeW;
        ctx.strokeStyle = layer.outlineColor || '#000000';
        ctx.strokeText(wordObj.text, cursorX, cursorY);
      }
      ctx.fillStyle = wordObj.isHl ? layer.highlightColor : layer.color;
      ctx.fillText(wordObj.text, cursorX, cursorY);
      ctx.restore();
      cursorX += wordW + spaceW;
    }
    cursorY += lineH;
  }

  ctx.restore();
}

function drawMitramaBranding(ctx: CanvasRenderingContext2D, w: number, h: number, config: CoverDesignConfig) {
  if (!config.brandEnabled || !config.brandText.trim()) return;
  const scaleRef = h >= w ? w / 1080 : h / 720;
  const fontSize = Math.max(14, Math.round(config.brandSize * scaleRef));

  let bx = w * 0.5;
  let by = h * 0.085;
  if (config.brandPosition === 'top-left') {
    bx = w * 0.24;
    by = h * 0.085;
  } else if (config.brandPosition === 'top-right') {
    bx = w * 0.76;
    by = h * 0.085;
  } else if (config.brandPosition === 'bottom-center') {
    bx = w * 0.5;
    by = h * 0.92;
  }

  ctx.save();
  ctx.font = `800 ${fontSize}px "${config.brandFont}", Outfit, sans-serif`;
  const textW = ctx.measureText(config.brandText).width;
  const pillW = textW + fontSize * 1.4;
  const pillH = fontSize * 1.65;

  ctx.fillStyle = 'rgba(12, 4, 6, 0.82)';
  ctx.strokeStyle = hexToRgba(config.brandColor || '#fbbf24', 0.85);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(bx - pillW / 2, by - pillH / 2, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = config.brandColor || '#fbbf24';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(config.brandText, bx, by + 1);
  ctx.restore();
}

function drawInstagramGridSafeOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, safeOffsetY: number) {
  if (h <= w) return;
  const squareSize = w;
  const centerY = h / 2 + (safeOffsetY / 100) * h;
  const topY = Math.max(0, Math.min(h - squareSize, centerY - squareSize / 2));

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.fillRect(0, 0, w, topY);
  ctx.fillRect(0, topY + squareSize, w, h - (topY + squareSize));

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
  ctx.setLineDash([12, 8]);
  ctx.lineWidth = 3;
  ctx.strokeRect(4, topY, w - 8, squareSize);
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
  ctx.font = '700 22px Outfit, Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('IG PROFILE GRID 1:1 SAFE CROP ZONE', 24, topY + 32);
  ctx.restore();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(239,68,68,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Renders the full AI Cinematic Cover Design onto any Canvas 2D context.
 * Set `showSafeCropGuides = true` strictly for interactive editor preview (false for export/title card).
 */
export function renderCoverDesignToCanvas(
  ctx: CanvasRenderingContext2D,
  targetW: number,
  targetH: number,
  config: CoverDesignConfig,
  showSafeCropGuides = false
) {
  const tpl = getCoverTemplateById(config.templateId);
  const customBg = getCachedCoverImage(config.customBgDataUrl);
  const subjectImg = getCachedCoverImage(config.subjectFrameDataUrl);

  ctx.save();
  ctx.clearRect(0, 0, targetW, targetH);

  drawAtmosphericBackground(
    ctx,
    targetW,
    targetH,
    config.backgroundStyle,
    tpl.glowHex,
    config.glowStrength,
    customBg,
    config.bgBrightness,
    config.bgContrast,
    config.bgBlur
  );

  drawSubjectIntegration(ctx, targetW, targetH, config, subjectImg, tpl.glowHex);
  drawTemplateAtmosphereAndFrame(ctx, targetW, targetH, config.templateId);

  // Vignette pass
  if (config.vignette > 0) {
    const vigAlpha = (config.vignette / 100) * 0.85;
    const vig = ctx.createRadialGradient(
      targetW / 2,
      targetH / 2,
      Math.min(targetW, targetH) * 0.25,
      targetW / 2,
      targetH / 2,
      Math.max(targetW, targetH) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${vigAlpha})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, targetW, targetH);
  }

  for (const layer of config.layers) {
    renderCoverTextLayer(ctx, targetW, targetH, layer);
  }

  drawMitramaBranding(ctx, targetW, targetH, config);

  if (showSafeCropGuides && config.gridCropPreview) {
    drawInstagramGridSafeOverlay(ctx, targetW, targetH, config.safeAreaOffsetY);
  }

  ctx.restore();
}

export async function exportCoverImageBlob(
  config: CoverDesignConfig,
  format: 'png' | 'jpeg' = 'png'
): Promise<{ blob: Blob; width: number; height: number }> {
  await Promise.all([
    loadCoverImageAsync(config.customBgDataUrl),
    loadCoverImageAsync(config.subjectFrameDataUrl),
    typeof document !== 'undefined' && document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve(),
  ]);

  const dims = COVER_DIMENSIONS[config.aspect];
  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize high-resolution cover canvas.');

  renderCoverDesignToCanvas(ctx, dims.width, dims.height, config, false);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode cover image.'))),
      format === 'jpeg' ? 'image/jpeg' : 'image/png',
      format === 'jpeg' ? 0.94 : undefined
    );
  });
  return { blob, width: dims.width, height: dims.height };
}

export async function extractVideoKeyframes(
  videoUrl: string,
  count = 5,
  durationHintSec = 4
): Promise<string[]> {
  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Unable to read video frames.'));
  });

  const rawDur = video.duration;
  const dur = Number.isFinite(rawDur) && rawDur > 0.2 ? rawDur : Math.max(0.5, durationHintSec);
  const w = video.videoWidth || 720;
  const h = video.videoHeight || 1280;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return [];

  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = Math.min(dur - 0.05, Math.max(0.05, (dur * (i + 0.5)) / count));
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      video.onseeked = done;
      video.currentTime = t;
      setTimeout(done, 1200);
    });
    ctx.drawImage(video, 0, 0, w, h);
    out.push(c.toDataURL('image/jpeg', 0.88));
  }
  return out;
}

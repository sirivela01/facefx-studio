import { SubtitleConfig, SubtitleCue } from '@/types/studio';
import { resolveHighlightHex } from '@/subtitles/subtitleTemplates';

interface WrappedTokenLine {
  tokens: Array<{ text: string; wordIndex: number }>;
  totalWidth: number;
}

function wrapTokensToWidth(
  ctx: CanvasRenderingContext2D,
  tokens: string[],
  maxWidth: number,
  spaceWidth: number
): WrappedTokenLine[] {
  const lines: WrappedTokenLine[] = [];
  let curTokens: Array<{ text: string; wordIndex: number }> = [];
  let curWidth = 0;

  tokens.forEach((tok, idx) => {
    const w = ctx.measureText(tok).width;
    const needed = curTokens.length === 0 ? w : curWidth + spaceWidth + w;
    if (curTokens.length > 0 && needed > maxWidth) {
      lines.push({ tokens: curTokens, totalWidth: curWidth });
      curTokens = [{ text: tok, wordIndex: idx }];
      curWidth = w;
    } else {
      curTokens.push({ text: tok, wordIndex: idx });
      curWidth = needed;
    }
  });
  if (curTokens.length > 0) {
    lines.push({ tokens: curTokens, totalWidth: curWidth });
  }
  return lines;
}

function resolveActiveWordIndex(cue: SubtitleCue, tokens: string[], currentTimeSec: number): number {
  if (tokens.length === 0) return -1;
  if (cue.words && cue.words.length > 0) {
    for (let i = 0; i < cue.words.length; i++) {
      if (currentTimeSec >= cue.words[i].start - 0.04 && currentTimeSec <= cue.words[i].end + 0.04) {
        return Math.min(tokens.length - 1, i);
      }
    }
    // Between words fallback: pick nearest preceding started word
    let lastStarted = 0;
    for (let i = 0; i < cue.words.length; i++) {
      if (currentTimeSec >= cue.words[i].start) lastStarted = i;
    }
    return Math.min(tokens.length - 1, lastStarted);
  }

  const dur = Math.max(0.15, cue.end - cue.start);
  const frac = Math.max(0, Math.min(0.999, (currentTimeSec - cue.start) / dur));
  return Math.floor(frac * tokens.length);
}

/**
 * Renders Telugu (Unicode complex-script) or multilingual subtitles onto Canvas 2D
 * with dynamic word-by-word karaoke highlighting, outlines, shadows, pill backgrounds,
 * and optional companion English translation line.
 */
export function renderSubtitlesOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cues: SubtitleCue[] | undefined,
  config: SubtitleConfig | undefined,
  currentTimeSec: number
) {
  if (!config || !config.enabled || !cues || cues.length === 0) return;

  const activeCue = cues.find((c) => currentTimeSec >= c.start && currentTimeSec <= c.end);
  if (!activeCue || !activeCue.text.trim()) return;

  const elapsed = Math.max(0, currentTimeSec - activeCue.start);
  const remaining = Math.max(0, activeCue.end - currentTimeSec);

  let alpha = 1;
  let animScale = 1;
  let animOffsetY = 0;

  switch (config.animationStyle) {
    case 'fade':
      alpha = Math.min(1, elapsed / 0.16) * Math.min(1, remaining / 0.14);
      break;
    case 'pop': {
      const t = Math.min(1, elapsed / 0.18);
      animScale = t < 0.7 ? 0.86 + (t / 0.7) * 0.2 : 1.06 - ((t - 0.7) / 0.3) * 0.06;
      break;
    }
    case 'slide': {
      const t = Math.min(1, elapsed / 0.18);
      animOffsetY = (1 - t) * (height * 0.025);
      alpha = t;
      break;
    }
    case 'karaoke':
      alpha = Math.min(1, elapsed / 0.1) * Math.min(1, remaining / 0.1);
      break;
    case 'none':
      break;
  }

  const refDim = Math.min(width, height);
  const fontSize = Math.max(16, Math.round((config.fontSize / 1080) * refDim * 1.18));
  const secFontSize = Math.max(12, Math.round(fontSize * 0.62));
  const maxBoxTextWidth = width * 0.86;
  const lineH = fontSize * config.lineSpacing;

  const yPct =
    config.position === 'top'
      ? Math.min(40, config.offsetYPercent)
      : config.position === 'center'
        ? 50
        : Math.max(55, config.offsetYPercent);
  const centerY = (yPct / 100) * height + animOffsetY;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(width / 2, centerY);
  ctx.scale(animScale, animScale);

  ctx.font = `${config.fontWeight} ${fontSize}px "${config.fontFamily}", "Noto Sans Telugu", Inter, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const tokens = activeCue.text.trim().split(/\s+/).filter(Boolean);
  const spaceWidth = ctx.measureText(' ').width;
  const wrappedLines = wrapTokensToWidth(ctx, tokens, maxBoxTextWidth, spaceWidth);
  const activeWordIdx = config.wordHighlightEnabled
    ? resolveActiveWordIndex(activeCue, tokens, currentTimeSec)
    : -1;
  const highlightHex = resolveHighlightHex(config.highlightColor, config.highlightCustomColor);

  const hasSecondary = Boolean(config.bilingualMode && activeCue.secondaryText?.trim());
  let secLines: string[] = [];
  if (hasSecondary && activeCue.secondaryText) {
    ctx.font = `700 ${secFontSize}px "Outfit", Inter, sans-serif`;
    const secWords = activeCue.secondaryText.trim().split(/\s+/).filter(Boolean);
    const secSpace = ctx.measureText(' ').width;
    const wrappedSec = wrapTokensToWidth(ctx, secWords, maxBoxTextWidth, secSpace);
    secLines = wrappedSec.map((l) => l.tokens.map((t) => t.text).join(' '));
    ctx.font = `${config.fontWeight} ${fontSize}px "${config.fontFamily}", "Noto Sans Telugu", Inter, sans-serif`;
  }

  const maxMainW = Math.max(...wrappedLines.map((l) => l.totalWidth), 40);
  const padX = Math.max(18, fontSize * 0.55);
  const padY = Math.max(10, fontSize * 0.34);
  const secGap = hasSecondary ? secFontSize * 0.45 : 0;
  const secBlockH = hasSecondary ? secLines.length * (secFontSize * 1.24) : 0;
  const totalBlockH = wrappedLines.length * lineH + secGap + secBlockH;

  let maxSecW = 0;
  if (hasSecondary) {
    ctx.save();
    ctx.font = `700 ${secFontSize}px "Outfit", Inter, sans-serif`;
    maxSecW = Math.max(...secLines.map((l) => ctx.measureText(l).width), 0);
    ctx.restore();
  }
  const boxW = Math.max(maxMainW, maxSecW) + padX * 2;
  const boxH = totalBlockH + padY * 2;

  if (config.bgColor && config.bgColor !== 'transparent') {
    ctx.fillStyle = config.bgColor;
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.max(10, fontSize * 0.32));
    ctx.fill();
  }

  const strokeW = Math.max(0, (config.outlineWidth / 42) * fontSize);
  let cursorY = -totalBlockH / 2 + lineH / 2;

  for (const line of wrappedLines) {
    let cursorX = -line.totalWidth / 2;
    for (let ti = 0; ti < line.tokens.length; ti++) {
      const tok = line.tokens[ti];
      const tokenW = ctx.measureText(tok.text).width;
      const isHighlighted = config.wordHighlightEnabled && tok.wordIndex === activeWordIdx;

      ctx.save();
      ctx.shadowColor = config.shadowColor || 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = config.shadowBlur;
      ctx.shadowOffsetY = Math.max(2, fontSize * 0.06);

      if (isHighlighted) {
        const popScale = config.animationStyle === 'karaoke' || config.animationStyle === 'pop' ? 1.07 : 1.0;
        ctx.translate(cursorX + tokenW / 2, cursorY);
        ctx.scale(popScale, popScale);
        if (strokeW > 0) {
          ctx.lineJoin = 'round';
          ctx.miterLimit = 2;
          ctx.lineWidth = strokeW;
          ctx.strokeStyle = config.outlineColor || '#000000';
          ctx.strokeText(tok.text, -tokenW / 2, 0);
        }
        ctx.fillStyle = highlightHex;
        ctx.fillText(tok.text, -tokenW / 2, 0);
      } else {
        if (strokeW > 0) {
          ctx.lineJoin = 'round';
          ctx.miterLimit = 2;
          ctx.lineWidth = strokeW;
          ctx.strokeStyle = config.outlineColor || '#000000';
          ctx.strokeText(tok.text, cursorX, cursorY);
        }
        ctx.fillStyle = config.textColor || '#ffffff';
        ctx.fillText(tok.text, cursorX, cursorY);
      }
      ctx.restore();

      cursorX += tokenW + spaceWidth;
    }
    cursorY += lineH;
  }

  if (hasSecondary && secLines.length > 0) {
    ctx.save();
    ctx.font = `700 ${secFontSize}px "Outfit", Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 8;
    const secLineH = secFontSize * 1.24;
    let sy = -totalBlockH / 2 + wrappedLines.length * lineH + secGap + secLineH / 2;
    for (const sLine of secLines) {
      if (strokeW > 0) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, strokeW * 0.65);
        ctx.strokeStyle = config.outlineColor || '#000000';
        ctx.strokeText(sLine, 0, sy);
      }
      ctx.fillStyle = '#fef08a';
      ctx.fillText(sLine, 0, sy);
      sy += secLineH;
    }
    ctx.restore();
  }

  ctx.restore();
}

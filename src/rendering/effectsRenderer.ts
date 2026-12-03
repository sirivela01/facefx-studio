import { TransitionType, VisualEffectsState } from '@/types/studio';

export function computeTransitionTransform(
  transition: TransitionType,
  progress: number, // 0 (start of clip) to 1 (transition finished)
  width: number,
  height: number
): {
  alpha: number;
  scale: number;
  translateX: number;
  translateY: number;
  rotateRad: number;
  blurPx: number;
  flashAlpha: number;
  glitchOffset: number;
} {
  const p = Math.max(0, Math.min(1, progress));
  const ease = 1 - Math.pow(1 - p, 3);

  switch (transition) {
    case 'fade':
    case 'dissolve':
      return { alpha: ease, scale: 1, translateX: 0, translateY: 0, rotateRad: 0, blurPx: 0, flashAlpha: 0, glitchOffset: 0 };
    case 'zoom':
      return { alpha: ease, scale: 1.35 - 0.35 * ease, translateX: 0, translateY: 0, rotateRad: 0, blurPx: 0, flashAlpha: 0, glitchOffset: 0 };
    case 'slide':
      return { alpha: 1, scale: 1, translateX: (1 - ease) * width * 0.65, translateY: 0, rotateRad: 0, blurPx: 0, flashAlpha: 0, glitchOffset: 0 };
    case 'blur':
      return { alpha: ease, scale: 1.06 - 0.06 * ease, translateX: 0, translateY: 0, rotateRad: 0, blurPx: (1 - ease) * 16, flashAlpha: 0, glitchOffset: 0 };
    case 'flash':
      return { alpha: 1, scale: 1, translateX: 0, translateY: 0, rotateRad: 0, blurPx: 0, flashAlpha: 1 - ease, glitchOffset: 0 };
    case 'spin':
      return { alpha: ease, scale: 0.4 + 0.6 * ease, translateX: 0, translateY: 0, rotateRad: (1 - ease) * Math.PI * 0.5, blurPx: 0, flashAlpha: 0, glitchOffset: 0 };
    case 'glitch':
      return { alpha: 1, scale: 1, translateX: Math.sin(p * 42) * (1 - p) * 24, translateY: 0, rotateRad: 0, blurPx: 0, flashAlpha: 0, glitchOffset: (1 - p) * 18 };
    case 'smooth':
      return { alpha: ease, scale: 0.94 + 0.06 * ease, translateX: 0, translateY: (1 - ease) * height * 0.06, rotateRad: 0, blurPx: (1 - ease) * 4, flashAlpha: 0, glitchOffset: 0 };
    default:
      return { alpha: 1, scale: 1, translateX: 0, translateY: 0, rotateRad: 0, blurPx: 0, flashAlpha: 0, glitchOffset: 0 };
  }
}

export function renderVisualEffectsOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fx: VisualEffectsState,
  timeSec: number
) {
  // Light Leaks
  if (fx.lightLeaks.enabled) {
    const a = (fx.lightLeaks.intensity / 100) * 0.55;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const x = width * (0.2 + 0.6 * (Math.sin(timeSec * 0.8) * 0.5 + 0.5));
    const grad = ctx.createRadialGradient(x, height * 0.15, 10, x, height * 0.15, width * 0.55);
    grad.addColorStop(0, `rgba(255, 140, 50, ${a})`);
    grad.addColorStop(0.5, `rgba(236, 72, 153, ${a * 0.55})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Lens Flare
  if (fx.lensFlare.enabled) {
    const a = (fx.lensFlare.intensity / 100) * 0.6;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const fxX = width * (0.75 + Math.cos(timeSec * 0.6) * 0.08);
    const fxY = height * (0.22 + Math.sin(timeSec * 0.5) * 0.05);
    const flare = ctx.createRadialGradient(fxX, fxY, 4, fxX, fxY, width * 0.25);
    flare.addColorStop(0, `rgba(255, 255, 240, ${a})`);
    flare.addColorStop(0.25, `rgba(96, 165, 250, ${a * 0.45})`);
    flare.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, width, height);
    // Anamorphic streak
    ctx.fillStyle = `rgba(125, 211, 252, ${a * 0.35})`;
    ctx.fillRect(fxX - width * 0.35, fxY - 2, width * 0.7, 4);
    ctx.restore();
  }

  // Glow
  if (fx.glow.enabled) {
    const a = (fx.glow.intensity / 100) * 0.24;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, width * 0.65);
    grad.addColorStop(0, `rgba(192, 132, 252, ${a})`);
    grad.addColorStop(1, 'rgba(59, 130, 246, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Particles
  if (fx.particles.enabled) {
    const count = Math.floor((fx.particles.intensity / 100) * 45) + 8;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < count; i++) {
      const seed = i * 1.6180339;
      const px = ((Math.sin(seed * 13.7 + timeSec * 0.35) * 0.5 + 0.5) * width);
      const py = (((seed * 0.37 - timeSec * 0.14) % 1 + 1) % 1) * height;
      const r = 1.5 + (i % 4);
      const alpha = 0.25 + 0.45 * (Math.sin(timeSec * 2.5 + seed) * 0.5 + 0.5);
      ctx.fillStyle = i % 3 === 0 ? `rgba(192, 132, 252, ${alpha})` : i % 3 === 1 ? `rgba(56, 189, 248, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // VHS Distortion
  if (fx.vhsDistortion.enabled) {
    const intensity = fx.vhsDistortion.intensity / 100;
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${0.18 * intensity})`;
    for (let y = 0; y < height; y += 4) {
      ctx.fillRect(0, y, width, 1.5);
    }
    const bandY = ((timeSec * 140) % (height + 60)) - 30;
    ctx.fillStyle = `rgba(34, 211, 238, ${0.22 * intensity})`;
    ctx.fillRect(0, bandY, width, 6);
    ctx.fillStyle = `rgba(244, 63, 94, ${0.18 * intensity})`;
    ctx.fillRect(0, bandY + 4, width, 4);
    ctx.restore();
  }

  // Film Grain
  if (fx.filmGrain.enabled) {
    const count = Math.floor((fx.filmGrain.intensity / 100) * 700);
    const alpha = Math.min(0.24, (fx.filmGrain.intensity / 100) * 0.22);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const gx = Math.abs((Math.sin(i * 19.31 + timeSec * 37) * 43758.5453) % 1) * width;
      const gy = Math.abs((Math.sin(i * 91.17 + timeSec * 13) * 43758.5453) % 1) * height;
      ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(gx, gy, 2, 2);
    }
    ctx.restore();
  }

  // Retro Flicker
  if (fx.retroFlicker.enabled) {
    const flicker = (Math.sin(timeSec * 47) * 0.5 + 0.5) * (fx.retroFlicker.intensity / 100) * 0.16;
    ctx.save();
    ctx.fillStyle = `rgba(255, 240, 210, ${flicker})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

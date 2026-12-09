import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import {
  MicrophoneConfig,
  MicrophoneFinishMode,
  MicrophoneRgbMode,
  MicrophoneStyleId,
} from '@/types/studio';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [24, 24, 31];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbaStr(r: number, g: number, b: number, a = 1): string {
  return `rgba(${clamp(Math.round(r), 0, 255)},${clamp(Math.round(g), 0, 255)},${clamp(Math.round(b), 0, 255)},${a})`;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

interface ColorRamp {
  shadow: string;
  dark: string;
  base: string;
  light: string;
  spec: string;
  rim: string;
}

function buildFinishRamp(hex: string, finish: MicrophoneFinishMode): ColorRamp {
  const rgb = hexToRgb(hex);
  const black: [number, number, number] = [5, 6, 10];
  const white: [number, number, number] = [255, 255, 255];

  const shadowT = finish === 'metallic' ? 0.68 : 0.72;
  const darkT = 0.36;
  const lightT = finish === 'matte' ? 0.16 : finish === 'metallic' ? 0.42 : 0.34;
  const specT = finish === 'matte' ? 0.30 : finish === 'glossy' ? 0.78 : 0.86;

  const sh = mixRgb(rgb, black, shadowT);
  const dk = mixRgb(rgb, black, darkT);
  const lt = mixRgb(rgb, white, lightT);
  const sp = mixRgb(rgb, white, specT);
  const rm = mixRgb(rgb, white, finish === 'matte' ? 0.25 : 0.52);

  return {
    shadow: rgbaStr(sh[0], sh[1], sh[2]),
    dark: rgbaStr(dk[0], dk[1], dk[2]),
    base: rgbaStr(rgb[0], rgb[1], rgb[2]),
    light: rgbaStr(lt[0], lt[1], lt[2]),
    spec: rgbaStr(sp[0], sp[1], sp[2]),
    rim: rgbaStr(rm[0], rm[1], rm[2], 0.72),
  };
}

function createCylGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  ramp: ColorRamp,
  finish: MicrophoneFinishMode
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, ramp.shadow);
  g.addColorStop(0.18, ramp.dark);
  g.addColorStop(0.36, ramp.light);
  g.addColorStop(finish === 'matte' ? 0.46 : 0.43, ramp.spec);
  g.addColorStop(0.62, ramp.base);
  g.addColorStop(0.86, ramp.dark);
  g.addColorStop(1, ramp.shadow);
  return g;
}

export function resolveRgbColor(
  mode: MicrophoneRgbMode,
  timeSec: number,
  speed = 1.0
): [number, number, number] | null {
  switch (mode) {
    case 'none':
      return null;
    case 'red':
      return [244, 42, 68];
    case 'blue':
      return [42, 168, 255];
    case 'purple':
      return [174, 82, 255];
    case 'green':
      return [46, 232, 128];
    case 'warm-white':
      return [255, 224, 152];
    case 'rgb-cycle': {
      const hue = ((timeSec * speed * 75) % 360) / 60;
      const c = 1;
      const x = 1 - Math.abs((hue % 2) - 1);
      let r = 0;
      let g = 0;
      let b = 0;
      if (hue < 1) [r, g, b] = [c, x, 0];
      else if (hue < 2) [r, g, b] = [x, c, 0];
      else if (hue < 3) [r, g, b] = [0, c, x];
      else if (hue < 4) [r, g, b] = [0, x, c];
      else if (hue < 5) [r, g, b] = [x, 0, c];
      else [r, g, b] = [c, 0, x];
      return [Math.round(60 + r * 195), Math.round(60 + g * 195), Math.round(60 + b * 195)];
    }
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawMeshPattern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  grilleRamp: ColorRamp,
  step = 6,
  rgbTint?: [number, number, number] | null,
  rgbAlpha = 0
) {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, radius);
  ctx.clip();

  ctx.fillStyle = createCylGradient(ctx, x, x + w, grilleRamp, 'metallic');
  ctx.fillRect(x, y, w, h);

  if (rgbTint && rgbAlpha > 0.02) {
    const coreGrad = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.52,
      w * 0.08,
      x + w * 0.5,
      y + h * 0.52,
      Math.max(w, h) * 0.65
    );
    coreGrad.addColorStop(0, rgbaStr(rgbTint[0], rgbTint[1], rgbTint[2], clamp(rgbAlpha, 0, 0.95)));
    coreGrad.addColorStop(1, rgbaStr(rgbTint[0], rgbTint[1], rgbTint[2], 0));
    ctx.fillStyle = coreGrad;
    ctx.fillRect(x, y, w, h);
  }

  // Acoustic mesh perforations
  ctx.fillStyle = 'rgba(4, 5, 10, 0.56)';
  for (let py = y + 3; py < y + h - 2; py += step) {
    const offset = ((Math.floor((py - y) / step) % 2) * step) / 2;
    for (let px = x + 3 + offset; px < x + w - 2; px += step) {
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.1, step * 0.24), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Specular rim sweep over wireframe mesh
  const sheen = ctx.createLinearGradient(x, y, x + w, y);
  sheen.addColorStop(0, 'rgba(0,0,0,0.35)');
  sheen.addColorStop(0.32, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function drawGlowBloom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rgb: [number, number, number],
  alpha: number
) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius);
  g.addColorStop(0, rgbaStr(rgb[0], rgb[1], rgb[2], clamp(alpha, 0, 0.85)));
  g.addColorStop(0.45, rgbaStr(rgb[0], rgb[1], rgb[2], clamp(alpha * 0.42, 0, 0.5)));
  g.addColorStop(1, rgbaStr(rgb[0], rgb[1], rgb[2], 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawYokeAndArmSegment(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  pivotY: number,
  armWidth: number,
  reachX: number,
  reachY: number,
  ramp: ColorRamp
) {
  ctx.save();
  const dir = side === 'left' ? -1 : 1;
  ctx.strokeStyle = ramp.dark;
  ctx.lineWidth = armWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, pivotY + 26);
  ctx.lineTo(dir * 38, pivotY + 62);
  ctx.lineTo(dir * reachX, reachY);
  ctx.stroke();

  // Metallic edge highlight along arm
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = Math.max(1.5, armWidth * 0.24);
  ctx.beginPath();
  ctx.moveTo(0, pivotY + 24);
  ctx.lineTo(dir * 38, pivotY + 60);
  ctx.lineTo(dir * reachX, reachY - 2);
  ctx.stroke();

  // Joint screw knob
  ctx.fillStyle = '#3f3f46';
  ctx.beginPath();
  ctx.arc(dir * 38, pivotY + 62, armWidth * 0.82, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawMicrophoneModel(
  ctx: CanvasRenderingContext2D,
  style: MicrophoneStyleId,
  bodyRamp: ColorRamp,
  grilleRamp: ColorRamp,
  finish: MicrophoneFinishMode,
  rgb: [number, number, number] | null,
  rgbStrength: number,
  glowRadiusMult: number,
  side: 'left' | 'right',
  audioMuted: boolean,
  audioLevel: number,
  includeStandReach = true
) {
  const levelBoost = 1 + audioLevel * 0.28;
  const effectiveRgb = rgb && rgbStrength > 0.01 ? rgb : null;

  if (style === 'podcast-pro') {
    // Shure SM7B broadcast pro silhouette
    if (includeStandReach) {
      drawYokeAndArmSegment(ctx, side, 62, 11, 180, 260, bodyRamp);
    }

    // U-shaped yoke fork around chassis
    ctx.strokeStyle = '#27272f';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-40, 0);
    ctx.lineTo(-40, 54);
    ctx.quadraticCurveTo(-40, 82, 0, 82);
    ctx.quadraticCurveTo(40, 82, 40, 54);
    ctx.lineTo(40, 0);
    ctx.stroke();

    // Brass / knurled yoke thumbnuts
    for (const sx of [-42, 42]) {
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.roundRect(sx - 5, -9, 10, 18, 3);
      ctx.fill();
    }

    // Main cylindrical chassis
    ctx.fillStyle = createCylGradient(ctx, -31, 31, bodyRamp, finish);
    drawRoundedRectPath(ctx, -31, -24, 62, 82, 10);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Textured acoustic windscreen top
    drawMeshPattern(ctx, -33, -92, 66, 76, 31, grilleRamp, 5, effectiveRgb, rgbStrength * 0.25);

    // Glowing RGB accent ring around collar
    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -18, 72 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.5);
      ctx.fillStyle = rgbaStr(effectiveRgb[0], effectiveRgb[1], effectiveRgb[2], 0.92);
      ctx.fillRect(-31, -21, 62, 4);
    }

    // Side metallic emblem stripe
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(-20, 6, 40, 6);

    // Lower XLR tail + coiled cord loop
    ctx.fillStyle = '#111116';
    drawRoundedRectPath(ctx, -12, 58, 24, 16, 4);
    ctx.fill();
  } else if (style === 'studio-condenser') {
    if (includeStandReach) {
      drawYokeAndArmSegment(ctx, side, 72, 10, 160, 260, bodyRamp);
    }

    // Dual concentric spider shockmount ring
    ctx.strokeStyle = bodyRamp.light;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 24, 52, 22, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Elastic shock cords
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
    ctx.lineWidth = 1.6;
    for (const dx of [-34, -18, 18, 34]) {
      ctx.beginPath();
      ctx.moveTo(dx, 10);
      ctx.lineTo(dx * 0.72, 34);
      ctx.stroke();
    }

    // Condenser body
    ctx.fillStyle = createCylGradient(ctx, -28, 28, bodyRamp, finish);
    drawRoundedRectPath(ctx, -28, -20, 56, 86, 12);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Large dual-tier grille cage
    drawMeshPattern(ctx, -29, -88, 58, 72, 28, grilleRamp, 5, effectiveRgb, rgbStrength * 0.45);
    ctx.strokeStyle = grilleRamp.spec;
    ctx.lineWidth = 2.5;
    drawRoundedRectPath(ctx, -29, -88, 58, 72, 28);
    ctx.stroke();

    // RGB capsule aura
    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -48, 86 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.62);
    }

    // Subtle pop-filter disc offset in front corner
    const pDir = side === 'left' ? 1 : -1;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 12, 18, 0.48)';
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pDir * 36, -54, 24, 30, pDir * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (style === 'broadcast-dynamic') {
    // Classic reporter / keynote presenter mic
    ctx.fillStyle = createCylGradient(ctx, -18, 18, bodyRamp, finish);
    ctx.beginPath();
    ctx.moveTo(-21, -24);
    ctx.lineTo(21, -24);
    ctx.lineTo(14, 92);
    ctx.lineTo(-14, 92);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Ball wire mesh capsule
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -56, 35, 0, Math.PI * 2);
    ctx.clip();
    drawMeshPattern(ctx, -36, -92, 72, 72, 35, grilleRamp, 5, effectiveRgb, rgbStrength * 0.3);
    ctx.restore();

    // Chrome equator ring on ball capsule
    ctx.fillStyle = grilleRamp.spec;
    ctx.fillRect(-35, -58, 70, 5);

    // Flag collar badge / RGB ring
    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -24, 65 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.55);
      ctx.fillStyle = rgbaStr(effectiveRgb[0], effectiveRgb[1], effectiveRgb[2], 0.95);
    } else {
      ctx.fillStyle = grilleRamp.light;
    }
    drawRoundedRectPath(ctx, -22, -26, 44, 8, 3);
    ctx.fill();
  } else if (style === 'wireless-lavalier') {
    // Sleek compact DJI/Rode-style wireless clip transmitter
    // Back metal clip
    ctx.fillStyle = '#3f3f46';
    drawRoundedRectPath(ctx, -14, -42, 28, 14, 3);
    ctx.fill();

    // Main matte/glossy square pack
    ctx.fillStyle = createCylGradient(ctx, -28, 28, bodyRamp, finish);
    drawRoundedRectPath(ctx, -28, -28, 56, 62, 10);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Top furry/foam mini windscreen cap
    drawMeshPattern(ctx, -15, -48, 30, 22, 11, grilleRamp, 4, effectiveRgb, rgbStrength * 0.25);

    // Accent branding plate & LED indicator
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    drawRoundedRectPath(ctx, -18, -12, 36, 26, 6);
    ctx.fill();

    const ledRgb: [number, number, number] = audioMuted
      ? [239, 68, 68]
      : effectiveRgb ?? [34, 197, 94];
    if (effectiveRgb || audioMuted) {
      drawGlowBloom(ctx, 0, 22, 36 * glowRadiusMult * levelBoost, ledRgb, Math.max(0.45, rgbStrength * 0.65));
    }
    ctx.fillStyle = rgbaStr(ledRgb[0], ledRgb[1], ledRgb[2], 0.95);
    ctx.beginPath();
    ctx.arc(0, 22, 4.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'gaming-rgb') {
    if (includeStandReach) {
      drawYokeAndArmSegment(ctx, side, 76, 10, 175, 260, bodyRamp);
    }

    // Circular shockmount ring
    ctx.strokeStyle = bodyRamp.light;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 22, 48, 18, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Lower solid body sleeve
    ctx.fillStyle = createCylGradient(ctx, -29, 29, bodyRamp, finish);
    drawRoundedRectPath(ctx, -29, 28, 58, 36, 12);
    ctx.fill();

    // Upper cylindrical perforated RGB acoustic core
    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -26, 98 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.78);
    }
    drawMeshPattern(
      ctx,
      -30,
      -84,
      60,
      116,
      28,
      grilleRamp,
      6,
      effectiveRgb,
      effectiveRgb ? Math.max(0.45, rgbStrength * 0.85) : 0
    );

    // Top tap-to-mute touch cap ring
    ctx.fillStyle = bodyRamp.dark;
    ctx.beginPath();
    ctx.ellipse(0, -82, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    const muteLed: [number, number, number] | null = audioMuted ? [239, 68, 68] : effectiveRgb;
    if (muteLed) {
      ctx.strokeStyle = rgbaStr(muteLed[0], muteLed[1], muteLed[2], 0.95);
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // Center metallic divider collar
    ctx.fillStyle = bodyRamp.spec;
    ctx.fillRect(-30, 26, 60, 5);
  } else if (style === 'premium-silver') {
    if (includeStandReach) {
      drawYokeAndArmSegment(ctx, side, 72, 10, 165, 255, bodyRamp);
    }

    // Yeti-style U-yoke
    ctx.strokeStyle = bodyRamp.dark;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-42, 4);
    ctx.lineTo(-42, 66);
    ctx.quadraticCurveTo(-42, 86, 0, 86);
    ctx.quadraticCurveTo(42, 86, 42, 66);
    ctx.lineTo(42, 4);
    ctx.stroke();

    // Pill-shaped brushed metal body
    ctx.fillStyle = createCylGradient(ctx, -34, 34, bodyRamp, finish);
    drawRoundedRectPath(ctx, -34, -18, 68, 86, 18);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Chrome dome capsule mesh
    drawMeshPattern(ctx, -33, -86, 66, 72, 32, grilleRamp, 5, effectiveRgb, rgbStrength * 0.35);

    // Wide chrome band + mute button + gain dial
    ctx.fillStyle = grilleRamp.spec;
    ctx.fillRect(-34, -20, 68, 8);

    const statusLed: [number, number, number] = audioMuted
      ? [239, 68, 68]
      : effectiveRgb ?? [56, 189, 248];
    if (effectiveRgb || audioMuted) {
      drawGlowBloom(ctx, 0, 10, 55 * glowRadiusMult * levelBoost, statusLed, Math.max(0.4, rgbStrength * 0.5));
    }
    ctx.fillStyle = rgbaStr(statusLed[0], statusLed[1], statusLed[2], 0.95);
    ctx.beginPath();
    ctx.arc(0, 10, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Knurled gain dial below mute button
    ctx.fillStyle = bodyRamp.dark;
    ctx.beginPath();
    ctx.arc(0, 38, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.spec;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (style === 'classic-black') {
    // Sleek satin tapered XLR studio condenser
    ctx.fillStyle = createCylGradient(ctx, -26, 26, bodyRamp, finish);
    ctx.beginPath();
    ctx.moveTo(-27, -18);
    ctx.lineTo(27, -18);
    ctx.lineTo(21, 74);
    ctx.lineTo(-21, 74);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Beveled acoustic cage
    drawMeshPattern(ctx, -28, -88, 56, 72, 24, grilleRamp, 5, effectiveRgb, rgbStrength * 0.38);

    // Classic gold / RGB accent collar
    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -18, 66 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.5);
      ctx.fillStyle = rgbaStr(effectiveRgb[0], effectiveRgb[1], effectiveRgb[2], 0.95);
    } else {
      ctx.fillStyle = '#eab308';
    }
    ctx.fillRect(-27, -20, 54, 5);

    // Swivel XLR base
    ctx.fillStyle = '#18181b';
    drawRoundedRectPath(ctx, -14, 74, 28, 22, 5);
    ctx.fill();
  } else {
    // 'boom-arm': Articulated studio scissor boom entering cleanly from canvas edge
    const dir = side === 'left' ? -1 : 1;
    // Long lower/upper dual scissor boom bars extending out to edge
    ctx.save();
    ctx.strokeStyle = '#1f2029';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 68);
    ctx.lineTo(dir * 95, 138);
    ctx.lineTo(dir * 320, 290);
    ctx.stroke();

    ctx.strokeStyle = '#323444';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 54);
    ctx.lineTo(dir * 102, 122);
    ctx.lineTo(dir * 326, 272);
    ctx.stroke();

    // Exposed tension spring detail at elbow
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(dir * 72, 118);
    ctx.lineTo(dir * 116, 148);
    ctx.stroke();

    // Elbow swivel knuckle
    ctx.fillStyle = '#52525b';
    ctx.beginPath();
    ctx.arc(dir * 98, 130, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Shockmount + broadcast capsule mounted on boom end
    ctx.strokeStyle = bodyRamp.light;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 20, 48, 18, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = createCylGradient(ctx, -28, 28, bodyRamp, finish);
    drawRoundedRectPath(ctx, -28, -22, 56, 80, 12);
    ctx.fill();

    drawMeshPattern(ctx, -30, -88, 60, 72, 28, grilleRamp, 5, effectiveRgb, rgbStrength * 0.45);
    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -45, 86 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.62);
    }
  }
}

export interface MicrophoneDrawBounds {
  cx: number;
  cy: number;
  radiusPx: number;
}

export function resolveMicrophoneScreenPosition(
  config: MicrophoneConfig,
  width: number,
  height: number,
  face: SmoothedExpressionState | null | undefined,
  mirrored: boolean
): MicrophoneDrawBounds {
  let nx = config.x;
  let ny = config.y;

  // Optional gentle face-follow: anchors politely beside/below mouth without blocking eyes or mask
  if (config.followFace && face) {
    const faceX = mirrored ? 1 - (face.mouthCenter?.x ?? face.centerX) : (face.mouthCenter?.x ?? face.centerX);
    const chinY = face.chin?.y ?? (face.centerY + face.faceScale * 0.9);
    const sideShift = config.side === 'left' ? -Math.max(0.14, face.faceScale * 1.15) : Math.max(0.14, face.faceScale * 1.15);
    nx = clamp(faceX + sideShift, 0.1, 0.9);
    ny = clamp(chinY + 0.14, 0.48, 0.93);
  }

  const baseScale = Math.min(width, height) / 720;
  return {
    cx: nx * width,
    cy: ny * height,
    radiusPx: 95 * config.scale * baseScale,
  };
}

export function drawMicrophoneOnCanvas(
  ctx: CanvasRenderingContext2D,
  config: MicrophoneConfig,
  width: number,
  height: number,
  timeSec: number,
  face: SmoothedExpressionState | null | undefined,
  mirrored: boolean,
  audioLevel = 0,
  showSelectionRing = false
): MicrophoneDrawBounds | null {
  if (!config.enabled) return null;

  const bounds = resolveMicrophoneScreenPosition(config, width, height, face, mirrored);
  const bodyRamp = buildFinishRamp(config.bodyColor, config.finishMode);
  const grilleRamp = buildFinishRamp(config.grilleColor, 'metallic');
  const rgb = resolveRgbColor(config.rgbMode, timeSec, config.rgbSpeed);
  const rgbStrength = clamp((config.rgbIntensity / 100) * (config.lightBrightness / 100), 0, 1.8);
  const glowMult = clamp(0.4 + (config.glowStrength / 100) * 1.1, 0.3, 1.8);

  const scaleFactor = (Math.min(width, height) / 720) * config.scale * (config.styleId === 'wireless-lavalier' ? 0.78 : 1.0);

  ctx.save();
  ctx.translate(bounds.cx, bounds.cy);
  ctx.rotate((config.rotation * Math.PI) / 180);
  ctx.scale(scaleFactor, scaleFactor);

  // Studio drop shadow for 3D depth separation from presenter/background
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetX = config.side === 'left' ? -6 : 6;
  ctx.shadowOffsetY = 10;

  drawMicrophoneModel(
    ctx,
    config.styleId,
    bodyRamp,
    grilleRamp,
    config.finishMode,
    rgb,
    rgbStrength,
    glowMult,
    config.side,
    config.audioMuted,
    audioLevel,
    true
  );

  ctx.restore();

  // Optional subtle interactive UI drag ring (never visible unless user is actively dragging/hovering)
  if (showSelectionRing) {
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(bounds.cx, bounds.cy, bounds.radiusPx * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  return bounds;
}

export function renderMicrophoneThumbnail(
  canvas: HTMLCanvasElement,
  styleId: MicrophoneStyleId,
  bodyColor: string,
  grilleColor: string,
  finishMode: MicrophoneFinishMode,
  rgbMode: MicrophoneRgbMode,
  timeSec = 1.5
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const bodyRamp = buildFinishRamp(bodyColor, finishMode);
  const grilleRamp = buildFinishRamp(grilleColor, 'metallic');
  const rgb = resolveRgbColor(rgbMode, timeSec, 1.0);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.54);
  const s = Math.min(w, h) / 210;
  ctx.scale(s, s);
  drawMicrophoneModel(
    ctx,
    styleId,
    bodyRamp,
    grilleRamp,
    finishMode,
    rgb,
    0.85,
    1.0,
    'left',
    false,
    0.2,
    false
  );
  ctx.restore();
}

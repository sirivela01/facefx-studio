import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import {
  MicrophoneConfig,
  MicrophoneFinishMode,
  MicrophoneJointStyle,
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
  step = 5,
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

  ctx.fillStyle = 'rgba(4, 5, 10, 0.56)';
  for (let py = y + 3; py < y + h - 2; py += step) {
    const offset = ((Math.floor((py - y) / step) % 2) * step) / 2;
    for (let px = x + 3 + offset; px < x + w - 2; px += step) {
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.05, step * 0.24), 0, Math.PI * 2);
      ctx.fill();
    }
  }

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

/**
 * STAGE 1 OF HIERARCHY: Independent Stationary Rod / Articulated Boom Arm
 * Rendered anchored at (rodAnchorX, rodAnchorY) extending outward along rodAngle (deg) by rodLenPx.
 * Never rotates when microphone body angle changes.
 */
function drawIndependentRod(
  ctx: CanvasRenderingContext2D,
  style: MicrophoneStyleId,
  rodAnchorX: number,
  rodAnchorY: number,
  rodAngleDeg: number,
  rodLenPx: number,
  rodThickPx: number,
  rodColor: string
) {
  const ramp = buildFinishRamp(rodColor, 'metallic');
  const isScissorBoom = style === 'boom-arm' || style === 'podcast-pro' || style === 'gaming-rgb';

  ctx.save();
  ctx.translate(rodAnchorX, rodAnchorY);
  ctx.rotate((rodAngleDeg * Math.PI) / 180);

  // Subtle cast shadow under rod
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;

  if (isScissorBoom) {
    // Articulated upper & lower scissor arm rails extending from 0 to -rodLenPx
    const gap = Math.max(4.5, rodThickPx * 0.58);
    const elbowY = -rodLenPx * 0.46;

    // Coiled steel tension spring near elbow
    ctx.strokeStyle = ramp.spec;
    ctx.lineWidth = Math.max(1.2, rodThickPx * 0.16);
    ctx.beginPath();
    ctx.moveTo(-gap * 0.85, elbowY + 28);
    ctx.lineTo(gap * 0.85, elbowY - 12);
    ctx.stroke();

    // Twin outer rail bars
    for (const offset of [-gap, gap]) {
      ctx.fillStyle = createCylGradient(
        ctx,
        offset - rodThickPx * 0.36,
        offset + rodThickPx * 0.36,
        ramp,
        'metallic'
      );
      drawRoundedRectPath(
        ctx,
        offset - rodThickPx * 0.36,
        -rodLenPx,
        rodThickPx * 0.72,
        rodLenPx,
        rodThickPx * 0.3
      );
      ctx.fill();
      ctx.strokeStyle = ramp.rim;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Center cable channel
    ctx.strokeStyle = '#09090d';
    ctx.lineWidth = Math.max(2, rodThickPx * 0.28);
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -rodLenPx + 6);
    ctx.stroke();

    // Mid-arm articulated elbow collar
    ctx.fillStyle = ramp.dark;
    drawRoundedRectPath(ctx, -gap - rodThickPx * 0.5, elbowY - 7, (gap + rodThickPx * 0.5) * 2, 14, 5);
    ctx.fill();
    ctx.strokeStyle = ramp.spec;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  } else {
    // Sleek single tubular studio mount rod with machined collar
    const hw = rodThickPx * 0.55;
    ctx.fillStyle = createCylGradient(ctx, -hw, hw, ramp, 'metallic');
    drawRoundedRectPath(ctx, -hw, -rodLenPx, hw * 2, rodLenPx, hw);
    ctx.fill();
    ctx.strokeStyle = ramp.rim;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Mid-rod locking tension ferrule
    const collarY = -rodLenPx * 0.48;
    ctx.fillStyle = ramp.dark;
    drawRoundedRectPath(ctx, -hw * 1.45, collarY - 8, hw * 2.9, 16, 4);
    ctx.fill();
    ctx.strokeStyle = ramp.spec;
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }

  // Rod-to-Joint threaded mounting neck overlapping cleanly into (0, 0)
  const neckW = Math.max(8, rodThickPx * 1.15);
  ctx.fillStyle = createCylGradient(ctx, -neckW * 0.5, neckW * 0.5, ramp, 'metallic');
  drawRoundedRectPath(ctx, -neckW * 0.5, -Math.min(18, rodLenPx * 0.25), neckW, Math.min(20, rodLenPx * 0.28), 3);
  ctx.fill();

  ctx.restore();
}

/**
 * STAGE 2 OF HIERARCHY: Articulated Hinge Joint centered strictly at (jx, jy).
 * Visually unites stationary rod and rotatable microphone collar across all 360 degrees.
 */
function drawArticulatedJoint(
  ctx: CanvasRenderingContext2D,
  jx: number,
  jy: number,
  jointSizePx: number,
  jointColor: string,
  jointStyle: MicrophoneJointStyle
) {
  const ramp = buildFinishRamp(jointColor, 'metallic');
  const r = 11 * jointSizePx;

  ctx.save();
  ctx.translate(jx, jy);
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 10;

  if (jointStyle === 'studio-yoke') {
    // Wide yoke fork housing & dual hex bearings
    ctx.fillStyle = createCylGradient(ctx, -r * 1.3, r * 1.3, ramp, 'metallic');
    drawRoundedRectPath(ctx, -r * 1.3, -r * 0.72, r * 2.6, r * 1.44, r * 0.55);
    ctx.fill();
    ctx.strokeStyle = ramp.spec;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#0b0c12';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ramp.spec;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (jointStyle === 'ball-swivel') {
    // Sleek spherical ball-socket joint
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.05);
    g.addColorStop(0, ramp.spec);
    g.addColorStop(0.45, ramp.base);
    g.addColorStop(1, ramp.shadow);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ramp.rim;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  } else {
    // 'knurled-clamp': studio clutch hinge + brushed center thumbnut
    ctx.fillStyle = createCylGradient(ctx, -r, r, ramp, 'metallic');
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ramp.spec;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Knurled inner tension cap
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * STAGE 3 OF HIERARCHY: Rotatable Microphone Head & Body
 * Local pivot (0, 0) IS the exact hinge joint connection point!
 * The microphone mount bracket starts cleanly at y = 0 and the body/capsule extends UPWARD to y = -168.
 * Scaling (50%..300%) and rotating (-180°..+180°) happen strictly around (0, 0) so the joint stays locked.
 */
function drawMicrophoneBodyAtPivot(
  ctx: CanvasRenderingContext2D,
  style: MicrophoneStyleId,
  bodyRamp: ColorRamp,
  grilleRamp: ColorRamp,
  finish: MicrophoneFinishMode,
  rgb: [number, number, number] | null,
  rgbStrength: number,
  glowRadiusMult: number,
  audioMuted: boolean,
  audioLevel: number
) {
  const levelBoost = 1 + audioLevel * 0.28;
  const effectiveRgb = rgb && rgbStrength > 0.01 ? rgb : null;

  // Common precision hinge-mount stem connecting mic chassis directly to (0, 0)
  ctx.fillStyle = createCylGradient(ctx, -11, 11, bodyRamp, 'metallic');
  drawRoundedRectPath(ctx, -11, -24, 22, 29, 7);
  ctx.fill();
  ctx.strokeStyle = bodyRamp.rim;
  ctx.lineWidth = 1.0;
  ctx.stroke();

  if (style === 'podcast-pro') {
    // U-shaped yoke wrapping seamlessly around chassis from hinge (0, 0)
    ctx.strokeStyle = '#27272f';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-39, -92);
    ctx.lineTo(-39, -32);
    ctx.quadraticCurveTo(-39, -8, 0, -8);
    ctx.quadraticCurveTo(39, -8, 39, -32);
    ctx.lineTo(39, -92);
    ctx.stroke();

    for (const sx of [-40, 40]) {
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.roundRect(sx - 4.5, -100, 9, 16, 3);
      ctx.fill();
    }

    // Chassis (-96..-24)
    ctx.fillStyle = createCylGradient(ctx, -30, 30, bodyRamp, finish);
    drawRoundedRectPath(ctx, -30, -108, 60, 82, 10);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Rounded acoustic foam windscreen (-172..-96)
    drawMeshPattern(ctx, -32, -172, 64, 74, 30, grilleRamp, 5, effectiveRgb, rgbStrength * 0.28);

    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -104, 72 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.52);
      ctx.fillStyle = rgbaStr(effectiveRgb[0], effectiveRgb[1], effectiveRgb[2], 0.92);
      ctx.fillRect(-30, -106, 60, 4);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(-19, -76, 38, 6);
  } else if (style === 'studio-condenser') {
    // Spider shockmount ring
    ctx.strokeStyle = bodyRamp.light;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, -56, 50, 20, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
    ctx.lineWidth = 1.5;
    for (const dx of [-32, -16, 16, 32]) {
      ctx.beginPath();
      ctx.moveTo(dx, -70);
      ctx.lineTo(dx * 0.72, -46);
      ctx.stroke();
    }

    // Condenser chassis (-96..-20)
    ctx.fillStyle = createCylGradient(ctx, -27, 27, bodyRamp, finish);
    drawRoundedRectPath(ctx, -27, -96, 54, 76, 11);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Large grille cage (-168..-92)
    drawMeshPattern(ctx, -28, -168, 56, 76, 27, grilleRamp, 5, effectiveRgb, rgbStrength * 0.45);
    ctx.strokeStyle = grilleRamp.spec;
    ctx.lineWidth = 2.2;
    drawRoundedRectPath(ctx, -28, -168, 56, 76, 27);
    ctx.stroke();

    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -126, 86 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.62);
    }
  } else if (style === 'broadcast-dynamic') {
    // Tapered reporter shaft (-104..-16)
    ctx.fillStyle = createCylGradient(ctx, -19, 19, bodyRamp, finish);
    ctx.beginPath();
    ctx.moveTo(-21, -104);
    ctx.lineTo(21, -104);
    ctx.lineTo(13, -16);
    ctx.lineTo(-13, -16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Ball wire mesh capsule (-170..-102)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -135, 34, 0, Math.PI * 2);
    ctx.clip();
    drawMeshPattern(ctx, -35, -170, 70, 70, 34, grilleRamp, 5, effectiveRgb, rgbStrength * 0.32);
    ctx.restore();

    ctx.fillStyle = grilleRamp.spec;
    ctx.fillRect(-34, -137, 68, 4.5);

    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -104, 64 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.55);
      ctx.fillStyle = rgbaStr(effectiveRgb[0], effectiveRgb[1], effectiveRgb[2], 0.95);
    } else {
      ctx.fillStyle = grilleRamp.light;
    }
    drawRoundedRectPath(ctx, -22, -106, 44, 8, 3);
    ctx.fill();
  } else if (style === 'wireless-lavalier') {
    // Sleek compact wireless transmitter hinged at (0, 0)
    ctx.fillStyle = createCylGradient(ctx, -28, 28, bodyRamp, finish);
    drawRoundedRectPath(ctx, -28, -94, 56, 76, 10);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    drawMeshPattern(ctx, -16, -118, 32, 26, 11, grilleRamp, 4, effectiveRgb, rgbStrength * 0.25);

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    drawRoundedRectPath(ctx, -18, -74, 36, 32, 6);
    ctx.fill();

    const ledRgb: [number, number, number] = audioMuted
      ? [239, 68, 68]
      : effectiveRgb ?? [34, 197, 94];
    if (effectiveRgb || audioMuted) {
      drawGlowBloom(ctx, 0, -34, 38 * glowRadiusMult * levelBoost, ledRgb, Math.max(0.45, rgbStrength * 0.65));
    }
    ctx.fillStyle = rgbaStr(ledRgb[0], ledRgb[1], ledRgb[2], 0.95);
    ctx.beginPath();
    ctx.arc(0, -34, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'gaming-rgb') {
    ctx.strokeStyle = bodyRamp.light;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, -52, 46, 16, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = createCylGradient(ctx, -28, 28, bodyRamp, finish);
    drawRoundedRectPath(ctx, -28, -56, 56, 38, 11);
    ctx.fill();

    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -110, 96 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.78);
    }
    drawMeshPattern(
      ctx,
      -29,
      -166,
      58,
      114,
      27,
      grilleRamp,
      6,
      effectiveRgb,
      effectiveRgb ? Math.max(0.45, rgbStrength * 0.85) : 0
    );

    ctx.fillStyle = bodyRamp.dark;
    ctx.beginPath();
    ctx.ellipse(0, -164, 25, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const muteLed: [number, number, number] | null = audioMuted ? [239, 68, 68] : effectiveRgb;
    if (muteLed) {
      ctx.strokeStyle = rgbaStr(muteLed[0], muteLed[1], muteLed[2], 0.95);
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    ctx.fillStyle = bodyRamp.spec;
    ctx.fillRect(-29, -56, 58, 5);
  } else if (style === 'premium-silver') {
    ctx.strokeStyle = bodyRamp.dark;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(-40, -80);
    ctx.lineTo(-40, -24);
    ctx.quadraticCurveTo(-40, -8, 0, -8);
    ctx.quadraticCurveTo(40, -8, 40, -24);
    ctx.lineTo(40, -80);
    ctx.stroke();

    ctx.fillStyle = createCylGradient(ctx, -33, 33, bodyRamp, finish);
    drawRoundedRectPath(ctx, -33, -102, 66, 84, 16);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    drawMeshPattern(ctx, -32, -168, 64, 70, 31, grilleRamp, 5, effectiveRgb, rgbStrength * 0.35);

    ctx.fillStyle = grilleRamp.spec;
    ctx.fillRect(-33, -102, 66, 7);

    const statusLed: [number, number, number] = audioMuted
      ? [239, 68, 68]
      : effectiveRgb ?? [56, 189, 248];
    if (effectiveRgb || audioMuted) {
      drawGlowBloom(ctx, 0, -72, 54 * glowRadiusMult * levelBoost, statusLed, Math.max(0.4, rgbStrength * 0.5));
    }
    ctx.fillStyle = rgbaStr(statusLed[0], statusLed[1], statusLed[2], 0.95);
    ctx.beginPath();
    ctx.arc(0, -72, 5.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = bodyRamp.dark;
    ctx.beginPath();
    ctx.arc(0, -44, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.spec;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (style === 'classic-black') {
    ctx.fillStyle = createCylGradient(ctx, -26, 26, bodyRamp, finish);
    ctx.beginPath();
    ctx.moveTo(-27, -100);
    ctx.lineTo(27, -100);
    ctx.lineTo(20, -16);
    ctx.lineTo(-20, -16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    drawMeshPattern(ctx, -28, -168, 56, 70, 24, grilleRamp, 5, effectiveRgb, rgbStrength * 0.38);

    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -100, 64 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.5);
      ctx.fillStyle = rgbaStr(effectiveRgb[0], effectiveRgb[1], effectiveRgb[2], 0.95);
    } else {
      ctx.fillStyle = '#eab308';
    }
    ctx.fillRect(-27, -102, 54, 5);
  } else {
    // 'boom-arm' broadcast studio head mounted on hinge
    ctx.strokeStyle = bodyRamp.light;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, -56, 48, 18, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = createCylGradient(ctx, -28, 28, bodyRamp, finish);
    drawRoundedRectPath(ctx, -28, -98, 56, 78, 12);
    ctx.fill();
    ctx.strokeStyle = bodyRamp.rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    drawMeshPattern(ctx, -29, -168, 58, 74, 28, grilleRamp, 5, effectiveRgb, rgbStrength * 0.45);
    if (effectiveRgb) {
      drawGlowBloom(ctx, 0, -124, 86 * glowRadiusMult * levelBoost, effectiveRgb, rgbStrength * 0.62);
    }
  }
}

export interface ArticulatedMicTransform {
  jx: number;
  jy: number;
  rodAnchorX: number;
  rodAnchorY: number;
  rodEndX: number;
  rodEndY: number;
  rodLenPx: number;
  rodAngleDeg: number;
  micAngleDeg: number;
  micScaleFactor: number;
  headCx: number;
  headCy: number;
  resizeHandleX: number;
  resizeHandleY: number;
  jointRadiusPx: number;
}

export function resolveMicrophoneTransform(
  config: MicrophoneConfig,
  width: number,
  height: number,
  face: SmoothedExpressionState | null | undefined,
  mirrored: boolean
): ArticulatedMicTransform {
  let nx = config.x;
  let ny = config.y;

  // Optional gentle face-follow: keeps joint near lower cheek/collar below chin without covering face/mask
  if (config.followFace && face) {
    const faceX = mirrored ? 1 - (face.mouthCenter?.x ?? face.centerX) : (face.mouthCenter?.x ?? face.centerX);
    const chinY = face.chin?.y ?? face.centerY + face.faceScale * 0.9;
    const sideShift =
      config.side === 'left'
        ? -Math.max(0.15, face.faceScale * 1.25)
        : Math.max(0.15, face.faceScale * 1.25);
    nx = clamp(faceX + sideShift, 0.1, 0.9);
    ny = clamp(chinY + 0.22, 0.56, 0.94);
  }

  const jx = nx * width;
  const jy = ny * height;
  const frameScale = Math.min(width, height) / 720;
  const micScaleFactor =
    frameScale * clamp(config.scale, 0.5, 3.0) * (config.styleId === 'wireless-lavalier' ? 0.8 : 1.0);

  const micAngleDeg = config.rotation ?? 0;
  const micRad = (micAngleDeg * Math.PI) / 180;
  const sinM = Math.sin(micRad);
  const cosM = Math.cos(micRad);

  // Local point (lx, ly) rotated around (0, 0) at (jx, jy):
  // px = jx + lx*cosM - ly*sinM ; py = jy + lx*sinM + ly*cosM
  const headDist = 88 * micScaleFactor;
  const headCx = jx + headDist * sinM;
  const headCy = jy - headDist * cosM;

  const cornerLx = 46 * micScaleFactor;
  const cornerLy = -168 * micScaleFactor;
  const resizeHandleX = jx + cornerLx * cosM - cornerLy * sinM;
  const resizeHandleY = jy + cornerLx * sinM + cornerLy * cosM;

  const rodAnchorX = jx + (config.rodOffsetX ?? 0) * width;
  const rodAnchorY = jy + (config.rodOffsetY ?? 0) * height;
  const rodAngleDeg = config.rodAngle ?? (config.side === 'right' ? 138 : -138);
  const rodRad = (rodAngleDeg * Math.PI) / 180;
  const rodLenPx = 220 * clamp(config.rodLength ?? 1.0, 0.4, 2.2) * frameScale;
  const rodHandleDist = rodLenPx * 0.78;
  const rodEndX = rodAnchorX + rodHandleDist * Math.sin(rodRad);
  const rodEndY = rodAnchorY - rodHandleDist * Math.cos(rodRad);

  return {
    jx,
    jy,
    rodAnchorX,
    rodAnchorY,
    rodEndX,
    rodEndY,
    rodLenPx,
    rodAngleDeg,
    micAngleDeg,
    micScaleFactor,
    headCx,
    headCy,
    resizeHandleX,
    resizeHandleY,
    jointRadiusPx: 14 * frameScale * clamp(config.jointSize ?? 1.0, 0.6, 1.8),
  };
}

export type MicGizmoHit = 'resize' | 'rod' | 'joint' | 'rotate-mic' | null;

export function hitTestMicrophoneGizmo(
  px: number,
  py: number,
  t: ArticulatedMicTransform,
  config: MicrophoneConfig
): MicGizmoHit {
  if (!config.enabled || config.locked) return null;
  if (Math.hypot(px - t.resizeHandleX, py - t.resizeHandleY) <= 20) return 'resize';
  if (Math.hypot(px - t.rodEndX, py - t.rodEndY) <= 22) return 'rod';
  if (config.allowJointReposition !== false && Math.hypot(px - t.jx, py - t.jy) <= Math.max(18, t.jointRadiusPx * 1.4)) {
    return 'joint';
  }
  const headHitRadius = Math.max(46, 86 * t.micScaleFactor);
  if (Math.hypot(px - t.headCx, py - t.headCy) <= headHitRadius) return 'rotate-mic';
  return null;
}

export function applyArticulatedMicDrag(
  mode: Exclude<MicGizmoHit, null>,
  px: number,
  py: number,
  dragOffset: { dx: number; dy: number },
  canvasW: number,
  canvasH: number,
  config: MicrophoneConfig,
  t: ArticulatedMicTransform
): Partial<MicrophoneConfig> {
  if (mode === 'rotate-mic') {
    let deg = Math.round((Math.atan2(px - t.jx, -(py - t.jy)) * 180) / Math.PI);
    if (!config.full360Angle) {
      deg = clamp(deg, -90, 90);
    }
    return { enabled: true, rotation: deg };
  }
  if (mode === 'resize') {
    const dist = Math.hypot(px - t.jx, py - t.jy);
    const frameScale = Math.min(canvasW, canvasH) / 720;
    const baseCornerDist =
      Math.hypot(46, 168) * frameScale * (config.styleId === 'wireless-lavalier' ? 0.8 : 1.0);
    const nextScale = clamp(Number((dist / Math.max(18, baseCornerDist)).toFixed(2)), 0.5, 3.0);
    return { enabled: true, scale: nextScale };
  }
  if (mode === 'rod') {
    const rodAngle = Math.round((Math.atan2(px - t.rodAnchorX, -(py - t.rodAnchorY)) * 180) / Math.PI);
    const frameScale = Math.min(canvasW, canvasH) / 720;
    const dist = Math.hypot(px - t.rodAnchorX, py - t.rodAnchorY);
    const rodLength = clamp(Number((dist / Math.max(18, 220 * 0.78 * frameScale)).toFixed(2)), 0.4, 2.2);
    return { enabled: true, rodAngle, rodLength };
  }
  // 'joint': move the hinge connection point cleanly without rotating mic or stretching rod
  const nx = clamp((px + dragOffset.dx) / canvasW, 0.08, 0.92);
  const ny = clamp((py + dragOffset.dy) / canvasH, 0.14, 0.95);
  return {
    enabled: true,
    positionPreset: 'custom',
    followFace: false,
    x: nx,
    y: ny,
  };
}

function drawInteractiveHandles(
  ctx: CanvasRenderingContext2D,
  t: ArticulatedMicTransform,
  config: MicrophoneConfig
) {
  ctx.save();
  const micRad = (t.micAngleDeg * Math.PI) / 180;

  // Rotated mic bounding box outline
  ctx.save();
  ctx.translate(t.jx, t.jy);
  ctx.rotate(micRad);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-46 * t.micScaleFactor, -172 * t.micScaleFactor, 92 * t.micScaleFactor, 174 * t.micScaleFactor);
  ctx.restore();

  // Dashed guide line along rod
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(t.rodAnchorX, t.rodAnchorY);
  ctx.lineTo(t.rodEndX, t.rodEndY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 1. Joint Pivot Handle (Gold center crosshair)
  ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
  ctx.beginPath();
  ctx.arc(t.jx, t.jy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#09090f';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 2. Corner Resize Handle (Cyan square/circle)
  ctx.fillStyle = '#22d3ee';
  ctx.beginPath();
  ctx.arc(t.resizeHandleX, t.resizeHandleY, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#09090f';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 3. Rod End Handle (Amber square)
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(t.rodEndX - 6.5, t.rodEndY - 6.5, 13, 13);
  ctx.strokeStyle = '#09090f';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(t.rodEndX - 6.5, t.rodEndY - 6.5, 13, 13);

  // Angle + Size readout badge near joint
  const badgeText = `${Math.round(config.rotation)}° • ${Math.round(config.scale * 100)}%`;
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  const tw = ctx.measureText(badgeText).width + 12;
  ctx.fillStyle = 'rgba(9, 11, 20, 0.84)';
  drawRoundedRectPath(ctx, t.jx - tw * 0.5, t.jy + 16, tw, 20, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#67e8f9';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, t.jx, t.jy + 30);

  ctx.restore();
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
  showHandles = false
): ArticulatedMicTransform | null {
  if (!config.enabled) return null;

  const t = resolveMicrophoneTransform(config, width, height, face, mirrored);
  const frameScale = Math.min(width, height) / 720;

  const bodyRamp = buildFinishRamp(config.bodyColor, config.finishMode);
  const grilleRamp = buildFinishRamp(config.grilleColor, 'metallic');
  const rgb = resolveRgbColor(config.rgbMode, timeSec, config.rgbSpeed);
  const rgbStrength = clamp((config.rgbIntensity / 100) * (config.lightBrightness / 100), 0, 1.8);
  const glowMult = clamp(0.4 + (config.glowStrength / 100) * 1.1, 0.3, 1.8);

  // 1. Draw Stationary Rod cleanly anchored at rodAnchor -> extends outward by rodLenPx along rodAngleDeg
  const rodThickPx = 11 * clamp(config.rodThickness ?? 1.0, 0.5, 2.2) * frameScale;
  drawIndependentRod(
    ctx,
    config.styleId,
    t.rodAnchorX,
    t.rodAnchorY,
    t.rodAngleDeg,
    t.rodLenPx,
    rodThickPx,
    config.rodColor ?? '#272730'
  );

  // 2. Draw Rotatable Microphone Head/Body strictly around Joint Pivot (jx, jy)
  ctx.save();
  ctx.translate(t.jx, t.jy);
  ctx.rotate((t.micAngleDeg * Math.PI) / 180);
  ctx.scale(t.micScaleFactor, t.micScaleFactor);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = config.side === 'left' ? -5 : 5;
  ctx.shadowOffsetY = 8;

  drawMicrophoneBodyAtPivot(
    ctx,
    config.styleId,
    bodyRamp,
    grilleRamp,
    config.finishMode,
    rgb,
    rgbStrength,
    glowMult,
    config.audioMuted,
    audioLevel
  );
  ctx.restore();

  // 3. Draw Realistic Articulated Hinge Joint directly on top at (jx, jy)
  drawArticulatedJoint(
    ctx,
    t.jx,
    t.jy,
    frameScale * clamp(config.jointSize ?? 1.0, 0.6, 1.8),
    config.jointColor ?? '#52525b',
    config.jointStyle ?? 'knurled-clamp'
  );

  // 4. Optional Live Editing Gizmo Handles (never shown during recording or when locked)
  if (showHandles && !config.locked) {
    drawInteractiveHandles(ctx, t, config);
  }

  return t;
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
  ctx.translate(w * 0.5, h * 0.90);
  const s = Math.min(w, h) / 215;
  ctx.scale(s, s);
  drawMicrophoneBodyAtPivot(
    ctx,
    styleId,
    bodyRamp,
    grilleRamp,
    finishMode,
    rgb,
    0.85,
    1.0,
    false,
    0.2
  );
  ctx.restore();
}

import { MaskDefinition } from '@/types/studio';

const cache = new Map<string, string>();

export function getMaskThumbnail(mask: MaskDefinition): string {
  const existing = cache.get(mask.id);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const f = mask.features;

  // Studio dark gradient backdrop
  const bg = ctx.createRadialGradient(120, 100, 12, 120, 120, 140);
  bg.addColorStop(0, `${f.glowColor}38`);
  bg.addColorStop(0.55, '#171726');
  bg.addColorStop(1, '#09090f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 240, 240);

  ctx.save();
  ctx.translate(120, 126);

  // Mane / Halo
  if (f.hasMane) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? f.accentColor : f.primaryColor;
      ctx.beginPath();
      ctx.moveTo(-16, -54);
      ctx.lineTo(0, -90);
      ctx.lineTo(16, -54);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  if (f.hasHalo) {
    ctx.strokeStyle = f.glowColor;
    ctx.lineWidth = 4;
    ctx.shadowColor = f.glowColor;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.ellipse(0, -76, 46, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Ears / Horns
  if (f.ears === 'pointed-cat' || f.ears === 'wolf') {
    const h = f.ears === 'wolf' ? 48 : 38;
    [-1, 1].forEach((dir) => {
      ctx.fillStyle = f.primaryColor;
      ctx.beginPath();
      ctx.moveTo(dir * 26, -42);
      ctx.lineTo(dir * 56, -42 - h);
      ctx.lineTo(dir * 58, -14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = f.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(dir * 32, -38);
      ctx.lineTo(dir * 51, -36 - h * 0.65);
      ctx.lineTo(dir * 51, -20);
      ctx.closePath();
      ctx.fill();
    });
  } else if (f.ears === 'lion-round' || f.ears === 'bear') {
    [-1, 1].forEach((dir) => {
      ctx.fillStyle = f.primaryColor;
      ctx.beginPath();
      ctx.arc(dir * 46, -52, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = f.secondaryColor;
      ctx.beginPath();
      ctx.arc(dir * 46, -52, 10, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (f.ears === 'horn-curved') {
    [-1, 1].forEach((dir) => {
      ctx.fillStyle = f.accentColor;
      ctx.beginPath();
      ctx.moveTo(dir * 24, -52);
      ctx.quadraticCurveTo(dir * 66, -88, dir * 48, -104);
      ctx.quadraticCurveTo(dir * 40, -74, dir * 40, -48);
      ctx.closePath();
      ctx.fill();
    });
  } else if (f.ears === 'elf') {
    [-1, 1].forEach((dir) => {
      ctx.fillStyle = f.primaryColor;
      ctx.beginPath();
      ctx.moveTo(dir * 56, -12);
      ctx.lineTo(dir * 96, -34);
      ctx.lineTo(dir * 56, 8);
      ctx.closePath();
      ctx.fill();
    });
  } else if (f.ears === 'mech-fin') {
    [-1, 1].forEach((dir) => {
      ctx.fillStyle = f.glowColor;
      ctx.fillRect(dir > 0 ? 54 : -64, -36, 10, 44);
    });
  }

  // Head Silhouette
  const grad = ctx.createLinearGradient(-45, -60, 45, 65);
  grad.addColorStop(0, f.primaryColor);
  grad.addColorStop(1, f.secondaryColor);
  ctx.fillStyle = f.baseShape === 'visor' ? '#121220' : grad;
  ctx.strokeStyle = f.accentColor;
  ctx.lineWidth = 3;

  ctx.beginPath();
  if (f.baseShape === 'carnival') {
    ctx.ellipse(0, -10, 62, 32, 0, 0, Math.PI * 2);
  } else if (f.baseShape === 'armored' || f.baseShape === 'mecha') {
    ctx.moveTo(-48, -46);
    ctx.lineTo(0, -64);
    ctx.lineTo(48, -46);
    ctx.lineTo(54, 14);
    ctx.lineTo(28, 58);
    ctx.lineTo(-28, 58);
    ctx.lineTo(-54, 14);
    ctx.closePath();
  } else {
    ctx.ellipse(0, 0, 56, f.baseShape === 'alien' ? 68 : 60, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Stripes
  if (f.hasStripes) {
    ctx.fillStyle = f.accentColor;
    [-18, 0, 18].forEach((sx, idx) => {
      ctx.fillRect(sx - 3, -52 + Math.abs(idx - 1) * 6, 6, 20);
    });
  }

  // Visor overlay
  if (f.hasVisor) {
    ctx.fillStyle = `${f.glowColor}44`;
    ctx.strokeStyle = f.glowColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-48, -26, 96, 30, 12);
    ctx.fill();
    ctx.stroke();
  }

  // Eyes (glowing & expressive)
  [-24, 24].forEach((ex) => {
    ctx.fillStyle = f.eyeShape === 'visor-glow' || f.eyeShape === 'hollow-glow' ? '#09090f' : '#ffffff';
    ctx.beginPath();
    if (f.eyeShape === 'visor-glow') {
      ctx.roundRect(ex - 16, -20, 32, 14, 6);
    } else if (f.eyeShape === 'anime-large') {
      ctx.ellipse(ex, -12, 15, 18, 0, 0, Math.PI * 2);
    } else {
      ctx.ellipse(ex, -12, 14, 12, 0, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.shadowColor = f.glowColor;
    ctx.shadowBlur = 12;
    ctx.fillStyle = f.eyeColor;
    ctx.beginPath();
    if (f.eyeShape === 'visor-glow') {
      ctx.roundRect(ex - 11, -17, 22, 8, 4);
    } else {
      ctx.arc(ex, -12, 8, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    if (f.eyeShape === 'feline-slit') {
      ctx.fillStyle = '#09090f';
      ctx.fillRect(ex - 1.8, -19, 3.6, 14);
    } else if (f.eyeShape !== 'visor-glow') {
      ctx.fillStyle = '#09090f';
      ctx.beginPath();
      ctx.arc(ex, -12, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 3, -15, 2.4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Snout / Beak / Mouth
  if (f.hasBeak) {
    ctx.fillStyle = f.accentColor;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.lineTo(14, 4);
    ctx.lineTo(0, 32);
    ctx.closePath();
    ctx.fill();
  } else if (f.hasSnout) {
    ctx.fillStyle = f.secondaryColor;
    ctx.beginPath();
    ctx.ellipse(0, 18, 22, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = f.accentColor;
    ctx.beginPath();
    ctx.ellipse(0, 10, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (f.mouthStyle === 'fangs') {
    ctx.fillStyle = '#ffffff';
    [-10, 10].forEach((fx) => {
      ctx.beginPath();
      ctx.moveTo(fx - 4, 28);
      ctx.lineTo(fx + 4, 28);
      ctx.lineTo(fx, 40);
      ctx.closePath();
      ctx.fill();
    });
  } else if (f.mouthStyle === 'vent') {
    ctx.fillStyle = f.glowColor;
    [-6, 0, 6].forEach((vy) => {
      ctx.fillRect(-16, 28 + vy, 32, 2.5);
    });
  } else if (f.mouthStyle === 'stitched') {
    ctx.strokeStyle = f.glowColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-20, 30);
    ctx.lineTo(20, 30);
    ctx.stroke();
    [-14, -5, 5, 14].forEach((sx) => {
      ctx.beginPath();
      ctx.moveTo(sx, 24);
      ctx.lineTo(sx, 36);
      ctx.stroke();
    });
  }

  ctx.restore();

  const url = canvas.toDataURL('image/png');
  cache.set(mask.id, url);
  return url;
}

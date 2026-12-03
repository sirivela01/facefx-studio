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
    // ================= PROFESSIONAL STUDIO =================
    case 'studio-luxury-white':
    case 'studio-minimalist':
    case 'studio-elegant-grey': {
      const sweep = ctx.createRadialGradient(w * 0.5, h * 0.36, 30, w * 0.5, h * 0.5, w * 0.68);
      sweep.addColorStop(0, preset.id === 'studio-elegant-grey' ? '#52525b' : '#ffffff');
      sweep.addColorStop(0.6, p);
      sweep.addColorStop(1, s);
      ctx.fillStyle = sweep;
      ctx.fillRect(0, 0, w, h);

      // Soft architectural daylight window shadow rays
      ctx.save();
      ctx.globalAlpha = preset.id === 'studio-elegant-grey' ? 0.14 : 0.22;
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

    case 'studio-modern-office':
    case 'studio-corporate-meeting': {
      // City skyline window view behind frosted glass panels
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(1, '#1e3a5f');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Skyline buildings
      for (let b = 0; b < 18; b++) {
        const bx = b * (w / 16) - 20;
        const bh = 160 + seededRand(b * 5) * 260;
        ctx.fillStyle = `rgba(15, 23, 42, ${0.55 + seededRand(b) * 0.3})`;
        ctx.fillRect(bx, h * 0.68 - bh, w / 15, bh + 40);
      }
      drawBokehDots(ctx, w, h * 0.68, 45, 'rgba(147, 197, 253, 0.25)', 6, 22, 9);

      // Architectural glass mullions & desk surface
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.lineWidth = 8;
      [0.2, 0.5, 0.8].forEach((xr) => {
        ctx.beginPath();
        ctx.moveTo(w * xr, 0);
        ctx.lineTo(w * xr, h * 0.75);
        ctx.stroke();
      });
      drawPerspectiveFloor(ctx, w, h, h * 0.72, '#0b1120');
      break;
    }

    case 'studio-interview-room': {
      // Acoustic wood slat wall + warm sconce glow
      for (let x = 0; x < w; x += 26) {
        ctx.fillStyle = (x / 26) % 2 === 0 ? '#3b2516' : '#1c1410';
        ctx.fillRect(x, 0, 18, h * 0.8);
      }
      drawBokehDots(ctx, w, h, 8, 'rgba(251, 191, 36, 0.22)', 80, 220, 4);
      drawPerspectiveFloor(ctx, w, h, h * 0.76, '#140f0c');
      break;
    }

    case 'studio-library': {
      // Mahogany bookshelves with colorful soft-focus book spines
      ctx.fillStyle = '#1f120a';
      ctx.fillRect(0, 0, w, h);
      const bookColors = ['#7f1d1d', '#1e3a8a', '#14532d', '#78350f', '#4c1d95', '#b45309', '#3f3f46'];
      for (let row = 0; row < 5; row++) {
        const sy = 50 + row * 135;
        let bx = 30;
        while (bx < w - 30) {
          const bw = 18 + Math.floor(seededRand(bx + row * 17) * 22);
          const bh = 86 + Math.floor(seededRand(bx * 2 + row) * 28);
          ctx.fillStyle = bookColors[(bx + row) % bookColors.length];
          ctx.fillRect(bx, sy + (115 - bh), bw - 2, bh);
          bx += bw;
        }
        ctx.fillStyle = '#451a03';
        ctx.fillRect(0, sy + 115, w, 16);
      }
      drawBokehDots(ctx, w, h, 10, 'rgba(251, 191, 36, 0.25)', 60, 180, 15);
      break;
    }

    case 'studio-podcast': {
      // Hexagonal acoustic soundproof tiles + dual neon rim lights
      ctx.fillStyle = '#0d0d16';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.22)';
      ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 64) {
        for (let x = 0; x < w; x += 72) {
          const ox = x + ((y / 64) % 2 === 0 ? 0 : 36);
          ctx.fillStyle = ((x + y) % 3 === 0) ? '#181828' : '#121220';
          ctx.beginPath();
          ctx.arc(ox, y, 28, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      // Left purple & right cyan studio light bars
      const lGlow = ctx.createLinearGradient(0, 0, w * 0.35, 0);
      lGlow.addColorStop(0, 'rgba(168, 85, 247, 0.45)');
      lGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lGlow;
      ctx.fillRect(0, 0, w * 0.4, h);

      const rGlow = ctx.createLinearGradient(w, 0, w * 0.65, 0);
      rGlow.addColorStop(0, 'rgba(34, 211, 238, 0.42)');
      rGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rGlow;
      ctx.fillRect(w * 0.6, 0, w * 0.4, h);
      break;
    }

    // ================= CINEMATIC BACKGROUNDS =================
    case 'cine-purple-neon':
    case 'cine-red-lighting':
    case 'cine-blue-cyberpunk':
    case 'cine-hollywood':
    case 'cine-dramatic-spotlight': {
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, w, h);
      if (preset.id === 'cine-dramatic-spotlight') {
        const cone = ctx.createRadialGradient(w * 0.5, 40, 20, w * 0.5, h * 0.65, w * 0.48);
        cone.addColorStop(0, 'rgba(255,255,255,0.55)');
        cone.addColorStop(0.5, 'rgba(148,163,184,0.18)');
        cone.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cone;
        ctx.fillRect(0, 0, w, h);
      } else {
        // Neon tubes / volumetric rim pillars
        [0.14, 0.28, 0.72, 0.86].forEach((xr, idx) => {
          const barColor = idx % 2 === 0 ? s : a;
          const beam = ctx.createRadialGradient(w * xr, h * 0.45, 4, w * xr, h * 0.45, 220);
          beam.addColorStop(0, `${barColor}bb`);
          beam.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = beam;
          ctx.fillRect(w * xr - 220, 0, 440, h);

          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = barColor;
          ctx.shadowBlur = 24;
          ctx.fillRect(w * xr - 4, 60, 8, h - 180);
          ctx.shadowBlur = 0;
        });
      }
      drawPerspectiveFloor(ctx, w, h, h * 0.76, '#040407');
      break;
    }

    case 'cine-black-gold': {
      ctx.fillStyle = '#070709';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.45)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        ctx.strokeRect(40 + i * 32, 40 + i * 20, w - (40 + i * 32) * 2, h - (40 + i * 20) * 2);
      }
      drawBokehDots(ctx, w, h, 26, 'rgba(253, 224, 71, 0.25)', 12, 55, 7);
      break;
    }

    case 'cine-dark-moody': {
      const m = ctx.createRadialGradient(w * 0.5, h * 0.45, 30, w * 0.5, h * 0.5, w * 0.65);
      m.addColorStop(0, '#272732');
      m.addColorStop(0.65, '#111118');
      m.addColorStop(1, '#040406');
      ctx.fillStyle = m;
      ctx.fillRect(0, 0, w, h);
      drawBokehDots(ctx, w, h, 14, 'rgba(148, 163, 184, 0.14)', 70, 210, 19);
      break;
    }

    case 'cine-futuristic-tech':
    case 'creative-digital-world': {
      ctx.fillStyle = '#050814';
      ctx.fillRect(0, 0, w, h);
      // Perspective cyber grid
      ctx.strokeStyle = `${a}55`;
      ctx.lineWidth = 1.5;
      const horizon = h * 0.58;
      for (let i = -10; i <= 10; i++) {
        ctx.beginPath();
        ctx.moveTo(w / 2 + i * 35, horizon);
        ctx.lineTo(w / 2 + i * 160, h);
        ctx.stroke();
      }
      for (let y = horizon; y < h; y += 26) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // Glowing portal ring
      ctx.strokeStyle = a;
      ctx.lineWidth = 5;
      ctx.shadowColor = a;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.42, 190, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      break;
    }

    // ================= NATURE BACKGROUNDS =================
    case 'nature-green-forest': {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#064e3b');
      sky.addColorStop(1, '#022c22');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      // Volumetric golden sunbeams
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
      // Layered pine silhouettes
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

    case 'nature-beautiful-beach':
    case 'nature-tropical-island': {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
      sky.addColorStop(0, '#0284c7');
      sky.addColorStop(1, '#bae6fd');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.56);

      const sea = ctx.createLinearGradient(0, h * 0.56, 0, h * 0.8);
      sea.addColorStop(0, '#0369a1');
      sea.addColorStop(1, '#2dd4bf');
      ctx.fillStyle = sea;
      ctx.fillRect(0, h * 0.56, w, h * 0.25);

      const sand = ctx.createLinearGradient(0, h * 0.78, 0, h);
      sand.addColorStop(0, '#fef08a');
      sand.addColorStop(1, '#d97706');
      ctx.fillStyle = sand;
      ctx.fillRect(0, h * 0.78, w, h * 0.22);

      // Sun & palm fronds
      drawBokehDots(ctx, w, h * 0.4, 1, 'rgba(254, 240, 138, 0.75)', 90, 95, 3);
      if (preset.id === 'nature-tropical-island') {
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(65, h * 0.25, 18, h * 0.65);
        for (let f = 0; f < 6; f++) {
          ctx.save();
          ctx.translate(74, h * 0.25);
          ctx.rotate(-0.8 + f * 0.45);
          ctx.beginPath();
          ctx.ellipse(75, 0, 85, 14, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      break;
    }

    case 'nature-mountain-view': {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
      sky.addColorStop(0, '#1e3a8a');
      sky.addColorStop(1, '#93c5fd');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const layers = [
        { baseY: h * 0.62, amp: 240, color: '#475569' },
        { baseY: h * 0.74, amp: 190, color: '#334155' },
        { baseY: h * 0.86, amp: 140, color: '#0f172a' },
      ];
      layers.forEach((L, idx) => {
        ctx.fillStyle = L.color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 80) {
          const y = L.baseY - Math.abs(Math.sin(x * 0.005 + idx * 1.9)) * L.amp;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      });
      break;
    }

    case 'nature-sunset-landscape': {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.66);
      sky.addColorStop(0, '#312e81');
      sky.addColorStop(0.55, '#db2777');
      sky.addColorStop(1, '#f97316');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.66);

      // Glowing setting sun
      const sun = ctx.createRadialGradient(w * 0.5, h * 0.58, 12, w * 0.5, h * 0.58, 140);
      sun.addColorStop(0, '#fef08a');
      sun.addColorStop(0.45, '#fb923c');
      sun.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h * 0.66);

      const water = ctx.createLinearGradient(0, h * 0.66, 0, h);
      water.addColorStop(0, '#7c2d12');
      water.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = water;
      ctx.fillRect(0, h * 0.66, w, h * 0.34);
      break;
    }

    case 'nature-waterfall': {
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(0, 0, w, h);
      // Rock cliffs
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0, 0, w * 0.34, h);
      ctx.fillRect(w * 0.66, 0, w * 0.34, h);
      // Cascading water stream
      const fall = ctx.createLinearGradient(w * 0.34, 0, w * 0.66, h);
      fall.addColorStop(0, '#e0f2fe');
      fall.addColorStop(0.6, '#38bdf8');
      fall.addColorStop(1, '#bae6fd');
      ctx.fillStyle = fall;
      ctx.fillRect(w * 0.34, 0, w * 0.32, h);
      drawBokehDots(ctx, w, h * 0.85, 22, 'rgba(255,255,255,0.45)', 30, 110, 21);
      break;
    }

    case 'nature-garden': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#14532d');
      g.addColorStop(1, '#052e16');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      drawBokehDots(ctx, w, h, 30, 'rgba(74, 222, 128, 0.32)', 20, 80, 3);
      drawBokehDots(ctx, w, h, 24, 'rgba(244, 114, 182, 0.38)', 14, 48, 8);
      break;
    }

    case 'nature-sky-clouds': {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0284c7');
      sky.addColorStop(1, '#bae6fd');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      drawBokehDots(ctx, w, h * 0.8, 35, 'rgba(255,255,255,0.65)', 55, 160, 11);
      break;
    }

    // ================= CREATIVE & SPECIAL =================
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
      // Glowing RGB hexagons on dark studio wall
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

    case 'special-royal-palace':
    case 'special-indian-interior': {
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, w, h);
      // Ornate golden palace / jharokha arches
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

    case 'special-festival':
    case 'special-christmas':
    case 'special-birthday': {
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, w, h);
      drawBokehDots(ctx, w, h, 42, `${a}66`, 12, 48, 33);
      drawBokehDots(ctx, w, h, 28, `${s}66`, 14, 54, 44);
      // Warm fairy light strings across top
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 80);
      ctx.quadraticCurveTo(w * 0.5, 220, w, 80);
      ctx.stroke();
      break;
    }

    case 'special-luxury-living':
    default: {
      const room = ctx.createLinearGradient(0, 0, w, h);
      room.addColorStop(0, '#292524');
      room.addColorStop(1, '#0c0a09');
      ctx.fillStyle = room;
      ctx.fillRect(0, 0, w, h);
      // Tall sunlit window & warm floor lamp glow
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

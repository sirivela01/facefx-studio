import { ColorAdjustments, DEFAULT_COLOR_ADJUSTMENTS, FilterCategory, FilterPreset } from '@/types/studio';

export const FILTER_CATEGORIES: { id: FilterCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'retro', label: 'Retro' },
  { id: 'classic', label: 'Classic' },
  { id: 'creative', label: 'Creative' },
  { id: 'natural', label: 'Natural' },
];

export const FILTER_PRESETS: FilterPreset[] = [
  // VINTAGE
  {
    id: '1970s-vintage',
    name: '1970s Vintage',
    category: 'vintage',
    trending: true,
    previewGradient: 'linear-gradient(135deg, #b45309, #fde68a)',
    adjustments: { temperature: 32, sepia: 38, contrast: -10, saturation: -18, vignette: 35, filmGrain: 25, shadows: 12 },
  },
  {
    id: '1980s-retro',
    name: '1980s Retro',
    category: 'vintage',
    previewGradient: 'linear-gradient(135deg, #db2777, #6366f1)',
    adjustments: { contrast: 18, saturation: 28, tint: 24, temperature: -8, vignette: 25, filmGrain: 18 },
  },
  {
    id: '1990s-film',
    name: '1990s Film',
    category: 'vintage',
    trending: true,
    previewGradient: 'linear-gradient(135deg, #059669, #d97706)',
    adjustments: { contrast: 10, saturation: -8, temperature: 10, tint: -8, filmGrain: 30, highlights: -12 },
  },
  {
    id: 'old-camera',
    name: 'Old Camera',
    category: 'vintage',
    previewGradient: 'linear-gradient(135deg, #78350f, #a8a29e)',
    adjustments: { sepia: 55, contrast: 15, brightness: -6, vignette: 55, filmGrain: 42 },
  },
  {
    id: 'sepia',
    name: 'Sepia',
    category: 'vintage',
    previewGradient: 'linear-gradient(135deg, #92400e, #fcd34d)',
    adjustments: { sepia: 85, contrast: 8, saturation: -45, temperature: 25 },
  },
  {
    id: 'vintage-fade',
    name: 'Vintage Fade',
    category: 'vintage',
    previewGradient: 'linear-gradient(135deg, #a16207, #e5e7eb)',
    adjustments: { contrast: -22, brightness: 12, saturation: -24, shadows: 22, sepia: 20 },
  },
  {
    id: 'classic-film',
    name: 'Classic Film',
    category: 'vintage',
    previewGradient: 'linear-gradient(135deg, #4b5563, #d1d5db)',
    adjustments: { contrast: 16, saturation: -14, filmGrain: 24, vignette: 28 },
  },
  {
    id: 'analog-film',
    name: 'Analog Film',
    category: 'vintage',
    previewGradient: 'linear-gradient(135deg, #b91c1c, #f59e0b)',
    adjustments: { temperature: 16, contrast: 14, saturation: 10, filmGrain: 32, sharpness: 12 },
  },

  // CINEMATIC
  {
    id: 'teal-orange',
    name: 'Teal & Orange',
    category: 'cinematic',
    trending: true,
    previewGradient: 'linear-gradient(135deg, #0d9488, #f97316)',
    adjustments: { contrast: 22, saturation: 20, temperature: 14, tint: -16, vignette: 30 },
    specialEffect: 'teal-orange',
  },
  {
    id: 'movie-look',
    name: 'Movie Look',
    category: 'cinematic',
    previewGradient: 'linear-gradient(135deg, #1e293b, #0284c7)',
    adjustments: { contrast: 26, saturation: -10, shadows: -14, highlights: -10, vignette: 35, sharpness: 18 },
  },
  {
    id: 'dark-cinematic',
    name: 'Dark Cinematic',
    category: 'cinematic',
    trending: true,
    previewGradient: 'linear-gradient(135deg, #09090b, #312e81)',
    adjustments: { brightness: -14, contrast: 32, saturation: -20, shadows: -25, vignette: 55 },
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    category: 'cinematic',
    previewGradient: 'linear-gradient(135deg, #ea580c, #fde047)',
    adjustments: { temperature: 45, brightness: 8, saturation: 18, highlights: 15, vignette: 18 },
  },
  {
    id: 'hollywood-style',
    name: 'Hollywood Style',
    category: 'cinematic',
    previewGradient: 'linear-gradient(135deg, #0f172a, #e11d48)',
    adjustments: { contrast: 28, saturation: 12, sharpness: 22, vignette: 40, tint: 6 },
  },
  {
    id: 'moody-cinematic',
    name: 'Moody Cinematic',
    category: 'cinematic',
    previewGradient: 'linear-gradient(135deg, #1e1b4b, #334155)',
    adjustments: { temperature: -18, contrast: 20, saturation: -26, brightness: -8, vignette: 42 },
  },

  // RETRO
  {
    id: 'vhs',
    name: 'VHS',
    category: 'retro',
    trending: true,
    previewGradient: 'linear-gradient(135deg, #7c3aed, #22d3ee)',
    adjustments: { contrast: 14, saturation: 18, filmGrain: 48, tint: 12 },
    specialEffect: 'vhs',
  },
  {
    id: 'retro-camera',
    name: 'Retro Camera',
    category: 'retro',
    previewGradient: 'linear-gradient(135deg, #b45309, #64748b)',
    adjustments: { sepia: 25, contrast: 10, filmGrain: 36, vignette: 40 },
  },
  {
    id: 'film-grain',
    name: 'Film Grain',
    category: 'retro',
    previewGradient: 'linear-gradient(135deg, #27272a, #a1a1aa)',
    adjustments: { filmGrain: 68, contrast: 12, saturation: -6 },
  },
  {
    id: 'analog-noise',
    name: 'Analog Noise',
    category: 'retro',
    previewGradient: 'linear-gradient(135deg, #3f3f46, #71717a)',
    adjustments: { filmGrain: 58, brightness: -4, contrast: 18, vignette: 32 },
  },
  {
    id: 'old-tv',
    name: 'Old Television',
    category: 'retro',
    previewGradient: 'linear-gradient(135deg, #0f172a, #475569)',
    adjustments: { saturation: -55, contrast: 28, filmGrain: 45, vignette: 48 },
    specialEffect: 'old-tv',
  },
  {
    id: 'retro-glow',
    name: 'Retro Glow',
    category: 'retro',
    previewGradient: 'linear-gradient(135deg, #c026d3, #fb923c)',
    adjustments: { brightness: 10, saturation: 22, temperature: 18, blur: 1 },
    specialEffect: 'dreamy',
  },

  // CLASSIC
  {
    id: 'bw',
    name: 'Black & White',
    category: 'classic',
    previewGradient: 'linear-gradient(135deg, #09090b, #f4f4f5)',
    adjustments: { saturation: -100, contrast: 22 },
  },
  {
    id: 'monochrome',
    name: 'Monochrome',
    category: 'classic',
    previewGradient: 'linear-gradient(135deg, #1e293b, #cbd5e1)',
    adjustments: { saturation: -100, contrast: 12, brightness: 4, vignette: 24 },
  },
  {
    id: 'soft-film',
    name: 'Soft Film',
    category: 'classic',
    previewGradient: 'linear-gradient(135deg, #9ca3af, #fef3c7)',
    adjustments: { contrast: -12, brightness: 10, saturation: -12, blur: 1 },
  },
  {
    id: 'classic-portrait',
    name: 'Classic Portrait',
    category: 'classic',
    previewGradient: 'linear-gradient(135deg, #be185d, #fde68a)',
    adjustments: { contrast: 10, saturation: 6, temperature: 12, sharpness: 16, vignette: 22 },
  },

  // CREATIVE
  {
    id: 'neon',
    name: 'Neon',
    category: 'creative',
    trending: true,
    previewGradient: 'linear-gradient(135deg, #8b5cf6, #06b6d4)',
    adjustments: { contrast: 28, saturation: 55, hueRotate: 14, tint: 28 },
    specialEffect: 'neon',
  },
  {
    id: 'glow',
    name: 'Glow',
    category: 'creative',
    previewGradient: 'linear-gradient(135deg, #ec4899, #facc15)',
    adjustments: { brightness: 14, highlights: 28, saturation: 20 },
    specialEffect: 'dreamy',
  },
  {
    id: 'dreamy',
    name: 'Dreamy',
    category: 'creative',
    previewGradient: 'linear-gradient(135deg, #a855f7, #fbcfe8)',
    adjustments: { brightness: 12, contrast: -14, saturation: 12, tint: 18, blur: 2 },
    specialEffect: 'dreamy',
  },
  {
    id: 'glitch',
    name: 'Glitch',
    category: 'creative',
    previewGradient: 'linear-gradient(135deg, #ef4444, #22d3ee)',
    adjustments: { contrast: 24, saturation: 35 },
    specialEffect: 'glitch',
  },
  {
    id: 'blur',
    name: 'Soft Blur',
    category: 'creative',
    previewGradient: 'linear-gradient(135deg, #3b82f6, #c4b5fd)',
    adjustments: { blur: 6, brightness: 4 },
  },
  {
    id: 'light-leaks',
    name: 'Light Leaks',
    category: 'creative',
    previewGradient: 'linear-gradient(135deg, #f97316, #ec4899)',
    adjustments: { temperature: 20, contrast: 8, saturation: 18 },
    specialEffect: 'light-leak',
  },

  // NATURAL
  {
    id: 'warm',
    name: 'Warm',
    category: 'natural',
    previewGradient: 'linear-gradient(135deg, #f59e0b, #fef3c7)',
    adjustments: { temperature: 28, brightness: 5, saturation: 10 },
  },
  {
    id: 'cool',
    name: 'Cool',
    category: 'natural',
    previewGradient: 'linear-gradient(135deg, #0284c7, #bae6fd)',
    adjustments: { temperature: -28, tint: -6, contrast: 6 },
  },
  {
    id: 'bright',
    name: 'Bright',
    category: 'natural',
    previewGradient: 'linear-gradient(135deg, #e0f2fe, #fef08a)',
    adjustments: { brightness: 22, exposure: 16, contrast: 8, saturation: 12 },
  },
  {
    id: 'soft',
    name: 'Soft',
    category: 'natural',
    previewGradient: 'linear-gradient(135deg, #fbcfe8, #e0e7ff)',
    adjustments: { contrast: -12, brightness: 8, shadows: 14 },
  },
  {
    id: 'natural',
    name: 'Natural',
    category: 'natural',
    previewGradient: 'linear-gradient(135deg, #10b981, #a7f3d0)',
    adjustments: { contrast: 6, saturation: 8, sharpness: 10 },
  },
  {
    id: 'golden',
    name: 'Golden',
    category: 'natural',
    previewGradient: 'linear-gradient(135deg, #d97706, #fde047)',
    adjustments: { temperature: 36, saturation: 16, brightness: 6, highlights: 12 },
  },
];

export function getFilterPresetById(id: string | null | undefined): FilterPreset | null {
  if (!id) return null;
  return FILTER_PRESETS.find((f) => f.id === id) ?? null;
}

export function buildFilterCssString(adj: ColorAdjustments): string {
  const brightness = Math.max(0.1, 1 + adj.brightness / 100 + adj.exposure / 160 + adj.highlights / 320);
  const contrast = Math.max(0.1, 1 + adj.contrast / 100 - adj.shadows / 260 + adj.sharpness / 400);
  const saturate = Math.max(0, 1 + adj.saturation / 100);
  const sepia = Math.max(0, Math.min(1, adj.sepia / 100));
  const hueRotate = adj.hueRotate + adj.tint * 0.45;
  const blur = Math.max(0, adj.blur);

  const parts = [
    Math.abs(brightness - 1) > 0.005 ? `brightness(${brightness.toFixed(3)})` : '',
    Math.abs(contrast - 1) > 0.005 ? `contrast(${contrast.toFixed(3)})` : '',
    Math.abs(saturate - 1) > 0.005 ? `saturate(${saturate.toFixed(3)})` : '',
    sepia > 0.005 ? `sepia(${sepia.toFixed(3)})` : '',
    Math.abs(hueRotate) > 0.5 ? `hue-rotate(${hueRotate.toFixed(1)}deg)` : '',
    blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : '',
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(' ') : 'none';
}

/**
 * Applies post-filter overlays (temperature/tint wash, vignette, film grain, special filter FX)
 * directly onto a 2D canvas context.
 */
export function renderFilterOverlays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  adj: ColorAdjustments,
  specialEffect?: FilterPreset['specialEffect'],
  timeSec = 0
) {
  // Temperature tint
  if (Math.abs(adj.temperature) > 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const alpha = Math.min(0.42, Math.abs(adj.temperature) / 180);
    ctx.fillStyle =
      adj.temperature > 0
        ? `rgba(255, 162, 60, ${alpha})`
        : `rgba(56, 165, 255, ${alpha})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Tint (magenta / green)
  if (Math.abs(adj.tint) > 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    const alpha = Math.min(0.28, Math.abs(adj.tint) / 220);
    ctx.fillStyle =
      adj.tint > 0
        ? `rgba(232, 85, 215, ${alpha})`
        : `rgba(52, 211, 153, ${alpha})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Special creative filter passes
  if (specialEffect === 'teal-orange') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, 'rgba(13, 148, 136, 0.25)');
    grad.addColorStop(1, 'rgba(249, 115, 22, 0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (specialEffect === 'neon') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      width * 0.1,
      width * 0.5,
      height * 0.5,
      width * 0.7
    );
    grad.addColorStop(0, 'rgba(139, 92, 246, 0.14)');
    grad.addColorStop(1, 'rgba(6, 182, 212, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (specialEffect === 'light-leak') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const shift = Math.sin(timeSec * 1.4) * 0.12;
    const grad = ctx.createRadialGradient(
      width * (0.15 + shift),
      height * 0.2,
      10,
      width * (0.15 + shift),
      height * 0.2,
      width * 0.55
    );
    grad.addColorStop(0, 'rgba(255, 120, 40, 0.45)');
    grad.addColorStop(0.45, 'rgba(236, 72, 153, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (specialEffect === 'vhs' || specialEffect === 'old-tv') {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < height; y += 4) {
      ctx.fillRect(0, y, width, 1.5);
    }
    // Tracking bar
    const barY = ((timeSec * 90) % (height + 80)) - 40;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, barY, width, 14);
    ctx.restore();
  } else if (specialEffect === 'glitch') {
    ctx.save();
    const sliceY = ((Math.sin(timeSec * 17) * 0.5 + 0.5) * height) | 0;
    const sliceH = Math.max(8, (height * 0.04) | 0);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
    ctx.fillRect(8, sliceY, width, sliceH);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
    ctx.fillRect(-8, (sliceY + 28) % height, width, sliceH);
    ctx.restore();
  } else if (specialEffect === 'dreamy') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = 'rgba(232, 195, 255, 0.12)';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Vignette
  if (adj.vignette > 0) {
    ctx.save();
    const strength = Math.min(0.88, (adj.vignette / 100) * 0.85);
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.25,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${strength})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Procedural fast film grain
  if (adj.filmGrain > 0) {
    ctx.save();
    const count = Math.floor((adj.filmGrain / 100) * 900);
    const alpha = Math.min(0.26, (adj.filmGrain / 100) * 0.24);
    for (let i = 0; i < count; i++) {
      const gx = (Math.sin(i * 12.9898 + timeSec * 43.1) * 43758.5453) % 1;
      const gy = (Math.sin(i * 78.233 + timeSec * 19.7) * 43758.5453) % 1;
      const px = Math.abs(gx) * width;
      const py = Math.abs(gy) * height;
      ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.restore();
  }
}

export function mergeAdjustments(
  base: ColorAdjustments,
  preset: FilterPreset | null
): ColorAdjustments {
  if (!preset) return base;
  return {
    ...DEFAULT_COLOR_ADJUSTMENTS,
    ...preset.adjustments,
    brightness: (preset.adjustments.brightness ?? 0) + base.brightness,
    contrast: (preset.adjustments.contrast ?? 0) + base.contrast,
    saturation: (preset.adjustments.saturation ?? 0) + base.saturation,
    exposure: (preset.adjustments.exposure ?? 0) + base.exposure,
    temperature: (preset.adjustments.temperature ?? 0) + base.temperature,
    tint: (preset.adjustments.tint ?? 0) + base.tint,
    highlights: (preset.adjustments.highlights ?? 0) + base.highlights,
    shadows: (preset.adjustments.shadows ?? 0) + base.shadows,
    sharpness: Math.min(100, (preset.adjustments.sharpness ?? 0) + base.sharpness),
    vignette: Math.min(100, (preset.adjustments.vignette ?? 0) + base.vignette),
    filmGrain: Math.min(100, (preset.adjustments.filmGrain ?? 0) + base.filmGrain),
    sepia: Math.min(100, (preset.adjustments.sepia ?? 0) + base.sepia),
    hueRotate: (preset.adjustments.hueRotate ?? 0) + base.hueRotate,
    blur: Math.min(20, (preset.adjustments.blur ?? 0) + base.blur),
  };
}

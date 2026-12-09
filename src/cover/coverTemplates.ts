import { CoverAspectRatio, CoverBackgroundStyle, CoverDesignConfig, CoverTemplateId } from '@/types/studio';

export interface CoverTemplatePreset {
  id: CoverTemplateId;
  name: string;
  category: string;
  description: string;
  swatchGradient: string;
  accentHex: string;
  backgroundStyle: CoverBackgroundStyle;
  headlineColor: string;
  highlightColor: string;
  subtitleColor: string;
  outlineColor: string;
  fontFamily: string;
  glowHex: string;
  frameAccent: 'brackets' | 'filmbars' | 'double-gold' | 'hud-grid' | 'minimal' | 'sparks';
}

export const COVER_DIMENSIONS: Record<CoverAspectRatio, { width: number; height: number; label: string }> = {
  '9:16': { width: 1080, height: 1920, label: 'Instagram Reels (1080×1920)' },
  '1:1': { width: 1080, height: 1080, label: 'Instagram Post (1080×1080)' },
  '16:9': { width: 1280, height: 720, label: 'YouTube Thumbnail (1280×720)' },
};

export const COVER_BACKGROUND_OPTIONS: {
  id: CoverBackgroundStyle;
  name: string;
  previewCss: string;
}[] = [
  { id: 'dark-red-cinema', name: 'Dark Red Cinematic', previewCss: 'radial-gradient(circle at 50% 35%, #7f1d1d, #070204)' },
  { id: 'black-red-gradient', name: 'Black & Red Gradient', previewCss: 'linear-gradient(145deg, #040406 0%, #450a0a 55%, #090304 100%)' },
  { id: 'black-gold-luxury', name: 'Black & Gold Luxury', previewCss: 'radial-gradient(circle at 50% 30%, #78350f, #090704)' },
  { id: 'dark-blue-futuristic', name: 'Dark Blue Futuristic', previewCss: 'radial-gradient(circle at 50% 30%, #0c4a6e, #030712)' },
  { id: 'royal-red', name: 'Royal Red Imperial', previewCss: 'radial-gradient(circle at 50% 35%, #991b1b, #140204)' },
  { id: 'dramatic-historical', name: 'Dramatic Historical', previewCss: 'radial-gradient(circle at 50% 30%, #713f12, #0d0803)' },
  { id: 'smoke-atmosphere', name: 'Smoke & Atmosphere', previewCss: 'radial-gradient(circle at 50% 45%, #3f3f46, #050507)' },
  { id: 'fire-embers', name: 'Fire & Glowing Embers', previewCss: 'radial-gradient(circle at 50% 60%, #9a3412, #090202)' },
  { id: 'pro-studio', name: 'Professional Studio', previewCss: 'radial-gradient(circle at 50% 28%, #1e293b, #05070c)' },
];

export const COVER_TEMPLATES: CoverTemplatePreset[] = [
  {
    id: 'dark-red-mass',
    name: 'Dark Red Mass Elevation',
    category: 'Mass Elevation',
    description: 'Blood-crimson spotlight, glowing embers & heavy gold-highlighted Telugu impact text',
    swatchGradient: 'from-red-900 via-black to-red-950',
    accentHex: '#ef4444',
    backgroundStyle: 'dark-red-cinema',
    headlineColor: '#ffffff',
    highlightColor: '#fbbf24',
    subtitleColor: '#fca5a5',
    outlineColor: '#120102',
    fontFamily: 'Noto Sans Telugu',
    glowHex: '#dc2626',
    frameAccent: 'sparks',
  },
  {
    id: 'cinematic-black-gold',
    name: 'Cinematic Black & Gold',
    category: 'Luxury',
    description: 'Obsidian velvet backdrop, 24K gold lens streaks & sculpted serif/bold typography',
    swatchGradient: 'from-amber-700 via-zinc-950 to-black',
    accentHex: '#f59e0b',
    backgroundStyle: 'black-gold-luxury',
    headlineColor: '#fffbeb',
    highlightColor: '#fbbf24',
    subtitleColor: '#fde68a',
    outlineColor: '#0c0802',
    fontFamily: 'Noto Serif Telugu',
    glowHex: '#f59e0b',
    frameAccent: 'double-gold',
  },
  {
    id: 'telugu-historical',
    name: 'Telugu Historical',
    category: 'Historical',
    description: 'Bronze temple aura, golden dust motes & monumental heritage Telugu lettering',
    swatchGradient: 'from-yellow-900 via-stone-950 to-black',
    accentHex: '#d97706',
    backgroundStyle: 'dramatic-historical',
    headlineColor: '#fef3c7',
    highlightColor: '#f59e0b',
    subtitleColor: '#fcd34d',
    outlineColor: '#1c0f02',
    fontFamily: 'Noto Serif Telugu',
    glowHex: '#d97706',
    frameAccent: 'double-gold',
  },
  {
    id: 'powerful-motivational',
    name: 'Powerful Motivational',
    category: 'Motivation',
    description: 'Deep slate beam, razor-sharp contrast & bold authority subtitle bar',
    swatchGradient: 'from-slate-800 via-zinc-950 to-black',
    accentHex: '#fde047',
    backgroundStyle: 'pro-studio',
    headlineColor: '#ffffff',
    highlightColor: '#fde047',
    subtitleColor: '#e2e8f0',
    outlineColor: '#020617',
    fontFamily: 'Ramabhadra',
    glowHex: '#38bdf8',
    frameAccent: 'brackets',
  },
  {
    id: 'emotional-inspirational',
    name: 'Emotional Inspirational',
    category: 'Emotional',
    description: 'Moody smoked violet mist, soft subject halo & heartfelt film subtitles',
    swatchGradient: 'from-purple-950 via-zinc-900 to-black',
    accentHex: '#e879f9',
    backgroundStyle: 'smoke-atmosphere',
    headlineColor: '#f8fafc',
    highlightColor: '#fda4af',
    subtitleColor: '#e9d5ff',
    outlineColor: '#090510',
    fontFamily: 'Noto Serif Telugu',
    glowHex: '#a855f7',
    frameAccent: 'filmbars',
  },
  {
    id: 'futuristic-superhero',
    name: 'Futuristic Superhero',
    category: 'Cyber / AR',
    description: 'Electric cyan & crimson cyber HUD reticle engineered for AR masks',
    swatchGradient: 'from-cyan-900 via-slate-950 to-red-950',
    accentHex: '#22d3ee',
    backgroundStyle: 'dark-blue-futuristic',
    headlineColor: '#ffffff',
    highlightColor: '#22d3ee',
    subtitleColor: '#67e8f9',
    outlineColor: '#020814',
    fontFamily: 'Noto Sans Telugu',
    glowHex: '#06b6d4',
    frameAccent: 'hud-grid',
  },
  {
    id: 'professional-podcast',
    name: 'Professional Podcast',
    category: 'Podcast',
    description: 'Clean studio bokeh backdrop with broadcast badge & crisp subject depth',
    swatchGradient: 'from-zinc-800 via-slate-900 to-black',
    accentHex: '#f43f5e',
    backgroundStyle: 'pro-studio',
    headlineColor: '#ffffff',
    highlightColor: '#fb7185',
    subtitleColor: '#cbd5e1',
    outlineColor: '#09090b',
    fontFamily: 'Noto Sans Telugu',
    glowHex: '#f43f5e',
    frameAccent: 'minimal',
  },
  {
    id: 'warrior-cinematic',
    name: 'Warrior Cinematic',
    category: 'Action / Warrior',
    description: 'Blazing forge embers, iron vignette & fierce battle poster framing',
    swatchGradient: 'from-orange-900 via-black to-red-950',
    accentHex: '#fb923c',
    backgroundStyle: 'fire-embers',
    headlineColor: '#fff7ed',
    highlightColor: '#fb923c',
    subtitleColor: '#fed7aa',
    outlineColor: '#160401',
    fontFamily: 'Ramabhadra',
    glowHex: '#ea580c',
    frameAccent: 'sparks',
  },
  {
    id: 'royal-red-gold',
    name: 'Royal Red & Gold',
    category: 'Royal',
    description: 'Imperial burgundy radial crown with triple-gilded border & classic gold type',
    swatchGradient: 'from-rose-900 via-red-950 to-amber-950',
    accentHex: '#f59e0b',
    backgroundStyle: 'royal-red',
    headlineColor: '#fef3c7',
    highlightColor: '#fbbf24',
    subtitleColor: '#fde68a',
    outlineColor: '#1f0204',
    fontFamily: 'Noto Serif Telugu',
    glowHex: '#f59e0b',
    frameAccent: 'double-gold',
  },
  {
    id: 'dark-blue-cinematic',
    name: 'Dark Blue Cinematic',
    category: 'Thriller / Deep',
    description: 'Cold midnight sapphire glow with letterbox bars & crisp ice-white type',
    swatchGradient: 'from-blue-950 via-slate-950 to-black',
    accentHex: '#38bdf8',
    backgroundStyle: 'dark-blue-futuristic',
    headlineColor: '#f0f9ff',
    highlightColor: '#38bdf8',
    subtitleColor: '#bae6fd',
    outlineColor: '#020617',
    fontFamily: 'Noto Sans Telugu',
    glowHex: '#0284c7',
    frameAccent: 'filmbars',
  },
  {
    id: 'minimal-professional',
    name: 'Minimal Professional',
    category: 'Minimal',
    description: 'Architectural charcoal surface, ultra-clean white framing & balanced spacing',
    swatchGradient: 'from-zinc-900 via-neutral-950 to-black',
    accentHex: '#ffffff',
    backgroundStyle: 'smoke-atmosphere',
    headlineColor: '#ffffff',
    highlightColor: '#e4e4e7',
    subtitleColor: '#a1a1aa',
    outlineColor: '#09090b',
    fontFamily: 'Noto Sans Telugu',
    glowHex: '#71717a',
    frameAccent: 'minimal',
  },
  {
    id: 'instagram-reel-impact',
    name: 'High-Impact Instagram Reel',
    category: 'Viral Reel',
    description: 'High-contrast crimson & gold profile-grid safe lock for instant scroll stops',
    swatchGradient: 'from-red-900 via-zinc-950 to-amber-900',
    accentHex: '#fde047',
    backgroundStyle: 'black-red-gradient',
    headlineColor: '#ffffff',
    highlightColor: '#fde047',
    subtitleColor: '#fef08a',
    outlineColor: '#090205',
    fontFamily: 'Ramabhadra',
    glowHex: '#ef4444',
    frameAccent: 'brackets',
  },
];

export function getCoverTemplateById(id: CoverTemplateId): CoverTemplatePreset {
  return COVER_TEMPLATES.find((t) => t.id === id) ?? COVER_TEMPLATES[0];
}

export function applyTemplateToCoverDesign(
  current: CoverDesignConfig,
  templateId: CoverTemplateId
): CoverDesignConfig {
  const tpl = getCoverTemplateById(templateId);
  return {
    ...current,
    templateId: tpl.id,
    backgroundStyle: current.backgroundStyle === 'custom-image' ? 'custom-image' : tpl.backgroundStyle,
    brandColor: tpl.highlightColor,
    layers: current.layers.map((layer) => {
      if (layer.role === 'headline') {
        return {
          ...layer,
          fontFamily: tpl.fontFamily,
          color: tpl.headlineColor,
          highlightColor: tpl.highlightColor,
          outlineColor: tpl.outlineColor,
        };
      }
      if (layer.role === 'subtitle') {
        return {
          ...layer,
          color: tpl.subtitleColor,
          outlineColor: tpl.outlineColor,
        };
      }
      return layer;
    }),
  };
}

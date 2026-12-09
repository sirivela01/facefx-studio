import {
  DEFAULT_MICROPHONE_CONFIG,
  MicrophoneFinishMode,
  MicrophonePositionPreset,
  MicrophoneRgbMode,
  MicrophoneStyleId,
  SavedMicrophoneLayout,
} from '@/types/studio';

export interface MicrophonePresetDefinition {
  id: MicrophoneStyleId;
  name: string;
  shortName: string;
  badge: string;
  description: string;
  defaultBodyColor: string;
  defaultGrilleColor: string;
  defaultFinish: MicrophoneFinishMode;
  recommendedScale: number;
  supportsShockmount: boolean;
  supportsBoom: boolean;
  supportsRgb: boolean;
}

export const MICROPHONE_CATALOG: MicrophonePresetDefinition[] = [
  {
    id: 'podcast-pro',
    name: 'Professional Podcast Microphone',
    shortName: 'Podcast Pro',
    badge: 'Broadcast Standard',
    description: 'Broadcast dynamic capsule with U-yoke mount, acoustic windscreen & rear XLR port',
    defaultBodyColor: '#18181f',
    defaultGrilleColor: '#52525b',
    defaultFinish: 'matte',
    recommendedScale: 1.0,
    supportsShockmount: false,
    supportsBoom: true,
    supportsRgb: true,
  },
  {
    id: 'studio-condenser',
    name: 'Studio Condenser Microphone',
    shortName: 'Studio Condenser',
    badge: 'Vocal Clarity',
    description: 'Large-diaphragm condenser inside anti-vibration spider shockmount & dual pop shield',
    defaultBodyColor: '#1f2937',
    defaultGrilleColor: '#d4af37',
    defaultFinish: 'metallic',
    recommendedScale: 1.0,
    supportsShockmount: true,
    supportsBoom: false,
    supportsRgb: true,
  },
  {
    id: 'broadcast-dynamic',
    name: 'Broadcast Dynamic Microphone',
    shortName: 'Broadcast Dynamic',
    badge: 'On-Air Reporter',
    description: 'Sleek reporter stick condenser with fine wire-mesh ball capsule & flag ring',
    defaultBodyColor: '#111827',
    defaultGrilleColor: '#94a3b8',
    defaultFinish: 'glossy',
    recommendedScale: 0.96,
    supportsShockmount: false,
    supportsBoom: false,
    supportsRgb: true,
  },
  {
    id: 'wireless-lavalier',
    name: 'Wireless Lavalier Microphone',
    shortName: 'Wireless Lavalier',
    badge: 'Clip-On Stealth',
    description: 'Ultra-compact magnetic clip-on transmitter with furry/foam wind muff & status LED',
    defaultBodyColor: '#18181b',
    defaultGrilleColor: '#3f3f46',
    defaultFinish: 'matte',
    recommendedScale: 0.72,
    supportsShockmount: false,
    supportsBoom: false,
    supportsRgb: true,
  },
  {
    id: 'gaming-rgb',
    name: 'Gaming RGB Microphone',
    shortName: 'Gaming RGB',
    badge: 'Creator RGB',
    description: 'Hex-perforated condenser cylinder with internal radiant RGB core, shockmount & tap mute',
    defaultBodyColor: '#12131a',
    defaultGrilleColor: '#27272f',
    defaultFinish: 'matte',
    recommendedScale: 1.0,
    supportsShockmount: true,
    supportsBoom: false,
    supportsRgb: true,
  },
  {
    id: 'premium-silver',
    name: 'Premium Silver Microphone',
    shortName: 'Premium Silver',
    badge: 'Brushed Chrome',
    description: 'Triple-capsule brushed titanium & chrome studio condenser with precision gain dials',
    defaultBodyColor: '#cbd5e1',
    defaultGrilleColor: '#94a3b8',
    defaultFinish: 'metallic',
    recommendedScale: 1.0,
    supportsShockmount: false,
    supportsBoom: false,
    supportsRgb: true,
  },
  {
    id: 'classic-black',
    name: 'Classic Black Microphone',
    shortName: 'Classic Black',
    badge: 'Timeless XLR',
    description: 'Clean satin obsidian condenser body with diamond-knurled collar & gold trim ring',
    defaultBodyColor: '#141418',
    defaultGrilleColor: '#27272a',
    defaultFinish: 'matte',
    recommendedScale: 0.96,
    supportsShockmount: false,
    supportsBoom: false,
    supportsRgb: true,
  },
  {
    id: 'boom-arm',
    name: 'Professional Boom Arm Microphone',
    shortName: 'Boom Arm Pro',
    badge: 'Full Rig',
    description: 'Articulated studio scissor boom arm with tension springs, shockmount & broadcast mic',
    defaultBodyColor: '#18181f',
    defaultGrilleColor: '#71717a',
    defaultFinish: 'matte',
    recommendedScale: 1.04,
    supportsShockmount: true,
    supportsBoom: true,
    supportsRgb: true,
  },
];

export interface MicrophoneColorPreset {
  id: string;
  label: string;
  color: string;
  finish: MicrophoneFinishMode;
}

export const MICROPHONE_BODY_COLORS: MicrophoneColorPreset[] = [
  { id: 'matte-black', label: 'Matte Black', color: '#18181f', finish: 'matte' },
  { id: 'glossy-black', label: 'Glossy Black', color: '#09090d', finish: 'glossy' },
  { id: 'metallic-silver', label: 'Metallic Silver', color: '#cbd5e1', finish: 'metallic' },
  { id: 'gold', label: 'Gold', color: '#eab308', finish: 'metallic' },
  { id: 'rose-gold', label: 'Rose Gold', color: '#e5989b', finish: 'metallic' },
  { id: 'red', label: 'Red', color: '#dc2626', finish: 'glossy' },
  { id: 'dark-red', label: 'Dark Red', color: '#7f1d1d', finish: 'metallic' },
  { id: 'blue', label: 'Blue', color: '#2563eb', finish: 'glossy' },
  { id: 'royal-blue', label: 'Royal Blue', color: '#1e3a8a', finish: 'metallic' },
  { id: 'purple', label: 'Purple', color: '#7c3aed', finish: 'glossy' },
  { id: 'white', label: 'White', color: '#f4f4f5', finish: 'glossy' },
];

export const MICROPHONE_GRILLE_COLORS: { id: string; label: string; color: string }[] = [
  { id: 'charcoal', label: 'Charcoal', color: '#52525b' },
  { id: 'chrome', label: 'Chrome', color: '#cbd5e1' },
  { id: 'gold-mesh', label: '24K Gold', color: '#eab308' },
  { id: 'rose-mesh', label: 'Rose Gold', color: '#e5989b' },
  { id: 'obsidian', label: 'Obsidian', color: '#18181b' },
  { id: 'crimson', label: 'Crimson', color: '#991b1b' },
];

export const MICROPHONE_RGB_MODES: {
  id: MicrophoneRgbMode;
  label: string;
  swatch: string;
}[] = [
  { id: 'rgb-cycle', label: 'RGB Glow', swatch: 'linear-gradient(135deg,#ef4444,#eab308,#22c55e,#06b6d4,#8b5cf6)' },
  { id: 'red', label: 'Red Glow', swatch: '#ef4444' },
  { id: 'blue', label: 'Blue Glow', swatch: '#3b82f6' },
  { id: 'purple', label: 'Purple Glow', swatch: '#a855f7' },
  { id: 'green', label: 'Green Glow', swatch: '#22c55e' },
  { id: 'warm-white', label: 'Warm White', swatch: '#fde68a' },
  { id: 'none', label: 'No Lighting', swatch: '#27272a' },
];

export interface MicrophonePositionDefinition {
  id: MicrophonePositionPreset;
  label: string;
  x: number;
  y: number;
  rotation: number;
  rodAngle: number;
  scale: number;
  side: 'left' | 'right';
}

export const MICROPHONE_POSITION_PRESETS: MicrophonePositionDefinition[] = [
  { id: 'podcast', label: 'Podcast Position', x: 0.27, y: 0.84, rotation: 22, rodAngle: -138, scale: 1.02, side: 'left' },
  { id: 'interview', label: 'Interview Position', x: 0.73, y: 0.84, rotation: -22, rodAngle: 138, scale: 0.98, side: 'right' },
  { id: 'news', label: 'News Presenter', x: 0.50, y: 0.88, rotation: 0, rodAngle: 180, scale: 0.80, side: 'left' },
  { id: 'left', label: 'Left Side Position', x: 0.17, y: 0.80, rotation: 28, rodAngle: -128, scale: 1.0, side: 'left' },
  { id: 'right', label: 'Right Side Position', x: 0.83, y: 0.80, rotation: -28, rodAngle: 128, scale: 1.0, side: 'right' },
  { id: 'bottom', label: 'Bottom Position', x: 0.50, y: 0.92, rotation: 0, rodAngle: 180, scale: 0.95, side: 'left' },
  { id: 'custom', label: 'Custom Position', x: 0.27, y: 0.84, rotation: 20, rodAngle: -138, scale: 1.0, side: 'left' },
];

export function getMicrophonePresetById(id: MicrophoneStyleId): MicrophonePresetDefinition {
  return MICROPHONE_CATALOG.find((m) => m.id === id) ?? MICROPHONE_CATALOG[0];
}

const SAVED_MIC_LAYOUTS_KEY = 'facefx_saved_mic_layouts_v1';

export function loadSavedMicrophoneLayouts(): SavedMicrophoneLayout[] {
  try {
    const raw = localStorage.getItem(SAVED_MIC_LAYOUTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: String(item.id || `layout_${Date.now()}`),
      name: String(item.name || 'Saved Mic Layout'),
      createdAt: Number(item.createdAt || Date.now()),
      config: { ...DEFAULT_MICROPHONE_CONFIG, ...(item.config || {}) },
    }));
  } catch {
    return [];
  }
}

export function saveMicrophoneLayouts(layouts: SavedMicrophoneLayout[]): void {
  try {
    localStorage.setItem(SAVED_MIC_LAYOUTS_KEY, JSON.stringify(layouts.slice(0, 12)));
  } catch {
    // ignore storage quota errors
  }
}

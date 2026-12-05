import { BackgroundCategory, VirtualBackgroundPreset } from '@/types/studio';

export const BACKGROUND_CATEGORIES: { id: BackgroundCategory | 'all' | 'favorites' | 'recent'; label: string }[] = [
  { id: 'all', label: 'All Backgrounds' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'recent', label: 'Recently Used' },
  { id: 'creative', label: 'Creative' },
  { id: 'special', label: 'Special' },
  { id: 'nature', label: 'Nature' },
  { id: 'studio', label: 'Professional Studio' },
];

export const BACKGROUND_CATALOG: VirtualBackgroundPreset[] = [
  {
    id: 'creative-space-galaxy',
    name: 'Space and Galaxy',
    category: 'creative',
    description: 'Deep cosmic starfield with violet-cyan nebula core',
    sceneKind: 'scene',
    primaryColor: '#03030a',
    secondaryColor: '#6d28d9',
    accentColor: '#38bdf8',
  },
  {
    id: 'special-royal-palace',
    name: 'Royal Palace',
    category: 'special',
    description: 'Grand arched marble colonnade with golden chandelier glow',
    sceneKind: 'scene',
    primaryColor: '#1f160c',
    secondaryColor: '#b45309',
    accentColor: '#fde68a',
  },
  {
    id: 'special-luxury-living',
    name: 'Luxury Living Room',
    category: 'special',
    description: 'Warm modern lounge with architectural lamp & window glow',
    sceneKind: 'scene',
    primaryColor: '#1c1917',
    secondaryColor: '#78716c',
    accentColor: '#fef3c7',
  },
  {
    id: 'creative-gaming-room',
    name: 'Gaming Room',
    category: 'creative',
    description: 'RGB backlit acoustic hexagons & neon desk ambiance',
    sceneKind: 'scene',
    primaryColor: '#0b0a16',
    secondaryColor: '#9333ea',
    accentColor: '#06b6d4',
  },
  {
    id: 'creative-abstract-art',
    name: 'Abstract Art',
    category: 'creative',
    description: 'Layered fluid waves & contemporary geometric curves',
    sceneKind: 'scene',
    primaryColor: '#1e1b4b',
    secondaryColor: '#ec4899',
    accentColor: '#38bdf8',
  },
  {
    id: 'creative-colorful-neon',
    name: 'Colorful Neon Room',
    category: 'creative',
    description: 'Vibrant multi-hue neon frames & studio glow',
    sceneKind: 'scene',
    primaryColor: '#120824',
    secondaryColor: '#f43f5e',
    accentColor: '#22d3ee',
  },
  {
    id: 'nature-green-forest',
    name: 'Green Forest',
    category: 'nature',
    description: 'Misty pine woodland with golden morning sunbeams',
    sceneKind: 'scene',
    primaryColor: '#064e3b',
    secondaryColor: '#15803d',
    accentColor: '#fde68a',
  },
  {
    id: 'studio-minimalist',
    name: 'Minimalist Studio',
    category: 'studio',
    description: 'Architectural plaster wall with warm diagonal daylight',
    sceneKind: 'scene',
    primaryColor: '#d6d3d1',
    secondaryColor: '#a8a29e',
    accentColor: '#fef3c7',
  },
];

export function getBackgroundPresetById(id: string | null | undefined): VirtualBackgroundPreset | null {
  if (!id) return null;
  return BACKGROUND_CATALOG.find((b) => b.id === id) ?? null;
}

import { LensTintId, SpectaclesStyleId } from '@/types/studio';

export type LensShapeKind =
  | 'wayfarer'
  | 'round'
  | 'rectangular'
  | 'square'
  | 'aviator'
  | 'browline'
  | 'geometric';

export type FrameMaterialKind = 'acetate' | 'metal' | 'crystal' | 'frameless';

export interface SpectaclesStyleSpec {
  id: SpectaclesStyleId;
  name: string;
  category: string;
  lensShape: LensShapeKind;
  materialKind: FrameMaterialKind;
  defaultColor: string;
  rimThickness: number;
  lensWidth: number;
  lensHeight: number;
  doubleBridge?: boolean;
  browlineOnly?: boolean;
  defaultLensTint?: LensTintId;
}

export const SPECTACLES_CATALOG: SpectaclesStyleSpec[] = [
  {
    id: 'classic-black',
    name: 'Classic Black',
    category: 'Acetate',
    lensShape: 'wayfarer',
    materialKind: 'acetate',
    defaultColor: '#18181b',
    rimThickness: 0.055,
    lensWidth: 0.44,
    lensHeight: 0.34,
  },
  {
    id: 'thin-metal',
    name: 'Thin Metal',
    category: 'Minimal',
    lensShape: 'round',
    materialKind: 'metal',
    defaultColor: '#3f3f46',
    rimThickness: 0.022,
    lensWidth: 0.41,
    lensHeight: 0.38,
  },
  {
    id: 'golden',
    name: 'Golden Frame',
    category: 'Luxury Metal',
    lensShape: 'round',
    materialKind: 'metal',
    defaultColor: '#eab308',
    rimThickness: 0.026,
    lensWidth: 0.42,
    lensHeight: 0.39,
  },
  {
    id: 'silver',
    name: 'Silver Frame',
    category: 'Metal',
    lensShape: 'rectangular',
    materialKind: 'metal',
    defaultColor: '#d4d4d8',
    rimThickness: 0.025,
    lensWidth: 0.45,
    lensHeight: 0.31,
  },
  {
    id: 'transparent',
    name: 'Transparent Crystal',
    category: 'Crystal',
    lensShape: 'wayfarer',
    materialKind: 'crystal',
    defaultColor: '#e2e8f0',
    rimThickness: 0.056,
    lensWidth: 0.44,
    lensHeight: 0.34,
  },
  {
    id: 'round',
    name: 'Round Spectacles',
    category: 'Classic',
    lensShape: 'round',
    materialKind: 'acetate',
    defaultColor: '#27272a',
    rimThickness: 0.044,
    lensWidth: 0.4,
    lensHeight: 0.4,
  },
  {
    id: 'rectangular',
    name: 'Rectangular',
    category: 'Executive',
    lensShape: 'rectangular',
    materialKind: 'acetate',
    defaultColor: '#1e293b',
    rimThickness: 0.046,
    lensWidth: 0.46,
    lensHeight: 0.3,
  },
  {
    id: 'square',
    name: 'Square Frame',
    category: 'Bold',
    lensShape: 'square',
    materialKind: 'acetate',
    defaultColor: '#1c1917',
    rimThickness: 0.054,
    lensWidth: 0.43,
    lensHeight: 0.39,
  },
  {
    id: 'aviator',
    name: 'Aviator Glasses',
    category: 'Pilot',
    lensShape: 'aviator',
    materialKind: 'metal',
    defaultColor: '#facc15',
    rimThickness: 0.024,
    lensWidth: 0.46,
    lensHeight: 0.41,
    doubleBridge: true,
  },
  {
    id: 'office',
    name: 'Professional Office',
    category: 'Browline',
    lensShape: 'browline',
    materialKind: 'acetate',
    defaultColor: '#0f172a',
    rimThickness: 0.045,
    lensWidth: 0.45,
    lensHeight: 0.33,
    browlineOnly: true,
  },
  {
    id: 'modern',
    name: 'Modern Stylish',
    category: 'Designer',
    lensShape: 'geometric',
    materialKind: 'acetate',
    defaultColor: '#312e81',
    rimThickness: 0.048,
    lensWidth: 0.45,
    lensHeight: 0.36,
  },
  {
    id: 'frameless',
    name: 'Frameless',
    category: 'Featherlight',
    lensShape: 'rectangular',
    materialKind: 'frameless',
    defaultColor: '#cbd5e1',
    rimThickness: 0.016,
    lensWidth: 0.45,
    lensHeight: 0.31,
  },
  {
    id: 'blue-light',
    name: 'Blue-Light Glasses',
    category: 'Screen Guard',
    lensShape: 'square',
    materialKind: 'acetate',
    defaultColor: '#0f172a',
    rimThickness: 0.05,
    lensWidth: 0.44,
    lensHeight: 0.36,
    defaultLensTint: 'blue-light',
  },
];

export const FRAME_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Obsidian Black', hex: '#18181b' },
  { label: 'Gold', hex: '#eab308' },
  { label: 'Silver', hex: '#d4d4d8' },
  { label: 'Tortoise Brown', hex: '#78350f' },
  { label: 'Crystal Clear', hex: '#e2e8f0' },
  { label: 'Navy Blue', hex: '#1e3a8a' },
  { label: 'Gunmetal', hex: '#52525b' },
  { label: 'Rose Gold', hex: '#e11d48' },
];

export const LENS_TINT_SPECS: Array<{
  id: LensTintId;
  label: string;
  color: string;
  sheenColor: string;
  baseOpacity: number;
}> = [
  { id: 'clear', label: 'Clear', color: '#ffffff', sheenColor: '#e0f2fe', baseOpacity: 0.06 },
  { id: 'blue-light', label: 'Blue-Light', color: '#bae6fd', sheenColor: '#38bdf8', baseOpacity: 0.14 },
  { id: 'light-grey', label: 'Light Grey', color: '#64748b', sheenColor: '#cbd5e1', baseOpacity: 0.22 },
  { id: 'light-brown', label: 'Light Brown', color: '#92400e', sheenColor: '#fde68a', baseOpacity: 0.2 },
  { id: 'photochromic', label: 'Photochromic', color: '#334155', sheenColor: '#a5f3fc', baseOpacity: 0.28 },
];

export function getSpectaclesById(id: SpectaclesStyleId): SpectaclesStyleSpec {
  return SPECTACLES_CATALOG.find((s) => s.id === id) ?? SPECTACLES_CATALOG[0];
}

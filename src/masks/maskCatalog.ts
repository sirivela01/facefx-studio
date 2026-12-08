import {
  MaskAlignmentConfig,
  MaskBlendshapeMap,
  MaskCategory,
  MaskDefinition,
} from '@/types/studio';

export const MASK_CATEGORIES: { id: MaskCategory | 'all'; label: string; description: string }[] = [
  { id: 'all', label: 'All Masks (4)', description: 'Golden Warrior, Cyber AI, Golden Cyber AI & Red Demon Cyber AI 3D AR masks' },
  { id: 'superhero', label: 'Warrior', description: 'Golden Warrior metallic helm' },
  { id: 'robot', label: 'Futuristic / AI Masks', description: 'Cyber AI & Golden Cybernetic AI helmets' },
  { id: 'demon', label: 'Demon / Futuristic AI', description: 'Red Demon Cybernetic AI full-face helmet' },
];

const DEFAULT_BLENDSHAPES: MaskBlendshapeMap = {
  leftBlink: 'eyeBlinkLeft',
  rightBlink: 'eyeBlinkRight',
  jawOpen: 'jawOpen',
  smileLeft: 'mouthSmileLeft',
  smileRight: 'mouthSmileRight',
  browDownLeft: 'browDownLeft',
  browDownRight: 'browDownRight',
  browInnerUp: 'browInnerUp',
};

const IMAGE_MASK_ALIGNMENT: MaskAlignmentConfig = {
  offsetX: 0,
  offsetY: 0,
  offsetZ: 0,
  scaleMultiplier: 1.0,
  eyeSpacing: 0.5,
  eyeY: 0,
  jawPivotY: -0.32,
};

export const GOLDEN_WARRIOR_MASK: MaskDefinition = {
  id: 'golden-warrior',
  name: 'Golden Warrior Mask',
  category: 'superhero',
  tagline: 'Antique gold & bronze engraved warrior helm with open eye cutouts & contoured cheek armor',
  popular: true,
  supportsEyeSync: false,
  supportsMouthSync: false,
  supportsBrowSync: false,
  textureUrl: './masks/golden-warrior-mask.png',
  alignment: IMAGE_MASK_ALIGNMENT,
  eyeAnimation: {
    mode: 'iron-slit',
    blinkScaleY: 1,
    winkIndependent: false,
    glowResponsive: false,
    trackPupil: false,
  },
  mouthAnimation: {
    mode: 'none',
    maxJawAngle: 0,
    smileSpread: 0,
  },
  blendshapeMap: DEFAULT_BLENDSHAPES,
  features: {
    silhouette: 'golden-warrior-image',
    textureKind: 'bronze-engraved',
    openEyes: true,
    openLowerFace: true,
    primaryColor: '#ffffff',
    secondaryColor: '#d97706',
    accentColor: '#fbbf24',
    eyeColor: '#ffffff',
    glowColor: '#f59e0b',
    metalness: 0.25,
    roughness: 0.35,
    clearcoat: 0.25,
    bumpScale: 0.02,
  },
};

export const CYBER_AI_MASK: MaskDefinition = {
  id: 'cyber-ai-mask',
  name: 'CYBER AI MASK',
  category: 'robot',
  tagline: 'Black metallic cyberpunk full-face helmet with bright cyan circuit patterns, glowing AI eyes & real-time blink/mouth/brow sync',
  popular: true,
  supportsEyeSync: true,
  supportsMouthSync: true,
  supportsBrowSync: true,
  textureUrl: './masks/cyber-ai-mask.png',
  alignment: IMAGE_MASK_ALIGNMENT,
  eyeAnimation: {
    mode: 'cyber-aperture',
    blinkScaleY: 0.12,
    winkIndependent: true,
    glowResponsive: true,
    trackPupil: true,
  },
  mouthAnimation: {
    mode: 'armored-vent',
    maxJawAngle: 0.22,
    smileSpread: 0.08,
  },
  blendshapeMap: DEFAULT_BLENDSHAPES,
  features: {
    silhouette: 'cyber-ai-image',
    textureKind: 'carbon-cowl',
    hasCircuitGlow: true,
    primaryColor: '#ffffff',
    secondaryColor: '#0f172a',
    accentColor: '#06b6d4',
    eyeColor: '#38bdf8',
    glowColor: '#0ea5e9',
    metalness: 0.45,
    roughness: 0.28,
    clearcoat: 0.55,
    bumpScale: 0.025,
  },
};

export const GOLDEN_CYBER_AI_MASK: MaskDefinition = {
  id: 'golden-cyber-ai-mask',
  name: 'GOLDEN CYBER AI MASK',
  category: 'robot',
  tagline: 'Metallic gold forehead armor & horns with black face plate, glowing electric-blue robotic eyes, cyan circuitry & mechanical lip/blink sync',
  popular: true,
  supportsEyeSync: true,
  supportsMouthSync: true,
  supportsBrowSync: true,
  textureUrl: './masks/golden-cyber-ai-mask.png',
  alignment: IMAGE_MASK_ALIGNMENT,
  eyeAnimation: {
    mode: 'cyber-aperture',
    blinkScaleY: 0.12,
    winkIndependent: true,
    glowResponsive: true,
    trackPupil: true,
  },
  mouthAnimation: {
    mode: 'armored-vent',
    maxJawAngle: 0.22,
    smileSpread: 0.08,
  },
  blendshapeMap: DEFAULT_BLENDSHAPES,
  features: {
    silhouette: 'golden-cyber-ai-image',
    textureKind: 'gold-filigree',
    hasCircuitGlow: true,
    primaryColor: '#ffffff',
    secondaryColor: '#b45309',
    accentColor: '#22d3ee',
    eyeColor: '#38bdf8',
    glowColor: '#0ea5e9',
    metalness: 0.55,
    roughness: 0.26,
    clearcoat: 0.6,
    bumpScale: 0.025,
  },
};

export const RED_DEMON_CYBER_AI_MASK: MaskDefinition = {
  id: 'red-demon-cyber-ai-mask',
  name: 'RED DEMON CYBER AI MASK',
  category: 'demon',
  tagline: 'Glowing red demon horns & angular armor over black metallic face plate, electric-blue AI eyes, cyan circuitry & mechanical lip/blink sync',
  popular: true,
  supportsEyeSync: true,
  supportsMouthSync: true,
  supportsBrowSync: true,
  textureUrl: './masks/red-demon-cyber-ai-mask.png',
  alignment: IMAGE_MASK_ALIGNMENT,
  eyeAnimation: {
    mode: 'cyber-aperture',
    blinkScaleY: 0.12,
    winkIndependent: true,
    glowResponsive: true,
    trackPupil: true,
  },
  mouthAnimation: {
    mode: 'armored-vent',
    maxJawAngle: 0.22,
    smileSpread: 0.08,
  },
  blendshapeMap: DEFAULT_BLENDSHAPES,
  features: {
    silhouette: 'red-demon-cyber-ai-image',
    textureKind: 'lacquer-oni',
    hasCircuitGlow: true,
    primaryColor: '#ffffff',
    secondaryColor: '#991b1b',
    accentColor: '#ef4444',
    eyeColor: '#38bdf8',
    glowColor: '#ef4444',
    metalness: 0.55,
    roughness: 0.25,
    clearcoat: 0.65,
    bumpScale: 0.025,
  },
};

export const MASK_CATALOG: MaskDefinition[] = [
  GOLDEN_WARRIOR_MASK,
  CYBER_AI_MASK,
  GOLDEN_CYBER_AI_MASK,
  RED_DEMON_CYBER_AI_MASK,
];

export function getMaskById(id: string | null | undefined): MaskDefinition | null {
  if (!id) return null;
  return MASK_CATALOG.find((m) => m.id === id) ?? GOLDEN_WARRIOR_MASK;
}

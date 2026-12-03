import {
  MaskAlignmentConfig,
  MaskBlendshapeMap,
  MaskCategory,
  MaskDefinition,
} from '@/types/studio';

export const MASK_CATEGORIES: { id: MaskCategory | 'all'; label: string; description: string }[] = [
  { id: 'all', label: 'Golden Warrior', description: 'Antique gold & bronze engraved warrior AR mask' },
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

const WARRIOR_ALIGNMENT: MaskAlignmentConfig = {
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
  alignment: WARRIOR_ALIGNMENT,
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

export const MASK_CATALOG: MaskDefinition[] = [GOLDEN_WARRIOR_MASK];

export function getMaskById(id: string | null | undefined): MaskDefinition | null {
  if (!id) return null;
  return GOLDEN_WARRIOR_MASK;
}

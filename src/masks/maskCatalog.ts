import {
  MaskAlignmentConfig,
  MaskBlendshapeMap,
  MaskCategory,
  MaskDefinition,
  MaskEyeAnimConfig,
  MaskGeometryFeatures,
  MaskMouthAnimConfig,
} from '@/types/studio';

export const MASK_CATEGORIES: { id: MaskCategory | 'all'; label: string; description: string }[] = [
  { id: 'all', label: 'All Masks (16)', description: 'Complete 3D AR mask collection for reels & videos' },
  { id: 'superhero', label: 'Heroes & Action', description: 'Spider-Man, Ninja, Warrior, Anonymous & Cool masks' },
  { id: 'fantasy', label: 'Royal & Divine', description: 'King crown, Lord Shiva divine look & Royal Venetian mask' },
  { id: 'robot', label: 'Cyber & Neon', description: 'LED neon X-eyes, Cyber respirator & Mystery hood' },
  { id: 'animal', label: 'Animals', description: 'Majestic Lion & Kitsune Fox realistic 3D masks' },
  { id: 'horror', label: 'Dark & Villain', description: 'Anatomical Skull, Oni Demon & Joker masks' },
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

const DEFAULT_ALIGNMENT: MaskAlignmentConfig = {
  offsetX: 0,
  offsetY: 0.02,
  offsetZ: 0,
  scaleMultiplier: 1.0,
  eyeSpacing: 0.35,
  eyeY: 0.16,
  jawPivotY: -0.32,
};

interface MaskSeed {
  id: string;
  name: string;
  category: MaskCategory;
  tagline: string;
  popular?: boolean;
  supportsEyeSync?: boolean;
  supportsMouthSync?: boolean;
  supportsBrowSync?: boolean;
  alignment?: Partial<MaskAlignmentConfig>;
  eyeAnimation: MaskEyeAnimConfig;
  mouthAnimation: MaskMouthAnimConfig;
  features: MaskGeometryFeatures;
}

function createMaskDef(seed: MaskSeed): MaskDefinition {
  return {
    id: seed.id,
    name: seed.name,
    category: seed.category,
    tagline: seed.tagline,
    popular: seed.popular,
    supportsEyeSync: seed.supportsEyeSync ?? true,
    supportsMouthSync: seed.supportsMouthSync ?? seed.mouthAnimation.mode !== 'none',
    supportsBrowSync: seed.supportsBrowSync ?? true,
    alignment: { ...DEFAULT_ALIGNMENT, ...seed.alignment },
    eyeAnimation: seed.eyeAnimation,
    mouthAnimation: seed.mouthAnimation,
    blendshapeMap: DEFAULT_BLENDSHAPES,
    features: seed.features,
  };
}

export const MASK_CATALOG: MaskDefinition[] = [
  // 1. King Mask
  createMaskDef({
    id: 'king-mask',
    name: 'King Mask',
    category: 'fantasy',
    tagline: 'Jeweled royal gold crown, engraved Venetian gold upper mask & stealth black lower veil',
    popular: true,
    supportsEyeSync: true,
    eyeAnimation: {
      mode: 'panther-glow',
      blinkScaleY: 0.2,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: false,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'king-royal',
      textureKind: 'gold-filigree',
      openEyes: true,
      primaryColor: '#eab308',
      secondaryColor: '#0f1015',
      accentColor: '#dc2626',
      eyeColor: '#fef08a',
      glowColor: '#f59e0b',
      metalness: 0.88,
      roughness: 0.22,
      clearcoat: 0.7,
      bumpScale: 0.035,
    },
  }),

  // 2. Ninja Mask
  createMaskDef({
    id: 'ninja-mask',
    name: 'Ninja Mask',
    category: 'superhero',
    tagline: 'Stealth black tactical shinobi hood with fitted lower-face cloth mask & open eye slot',
    popular: true,
    eyeAnimation: {
      mode: 'anime-iris',
      blinkScaleY: 0.2,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: false,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'ninja-hood',
      textureKind: 'tactical-kevlar',
      openEyes: true,
      primaryColor: '#121318',
      secondaryColor: '#1f2128',
      accentColor: '#2d313d',
      eyeColor: '#e2e8f0',
      glowColor: '#94a3b8',
      metalness: 0.12,
      roughness: 0.82,
      clearcoat: 0.05,
      bumpScale: 0.04,
    },
  }),

  // 3. Spider-Man Mask
  createMaskDef({
    id: 'spider-man',
    name: 'Spider-Man Mask',
    category: 'superhero',
    tagline: 'Iconic red full-face suit mask with radial black webs & expressive animated white lenses',
    popular: true,
    eyeAnimation: {
      mode: 'spider-lens',
      blinkScaleY: 0.1,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: true,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'spider-cowl',
      textureKind: 'web-hex',
      primaryColor: '#dc2626',
      secondaryColor: '#991b1b',
      accentColor: '#09090b',
      eyeColor: '#ffffff',
      glowColor: '#f1f5f9',
      metalness: 0.14,
      roughness: 0.44,
      clearcoat: 0.18,
      bumpScale: 0.045,
    },
  }),

  // 4. Cyber Mask
  createMaskDef({
    id: 'cyber-mask',
    name: 'Cyber Mask',
    category: 'robot',
    tagline: 'Glowing cyan eye rim & matte black futuristic half-mask with electric neon rib circuits',
    popular: true,
    eyeAnimation: {
      mode: 'cyber-aperture',
      blinkScaleY: 0.2,
      winkIndependent: true,
      glowResponsive: true,
      trackPupil: false,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'cyber-half',
      textureKind: 'carbon-cowl',
      openEyes: true,
      hasCircuitGlow: true,
      primaryColor: '#0d0f17',
      secondaryColor: '#181c28',
      accentColor: '#06b6d4',
      eyeColor: '#e0f2fe',
      glowColor: '#22d3ee',
      metalness: 0.72,
      roughness: 0.28,
      clearcoat: 0.65,
      bumpScale: 0.03,
    },
  }),

  // 5. Lord Shiva Mask
  createMaskDef({
    id: 'lord-shiva',
    name: 'Lord Shiva Mask',
    category: 'fantasy',
    tagline: 'Divine blue aura, glowing golden crescent moon, sacred Tripundra stripes & golden kundals',
    popular: true,
    eyeAnimation: {
      mode: 'anime-iris',
      blinkScaleY: 0.2,
      winkIndependent: true,
      glowResponsive: true,
      trackPupil: false,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'shiva-divine',
      textureKind: 'divine-blue',
      openEyes: true,
      openLowerFace: true,
      primaryColor: '#2563eb',
      secondaryColor: '#f59e0b',
      accentColor: '#ffffff',
      eyeColor: '#fde68a',
      glowColor: '#fbbf24',
      metalness: 0.15,
      roughness: 0.45,
      clearcoat: 0.25,
      bumpScale: 0.015,
    },
  }),

  // 6. Warrior Mask
  createMaskDef({
    id: 'warrior-mask',
    name: 'Warrior Mask',
    category: 'superhero',
    tagline: 'Engraved ancient bronze-gold Spartan & Roman gladiator helm with sculpted cheek guards',
    popular: true,
    eyeAnimation: {
      mode: 'iron-slit',
      blinkScaleY: 0.2,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: false,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'warrior-helm',
      textureKind: 'bronze-engraved',
      openEyes: true,
      openLowerFace: true,
      primaryColor: '#926c3a',
      secondaryColor: '#5c411d',
      accentColor: '#fbbf24',
      eyeColor: '#fef3c7',
      glowColor: '#d97706',
      metalness: 0.86,
      roughness: 0.34,
      clearcoat: 0.45,
      bumpScale: 0.045,
    },
  }),

  // 7. Anonymous Mask
  createMaskDef({
    id: 'anonymous-mask',
    name: 'Anonymous Mask',
    category: 'horror',
    tagline: 'Glossy ivory Guy Fawkes mask with arched brows, handlebar mustache & pointed goatee',
    eyeAnimation: {
      mode: 'anime-iris',
      blinkScaleY: 0.14,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: true,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'anonymous-guy',
      textureKind: 'porcelain-gloss',
      primaryColor: '#f3ede2',
      secondaryColor: '#d6c8b8',
      accentColor: '#111115',
      eyeColor: '#1e293b',
      glowColor: '#94a3b8',
      metalness: 0.08,
      roughness: 0.24,
      clearcoat: 0.85,
      bumpScale: 0.015,
    },
  }),

  // 8. Cool Mask
  createMaskDef({
    id: 'cool-mask',
    name: 'Cool Mask',
    category: 'superhero',
    tagline: 'Classic dark aviator sunglasses paired with black-and-white paisley street bandana',
    eyeAnimation: {
      mode: 'cyber-aperture',
      blinkScaleY: 0.2,
      winkIndependent: false,
      glowResponsive: false,
      trackPupil: false,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'cool-bandana',
      textureKind: 'paisley-bandana',
      openEyes: true,
      primaryColor: '#0e0f14',
      secondaryColor: '#d4af37',
      accentColor: '#f8fafc',
      eyeColor: '#09090b',
      glowColor: '#38bdf8',
      metalness: 0.2,
      roughness: 0.78,
      clearcoat: 0.15,
      bumpScale: 0.035,
    },
  }),

  // 9. LED Mask
  createMaskDef({
    id: 'led-mask',
    name: 'LED Mask',
    category: 'robot',
    tagline: 'Dark matte Purge mask with bright electric cyan X-eyes, stitched neon mouth & edge glow',
    popular: true,
    eyeAnimation: {
      mode: 'cyber-aperture',
      blinkScaleY: 0.12,
      winkIndependent: true,
      glowResponsive: true,
      trackPupil: false,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'led-purge',
      textureKind: 'carbon-cowl',
      hasCircuitGlow: true,
      primaryColor: '#0a0d16',
      secondaryColor: '#141926',
      accentColor: '#38bdf8',
      eyeColor: '#bae6fd',
      glowColor: '#0ea5e9',
      metalness: 0.35,
      roughness: 0.45,
      clearcoat: 0.4,
      bumpScale: 0.02,
    },
  }),

  // 10. Lion Mask
  createMaskDef({
    id: 'lion-mask',
    name: 'Lion Mask',
    category: 'animal',
    tagline: 'Majestic golden lion 3D head mask with layered tawny mane, realistic snout & animated jaw',
    popular: true,
    eyeAnimation: {
      mode: 'predator-slit',
      blinkScaleY: 0.12,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: true,
    },
    mouthAnimation: { mode: 'predator-jaw', maxJawAngle: 0.45, smileSpread: 0.1 },
    features: {
      silhouette: 'lion-head',
      textureKind: 'fur-pelt',
      ears: 'lion-mane',
      hasSnout: true,
      hasFangs: true,
      primaryColor: '#c98834',
      secondaryColor: '#f1d4a4',
      accentColor: '#7c3f12',
      eyeColor: '#fbbf24',
      glowColor: '#f59e0b',
      metalness: 0.04,
      roughness: 0.85,
      clearcoat: 0.04,
      bumpScale: 0.055,
    },
  }),

  // 11. Skull Mask
  createMaskDef({
    id: 'skull-mask',
    name: 'Skull Mask',
    category: 'horror',
    tagline: 'Anatomical bone-white Ghost skull with recessed black eye sockets & articulated bone jaw',
    eyeAnimation: {
      mode: 'predator-slit',
      blinkScaleY: 0.15,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: true,
    },
    mouthAnimation: { mode: 'predator-jaw', maxJawAngle: 0.48, smileSpread: 0.06 },
    features: {
      silhouette: 'skull-cranium',
      textureKind: 'bone-weathered',
      hasFangs: false,
      primaryColor: '#e4dfd7',
      secondaryColor: '#c2bab0',
      accentColor: '#0b0b0e',
      eyeColor: '#cbd5e1',
      glowColor: '#94a3b8',
      metalness: 0.06,
      roughness: 0.72,
      clearcoat: 0.1,
      bumpScale: 0.05,
    },
  }),

  // 12. Demon Mask
  createMaskDef({
    id: 'demon-mask',
    name: 'Demon Mask',
    category: 'horror',
    tagline: 'Fierce crimson Oni demon mask with curved horns, sculpted angry brow & fanged open jaw',
    eyeAnimation: {
      mode: 'predator-slit',
      blinkScaleY: 0.12,
      winkIndependent: true,
      glowResponsive: true,
      trackPupil: true,
    },
    mouthAnimation: { mode: 'predator-jaw', maxJawAngle: 0.5, smileSpread: 0.14 },
    features: {
      silhouette: 'oni-half',
      textureKind: 'lacquer-oni',
      ears: 'oni-horns',
      hasFangs: true,
      primaryColor: '#b91c1c',
      secondaryColor: '#7f1d1d',
      accentColor: '#18181b',
      eyeColor: '#fde047',
      glowColor: '#f59e0b',
      metalness: 0.28,
      roughness: 0.34,
      clearcoat: 0.68,
      bumpScale: 0.045,
    },
  }),

  // 13. Joker Mask
  createMaskDef({
    id: 'joker-mask',
    name: 'Joker Mask',
    category: 'horror',
    tagline: 'Theatrical porcelain-white clown makeup with blue eye diamonds, red nose & crimson grin',
    eyeAnimation: {
      mode: 'anime-iris',
      blinkScaleY: 0.15,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: true,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'joker-clown',
      textureKind: 'joker-paint',
      primaryColor: '#f4f4f6',
      secondaryColor: '#1d4ed8',
      accentColor: '#dc2626',
      eyeColor: '#0f172a',
      glowColor: '#3b82f6',
      metalness: 0.05,
      roughness: 0.35,
      clearcoat: 0.35,
      bumpScale: 0.015,
    },
  }),

  // 14. Fox Mask
  createMaskDef({
    id: 'fox-mask',
    name: 'Fox Mask',
    category: 'animal',
    tagline: 'Glossy ivory Kitsune spirit mask with pointed ears & hand-painted crimson swirl markings',
    popular: true,
    eyeAnimation: {
      mode: 'anime-iris',
      blinkScaleY: 0.12,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: true,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'fox-kitsune',
      textureKind: 'fox-kitsune',
      ears: 'cat-pointed',
      hasSnout: true,
      primaryColor: '#f6f2eb',
      secondaryColor: '#dc2626',
      accentColor: '#111116',
      eyeColor: '#b45309',
      glowColor: '#ef4444',
      metalness: 0.1,
      roughness: 0.22,
      clearcoat: 0.88,
      bumpScale: 0.02,
    },
  }),

  // 15. Mystery Mask
  createMaskDef({
    id: 'mystery-mask',
    name: 'Mystery Mask',
    category: 'robot',
    tagline: 'Shadowy midnight hood hiding a pitch-black void with glowing purple X-eyes & jagged grin',
    eyeAnimation: {
      mode: 'cyber-aperture',
      blinkScaleY: 0.12,
      winkIndependent: true,
      glowResponsive: true,
      trackPupil: false,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'mystery-hood',
      textureKind: 'tactical-kevlar',
      hasCircuitGlow: true,
      primaryColor: '#07080d',
      secondaryColor: '#172554',
      accentColor: '#a855f7',
      eyeColor: '#e9d5ff',
      glowColor: '#9333ea',
      metalness: 0.25,
      roughness: 0.72,
      clearcoat: 0.2,
      bumpScale: 0.025,
    },
  }),

  // 16. Royal Mask
  createMaskDef({
    id: 'royal-mask',
    name: 'Royal Mask',
    category: 'fantasy',
    tagline: 'Ivory & burnished gold Venetian masquerade half-mask accented with white temple feathers',
    eyeAnimation: {
      mode: 'anime-iris',
      blinkScaleY: 0.2,
      winkIndependent: true,
      glowResponsive: false,
      trackPupil: false,
    },
    mouthAnimation: { mode: 'none', maxJawAngle: 0, smileSpread: 0 },
    features: {
      silhouette: 'royal-venetian',
      textureKind: 'gold-filigree',
      openEyes: true,
      openLowerFace: true,
      primaryColor: '#f7f3eb',
      secondaryColor: '#d4af37',
      accentColor: '#e2e8f0',
      eyeColor: '#fef08a',
      glowColor: '#eab308',
      metalness: 0.65,
      roughness: 0.24,
      clearcoat: 0.85,
      bumpScale: 0.03,
    },
  }),
];

export function getMaskById(id: string | null | undefined): MaskDefinition | null {
  if (!id) return null;
  return MASK_CATALOG.find((m) => m.id === id) ?? null;
}

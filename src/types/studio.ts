export type NavSection =
  | 'home'
  | 'camera'
  | 'masks'
  | 'backgrounds'
  | 'mic'
  | 'editor'
  | 'subtitles'
  | 'cover'
  | 'audio'
  | 'translate'
  | 'projects'
  | 'settings';

export type MaskCategory =
  | 'superhero'
  | 'anime'
  | 'animal'
  | 'robot'
  | 'demon'
  | 'farmer'
  | 'fantasy'
  | 'horror';

export type MaskTextureKind =
  | 'web-hex'
  | 'brushed-alloy'
  | 'vibranium-weave'
  | 'tactical-kevlar'
  | 'carbon-cowl'
  | 'symbiote-organic'
  | 'scale-armor'
  | 'fur-pelt'
  | 'lacquer-oni'
  | 'bone-weathered'
  | 'chrome-panel'
  | 'paisley-bandana'
  | 'fox-kitsune'
  | 'joker-paint'
  | 'gold-filigree'
  | 'bronze-engraved'
  | 'porcelain-gloss'
  | 'divine-blue';

export interface MaskAnchorProfile {
  aspect: number;
  eyeLeftU: number;
  eyeLeftVFromTop: number;
  eyeRightU: number;
  eyeRightVFromTop: number;
  noseTipU: number;
  noseTipVFromTop: number;
  mouthU: number;
  mouthVFromTop: number;
  chinU: number;
  chinVFromTop: number;
  foreheadVFromTop: number;
  faceWidthNorm: number;
}

export interface MaskAlignmentConfig {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  scaleMultiplier: number;
  eyeSpacing: number;
  eyeY: number;
  jawPivotY: number;
  anchorProfile?: MaskAnchorProfile;
}

export interface MaskEyeAnimConfig {
  mode:
    | 'spider-lens'
    | 'iron-slit'
    | 'panther-glow'
    | 'venom-organic'
    | 'anime-iris'
    | 'cyber-aperture'
    | 'predator-slit';
  blinkScaleY: number;
  winkIndependent: boolean;
  glowResponsive: boolean;
  trackPupil: boolean;
}

export interface MaskMouthAnimConfig {
  mode: 'none' | 'venom-jaw' | 'armored-vent' | 'predator-jaw' | 'anime-lip';
  maxJawAngle: number;
  smileSpread: number;
}

export interface MaskBlendshapeMap {
  leftBlink: string;
  rightBlink: string;
  jawOpen: string;
  smileLeft: string;
  smileRight: string;
  browDownLeft: string;
  browDownRight: string;
  browInnerUp: string;
}

export interface MaskGeometryFeatures {
  silhouette:
    | 'spider-cowl'
    | 'iron-helm'
    | 'panther-cowl'
    | 'deadpool-cowl'
    | 'bat-cowl'
    | 'venom-symbiote'
    | 'tactical-helm'
    | 'armored-helm'
    | 'shinobi-mask'
    | 'samurai-kabuto'
    | 'oni-half'
    | 'hollow-reaper'
    | 'robot-chassis'
    | 'android-plate'
    | 'feline-predator'
    | 'canine-predator'
    | 'ursine-predator'
    | 'dragon-helm'
    | 'avian-crest'
    | 'skull-cranium'
    | 'king-royal'
    | 'ninja-hood'
    | 'cyber-half'
    | 'shiva-divine'
    | 'warrior-helm'
    | 'anonymous-guy'
    | 'cool-bandana'
    | 'led-purge'
    | 'lion-head'
    | 'joker-clown'
    | 'fox-kitsune'
    | 'mystery-hood'
    | 'royal-venetian'
    | 'golden-warrior-image'
    | 'cyber-ai-image'
    | 'golden-cyber-ai-image'
    | 'red-demon-cyber-ai-image'
    | 'farmer-guardian-cyber-ai-image';
  textureKind: MaskTextureKind;
  ears?: 'bat-pointed' | 'panther-short' | 'lion-mane' | 'wolf-pointed' | 'cat-pointed' | 'bear-round' | 'oni-horns' | 'dragon-horns' | 'antlers' | 'mech-fins' | 'wing-crest' | 'none';
  hasFaceplateSeams?: boolean;
  hasHalfCowlCutout?: boolean;
  openEyes?: boolean;
  openLowerFace?: boolean;
  hasVisorShield?: boolean;
  hasCrest?: boolean;
  hasBeak?: boolean;
  hasSnout?: boolean;
  hasFangs?: boolean;
  hasTongue?: boolean;
  hasStripes?: boolean;
  hasCircuitGlow?: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  eyeColor: string;
  glowColor: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  bumpScale: number;
}

export interface MaskDefinition {
  id: string;
  name: string;
  category: MaskCategory;
  tagline: string;
  popular?: boolean;
  supportsEyeSync: boolean;
  supportsMouthSync: boolean;
  supportsBrowSync: boolean;
  modelUrl?: string;
  textureUrl?: string;
  alignment: MaskAlignmentConfig;
  eyeAnimation: MaskEyeAnimConfig;
  mouthAnimation: MaskMouthAnimConfig;
  blendshapeMap: MaskBlendshapeMap;
  features: MaskGeometryFeatures;
}

export interface MaskCustomization {
  size: number; // 0.5 to 1.8
  offsetX: number; // -0.5 to 0.5
  offsetY: number; // -0.5 to 0.5
  rotation: number; // -45 to 45 deg
  depthOffset?: number; // -0.5 to 0.5
  eyeAlignY?: number; // -0.25 to 0.25
  opacity: number; // 0.1 to 1.0
  brightness: number; // 0.4 to 1.8
  tintColor: string; // '#ffffff' for neutral
  eyeIntensity: number; // 0 to 2.0
  eyeGlow: number; // 0 to 2.0
  mouthIntensity: number; // 0 to 2.0
  mouthEnabled?: boolean;
  mouthThreshold?: number; // 0.01 to 0.22 normalized aperture threshold
  lipSensitivity?: number; // 0 to 2.0
  jawSensitivity?: number; // 0 to 2.0
  visible: boolean;
}

export const DEFAULT_MASK_CUSTOMIZATION: MaskCustomization = {
  size: 1.0,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  depthOffset: 0,
  eyeAlignY: 0,
  opacity: 1.0,
  brightness: 1.0,
  tintColor: '#ffffff',
  eyeIntensity: 1.0,
  eyeGlow: 0.7,
  mouthIntensity: 1.0,
  mouthEnabled: true,
  mouthThreshold: 0.06,
  lipSensitivity: 1.0,
  jawSensitivity: 1.0,
  visible: true,
};

export interface TrackedLandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export type SpeechViseme = 'rest' | 'A' | 'E/I' | 'O' | 'U' | 'M/B/P' | 'F/V';

export interface TrackedMouthState {
  // Independent Upper Lip (0..1+)
  upperLipUpLeft: number;
  upperLipUpRight: number;
  upperLipRaise: number;
  upperLipShrug: number;
  // Independent Lower Lip (0..1+)
  lowerLipDownLeft: number;
  lowerLipDownRight: number;
  lowerLipDrop: number;
  lowerLipTuck: number;
  // Aperture, Dimensions, Curvature, Expression & Compression
  mouthOpen: number;
  mouthWidth: number;
  mouthHeight: number;
  lipCurvature: number;
  smileLeft: number;
  smileRight: number;
  stretchLeft: number;
  stretchRight: number;
  pucker: number;
  funnel: number;
  lipCompress: number;
  isMouthOpen: boolean;
  normalizedAperture: number;
  isCalibrated: boolean;
  viseme: SpeechViseme;
  // Anatomical lip landmarks (normalized 0..1)
  upperLipOuter: { x: number; y: number };
  upperLipInner: { x: number; y: number };
  lowerLipInner: { x: number; y: number };
  lowerLipOuter: { x: number; y: number };
}

export interface TrackedFaceState {
  id: number;
  confidence: number;
  // Normalized center in [0..1]
  centerX: number;
  centerY: number;
  // Inter-ocular distance normalized to frame width
  faceScale: number;
  // Anatomical facial proportions (normalized to frame)
  faceWidth: number;
  faceHeight: number;
  eyeToMouthDist: number;
  eyeToNoseDist: number;
  translationZ: number;
  // Head Euler angles in radians (camera-space verified)
  pitch: number;
  yaw: number;
  roll: number;
  // Independent Eye Sync (0 = closed, 1 = wide open)
  leftEyeOpen: number;
  rightEyeOpen: number;
  leftWink: boolean;
  rightWink: boolean;
  bothBlinking: boolean;
  // Gaze / Pupil position (-1..1)
  pupilX: number;
  pupilY: number;
  // Expression states (0..1)
  jawOpen: number;
  smile: number;
  browRaiseLeft: number;
  browRaiseRight: number;
  browFurrow: number;
  cheekPuff: number;
  // Full Upper & Lower Lip + Speech Articulation Model
  mouth?: TrackedMouthState;
  // Raw key landmarks (normalized 0..1) for alignment & overlay diagnostics
  noseTip: { x: number; y: number; z: number };
  noseBridge: { x: number; y: number; z: number };
  leftNostril: { x: number; y: number };
  rightNostril: { x: number; y: number };
  leftEyeCenter: { x: number; y: number };
  rightEyeCenter: { x: number; y: number };
  mouthCenter: { x: number; y: number };
  mouthLeft: { x: number; y: number };
  mouthRight: { x: number; y: number };
  leftCheek: { x: number; y: number };
  rightCheek: { x: number; y: number };
  foreheadCenter: { x: number; y: number };
  chin: { x: number; y: number };
  jawline?: { x: number; y: number }[];
  landmarks?: TrackedLandmarkPoint[];
  transformMatrix?: number[];
}

export type FilterCategory =
  | 'vintage'
  | 'cinematic'
  | 'retro'
  | 'classic'
  | 'creative'
  | 'natural';

export interface ColorAdjustments {
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  exposure: number; // -100 to 100
  temperature: number; // -100 to 100
  tint: number; // -100 to 100
  highlights: number; // -100 to 100
  shadows: number; // -100 to 100
  sharpness: number; // 0 to 100
  vignette: number; // 0 to 100
  filmGrain: number; // 0 to 100
  sepia: number; // 0 to 100
  hueRotate: number; // -180 to 180
  blur: number; // 0 to 20
}

export const DEFAULT_COLOR_ADJUSTMENTS: ColorAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  sharpness: 0,
  vignette: 0,
  filmGrain: 0,
  sepia: 0,
  hueRotate: 0,
  blur: 0,
};

export interface FilterPreset {
  id: string;
  name: string;
  category: FilterCategory;
  trending?: boolean;
  previewGradient: string;
  adjustments: Partial<ColorAdjustments>;
  specialEffect?: 'vhs' | 'glitch' | 'neon' | 'dreamy' | 'light-leak' | 'old-tv' | 'teal-orange';
}

export type FrameId =
  | 'none'
  | 'vintage-35mm'
  | 'polaroid'
  | 'cinema-widescreen'
  | 'retro-camera'
  | 'vhs'
  | 'neon'
  | 'bw-border'
  | 'minimal-white'
  | 'rounded'
  | 'instagram'
  | 'film-strip'
  | 'custom-color';

export interface FrameConfig {
  id: FrameId;
  size: number; // 0 to 100 (border thickness / margin scale)
  color: string;
  opacity: number; // 0 to 1
  thickness: number; // 1 to 60 px
  position: 'outer' | 'inset';
  showTimestamp: boolean;
  retroOverlay: boolean;
  customText?: string;
}

export const DEFAULT_FRAME_CONFIG: FrameConfig = {
  id: 'none',
  size: 50,
  color: '#ffffff',
  opacity: 1,
  thickness: 18,
  position: 'outer',
  showTimestamp: false,
  retroOverlay: false,
};

export type TransitionType =
  | 'none'
  | 'fade'
  | 'zoom'
  | 'slide'
  | 'blur'
  | 'glitch'
  | 'flash'
  | 'spin'
  | 'dissolve'
  | 'smooth';

export interface VisualEffectsState {
  motionBlur: { enabled: boolean; intensity: number };
  lightLeaks: { enabled: boolean; intensity: number };
  lensFlare: { enabled: boolean; intensity: number };
  filmGrain: { enabled: boolean; intensity: number };
  glow: { enabled: boolean; intensity: number };
  particles: { enabled: boolean; intensity: number };
  vhsDistortion: { enabled: boolean; intensity: number };
  retroFlicker: { enabled: boolean; intensity: number };
  cameraShake: { enabled: boolean; intensity: number };
}

export const DEFAULT_VISUAL_EFFECTS: VisualEffectsState = {
  motionBlur: { enabled: false, intensity: 40 },
  lightLeaks: { enabled: false, intensity: 50 },
  lensFlare: { enabled: false, intensity: 45 },
  filmGrain: { enabled: false, intensity: 35 },
  glow: { enabled: false, intensity: 40 },
  particles: { enabled: false, intensity: 50 },
  vhsDistortion: { enabled: false, intensity: 45 },
  retroFlicker: { enabled: false, intensity: 30 },
  cameraShake: { enabled: false, intensity: 35 },
};

export type OverlayKind =
  | 'text'
  | 'subtitle'
  | 'emoji'
  | 'animated-sticker'
  | 'watermark'
  | 'timestamp'
  | 'logo';

export type TextAnimation =
  | 'none'
  | 'fade-in'
  | 'pop'
  | 'slide-up'
  | 'pulse'
  | 'bounce'
  | 'typewriter';

export interface EditorOverlay {
  id: string;
  kind: OverlayKind;
  content: string;
  imageDataUrl?: string; // for custom logo or GIF overlay
  startTime: number;
  endTime: number;
  x: number; // 0..100 percentage
  y: number; // 0..100 percentage
  scale: number; // 0.3..3.0
  rotation: number; // -180..180 deg
  fontFamily: string;
  fontSize: number;
  color: string;
  bgColor: string;
  opacity: number;
  animation: TextAnimation;
}

export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';

export interface VideoClip {
  id: string;
  name: string;
  mediaKey: string; // key in IndexedDB media store
  objectUrl: string;
  mimeType: string;
  sourceDuration: number; // full source seconds
  trimStart: number;
  trimEnd: number;
  speed: number; // 0.25 to 4.0
  rotate: 0 | 90 | 180 | 270;
  flipH: boolean;
  reversed: boolean;
  crop: { x: number; y: number; width: number; height: number }; // normalized 0..1
  volume: number; // 0..2
  muted: boolean;
  layer: number; // 0 = main track, 1 = overlay track
  opacity: number; // 0..1
  transitionIn: TransitionType;
  transitionDuration: number; // seconds
  appliedMaskId?: string | null;
}

export interface AudioTrack {
  id: string;
  name: string;
  kind: 'music' | 'voiceover' | 'sfx' | 'uploaded';
  mediaKey?: string;
  objectUrl: string;
  duration: number;
  startTime: number; // timeline position in seconds
  trimStart: number;
  trimEnd: number;
  volume: number; // 0..2
  muted: boolean;
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  loop?: boolean;
  licenseNote?: string;
}

export interface NoiseRemovalConfig {
  enabled: boolean;
  strength: number; // 0..100
  voiceEnhancement: boolean;
  bgNoiseSuppression: boolean;
  windNoiseReduction: boolean;
  echoReduction: boolean;
  clarityEnhancement: boolean;
  voiceVolume: number; // 0..200 (%)
  originalAudioVolume: number; // 0..200 (%)
  musicVolume: number; // 0..200 (%)
  autoDuckMusic?: boolean;
}

export const DEFAULT_NOISE_REMOVAL: NoiseRemovalConfig = {
  enabled: false,
  strength: 75,
  voiceEnhancement: true,
  bgNoiseSuppression: true,
  windNoiseReduction: true,
  echoReduction: false,
  clarityEnhancement: true,
  voiceVolume: 115,
  originalAudioVolume: 100,
  musicVolume: 55,
  autoDuckMusic: true,
};

export interface ExportSettings {
  resolution: '480p' | '720p' | '1080p' | '2k' | '4k';
  fps: 24 | 30 | 60;
  format: 'mp4' | 'webm';
  quality: 'low' | 'medium' | 'high' | 'ultra';
  includeMasks: boolean;
  includeFilters: boolean;
  includeFrames: boolean;
  includeText: boolean;
  includeStickers: boolean;
  includeTransitions: boolean;
  includeBackgroundMusic: boolean;
  includeOriginalAudio: boolean;
  includeCleanedAudio: boolean;
  includeSubtitles?: boolean;
  includeCoverIntro?: boolean;
  filename: string;
}

export interface StudioSettings {
  theme: 'obsidian' | 'midnight' | 'cyberpunk';
  defaultResolution: '480p' | '720p' | '1080p';
  defaultFps: 24 | 30 | 60;
  preferredCameraId: string;
  preferredMicId: string;
  mirrorCameraDefault: boolean;
  autoSaveProjects: boolean;
  localOnlyPrivacy: boolean;
  hardwareAcceleration: boolean;
}

export interface CameraEnhanceConfig {
  enabled: boolean;
  autoBacklight: boolean;
  blackLevelRestore: number; // 0 to 100 (optical black-pedestal & grey-haze removal)
  highlightRecovery: number; // 0 to 100 (curtain/window flare compression)
  strandClarity: number; // 0 to 100 (luminance micro-contrast for crisp hair/eyes)
  skinBalance: number; // 0 to 100 (natural tone preservation)
  exposureBias: number; // -2.0 to 2.0 EV (hardware exposureCompensation when supported)
}

export const DEFAULT_CAMERA_ENHANCE_CONFIG: CameraEnhanceConfig = {
  enabled: true,
  autoBacklight: true,
  blackLevelRestore: 42,
  highlightRecovery: 52,
  strandClarity: 44,
  skinBalance: 35,
  exposureBias: 0,
};

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  theme: 'obsidian',
  defaultResolution: '1080p',
  defaultFps: 30,
  preferredCameraId: '',
  preferredMicId: '',
  mirrorCameraDefault: true,
  autoSaveProjects: true,
  localOnlyPrivacy: true,
  hardwareAcceleration: true,
};

export type BackgroundCategory =
  | 'solid'
  | 'studio'
  | 'cinematic'
  | 'nature'
  | 'creative'
  | 'special'
  | 'historical';

export interface VirtualBackgroundPreset {
  id: string;
  name: string;
  category: BackgroundCategory;
  description: string;
  sceneKind: 'solid' | 'gradient' | 'scene';
  primaryColor: string;
  secondaryColor?: string;
  accentColor?: string;
}

export interface VirtualBackgroundConfig {
  enabled: boolean;
  mode: 'none' | 'blur' | 'preset' | 'custom-color' | 'custom-image';
  presetId: string | null;
  customColor: string;
  customImageUrl: string | null;
  customImageName?: string;
  intensity: number; // 0 to 100 (%)
  blur: number; // 0 to 24 (px)
  brightness: number; // 40 to 180 (%)
  contrast: number; // 40 to 180 (%)
  zoom: number; // 1.0 to 2.0
  offsetX: number; // -50 to 50 (%)
  offsetY: number; // -50 to 50 (%)
  edgeFeather: number; // 0 to 100
}

export const DEFAULT_VIRTUAL_BACKGROUND: VirtualBackgroundConfig = {
  enabled: false,
  mode: 'none',
  presetId: null,
  customColor: '#1e1b4b',
  customImageUrl: null,
  intensity: 100,
  blur: 0,
  brightness: 100,
  contrast: 100,
  zoom: 1.0,
  offsetX: 0,
  offsetY: 0,
  edgeFeather: 65,
};

export type MicrophoneStyleId =
  | 'podcast-pro'
  | 'studio-condenser'
  | 'broadcast-dynamic'
  | 'wireless-lavalier'
  | 'gaming-rgb'
  | 'premium-silver'
  | 'classic-black'
  | 'boom-arm';

export type MicrophoneFinishMode = 'matte' | 'glossy' | 'metallic';

export type MicrophoneRgbMode =
  | 'none'
  | 'rgb-cycle'
  | 'red'
  | 'blue'
  | 'purple'
  | 'green'
  | 'warm-white';

export type MicrophonePositionPreset =
  | 'podcast'
  | 'interview'
  | 'news'
  | 'left'
  | 'right'
  | 'bottom'
  | 'custom';

export type MicrophoneJointStyle = 'knurled-clamp' | 'studio-yoke' | 'ball-swivel';

export interface MicrophoneConfig {
  enabled: boolean;
  styleId: MicrophoneStyleId;
  bodyColor: string;
  grilleColor: string;
  finishMode: MicrophoneFinishMode;
  rgbMode: MicrophoneRgbMode;
  rgbIntensity: number; // 0..100
  glowStrength: number; // 0..100
  rgbSpeed: number; // 0.2..3.0
  lightBrightness: number; // 20..180
  positionPreset: MicrophonePositionPreset;
  x: number; // 0.06..0.94 normalized canvas X of the ARTICULATED JOINT PIVOT
  y: number; // 0.10..0.96 normalized canvas Y of the ARTICULATED JOINT PIVOT
  scale: number; // 0.5..3.0 (50% to 300% independent mic head size)
  rotation: number; // -180..180 deg (independent mic head angle around joint)
  full360Angle?: boolean; // false = -90..+90 clamped mode, true = -180..+180 full 360 mode
  side: 'left' | 'right';
  followFace: boolean;
  // Independent Rod / Boom Arm Controls
  rodAngle: number; // -180..180 deg (0 = up, 90 = right, 180 = down, -90 = left)
  rodLength: number; // 0.4..2.2
  rodThickness: number; // 0.5..2.2
  rodColor: string;
  rodOffsetX: number; // -0.25..0.25 normalized X shift of rod
  rodOffsetY: number; // -0.25..0.25 normalized Y shift of rod
  // Articulated Joint Controls
  jointColor: string;
  jointSize: number; // 0.6..1.8
  jointStyle: MicrophoneJointStyle;
  allowJointReposition: boolean;
  locked: boolean;
  // Hardware Web Audio Controls
  audioMuted: boolean;
  volume: number; // 0..200 (%)
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
}

export interface SavedMicrophoneLayout {
  id: string;
  name: string;
  config: MicrophoneConfig;
  createdAt: number;
}

export const DEFAULT_MICROPHONE_CONFIG: MicrophoneConfig = {
  enabled: false,
  styleId: 'podcast-pro',
  bodyColor: '#18181f',
  grilleColor: '#52525b',
  finishMode: 'matte',
  rgbMode: 'rgb-cycle',
  rgbIntensity: 75,
  glowStrength: 65,
  rgbSpeed: 1.0,
  lightBrightness: 100,
  positionPreset: 'podcast',
  x: 0.27,
  y: 0.84,
  scale: 1.0,
  rotation: 20,
  full360Angle: false,
  side: 'left',
  followFace: false,
  rodAngle: -138,
  rodLength: 1.0,
  rodThickness: 1.0,
  rodColor: '#272730',
  rodOffsetX: 0,
  rodOffsetY: 0,
  jointColor: '#52525b',
  jointSize: 1.0,
  jointStyle: 'knurled-clamp',
  allowJointReposition: true,
  locked: false,
  audioMuted: false,
  volume: 100,
  noiseSuppression: true,
  echoCancellation: true,
  autoGainControl: true,
};

// ===================== AI TELUGU AUTO SUBTITLES & CINEMATIC COVER STUDIO =====================

export type SubtitleLanguageCode = 'te' | 'en' | 'hi' | 'ta' | 'kn' | 'ml' | 'te-en';

export type SubtitleTemplateId =
  | 'cinematic-telugu'
  | 'instagram-reels'
  | 'youtube-shorts'
  | 'mass-elevation'
  | 'professional-white'
  | 'golden-highlight'
  | 'bold-motivational'
  | 'minimal-clean';

export type SubtitleHighlightColor = 'gold' | 'yellow' | 'red' | 'white' | 'custom';

export type SubtitleAnimationStyle = 'none' | 'pop' | 'fade' | 'karaoke' | 'slide';

export interface SubtitleWordTimestamp {
  word: string;
  start: number;
  end: number;
}

export interface SubtitleCue {
  id: string;
  start: number;
  end: number;
  text: string;
  secondaryText?: string; // English companion line for Telugu + English mode
  spokenText?: string;
  words?: SubtitleWordTimestamp[];
}

export interface SubtitleConfig {
  enabled: boolean;
  language: SubtitleLanguageCode;
  bilingualMode: boolean; // Telugu + English dual subtitles
  templateId: SubtitleTemplateId;
  fontFamily: string;
  fontSize: number; // px on 1080p ref canvas (24..76)
  fontWeight: 600 | 700 | 800 | 900;
  textColor: string;
  bgColor: string;
  outlineColor: string;
  outlineWidth: number; // 0..12
  shadowColor: string;
  shadowBlur: number; // 0..24
  position: 'bottom' | 'center' | 'top';
  offsetYPercent: number; // 10..92
  lineSpacing: number; // 1.05..1.65
  wordHighlightEnabled: boolean;
  highlightColor: SubtitleHighlightColor;
  highlightCustomColor: string;
  animationStyle: SubtitleAnimationStyle;
}

export const DEFAULT_SUBTITLE_CONFIG: SubtitleConfig = {
  enabled: true,
  language: 'te',
  bilingualMode: false,
  templateId: 'cinematic-telugu',
  fontFamily: 'Noto Sans Telugu',
  fontSize: 42,
  fontWeight: 800,
  textColor: '#ffffff',
  bgColor: 'rgba(6, 6, 14, 0.52)',
  outlineColor: '#000000',
  outlineWidth: 5,
  shadowColor: 'rgba(0, 0, 0, 0.88)',
  shadowBlur: 10,
  position: 'bottom',
  offsetYPercent: 84,
  lineSpacing: 1.28,
  wordHighlightEnabled: true,
  highlightColor: 'gold',
  highlightCustomColor: '#fbbf24',
  animationStyle: 'karaoke',
};

export type CoverTemplateId =
  | 'dark-red-mass'
  | 'cinematic-black-gold'
  | 'telugu-historical'
  | 'powerful-motivational'
  | 'emotional-inspirational'
  | 'futuristic-superhero'
  | 'professional-podcast'
  | 'warrior-cinematic'
  | 'royal-red-gold'
  | 'dark-blue-cinematic'
  | 'minimal-professional'
  | 'instagram-reel-impact';

export type CoverAspectRatio = '9:16' | '1:1' | '16:9';

export type CoverBackgroundStyle =
  | 'dark-red-cinema'
  | 'black-red-gradient'
  | 'black-gold-luxury'
  | 'dark-blue-futuristic'
  | 'royal-red'
  | 'dramatic-historical'
  | 'smoke-atmosphere'
  | 'fire-embers'
  | 'pro-studio'
  | 'custom-image';

export interface CoverTextLayer {
  id: string;
  role: 'headline' | 'subtitle' | 'brand' | 'custom';
  text: string;
  x: number; // 0..100 %
  y: number; // 0..100 %
  fontSize: number; // px on 1080p target height
  fontFamily: string;
  fontWeight: 600 | 700 | 800 | 900;
  color: string;
  highlightColor: string;
  highlightWords: string[];
  outlineColor: string;
  outlineWidth: number;
  shadowBlur: number;
  rotation: number; // -45..45 deg
  align: 'left' | 'center' | 'right';
  lineSpacing: number;
  maxWidthPct: number; // 40..96
  visible: boolean;
}

export interface CoverHeadlineSuggestion {
  category: string;
  teluguHeadline: string;
  englishSubtitle: string;
  recommendedTemplateId?: CoverTemplateId;
  highlightWords?: string[];
}

export interface CoverDesignConfig {
  id: string;
  name: string;
  templateId: CoverTemplateId;
  aspect: CoverAspectRatio;
  backgroundStyle: CoverBackgroundStyle;
  customBgDataUrl?: string;
  bgBrightness: number; // 40..160 %
  bgContrast: number; // 50..180 %
  bgBlur: number; // 0..24 px
  vignette: number; // 0..100 %
  glowStrength: number; // 0..100 %
  subjectFrameDataUrl?: string;
  subjectVisible: boolean;
  subjectZoom: number; // 0.5..2.4
  subjectX: number; // -40..40 %
  subjectY: number; // -40..40 %
  subjectBrightness: number; // 60..150 %
  subjectContrast: number; // 70..160 %
  subjectShadow: number; // 0..100 %
  layers: CoverTextLayer[];
  brandEnabled: boolean;
  brandText: string;
  brandPosition: 'top-center' | 'top-left' | 'top-right' | 'bottom-center';
  brandColor: string;
  brandFont: string;
  brandSize: number; // 18..54
  gridCropPreview: boolean;
  safeAreaOffsetY: number; // -15..15 %
  openingCardEnabled: boolean;
  openingCardDurationSec: number; // 0.5..5.0
  headlineSuggestions?: CoverHeadlineSuggestion[];
}

export const DEFAULT_COVER_DESIGN_CONFIG: CoverDesignConfig = {
  id: 'cover_default',
  name: 'Cinematic Telugu Cover',
  templateId: 'dark-red-mass',
  aspect: '9:16',
  backgroundStyle: 'dark-red-cinema',
  bgBrightness: 100,
  bgContrast: 112,
  bgBlur: 2,
  vignette: 72,
  glowStrength: 78,
  subjectVisible: true,
  subjectZoom: 1.0,
  subjectX: 0,
  subjectY: 0,
  subjectBrightness: 105,
  subjectContrast: 110,
  subjectShadow: 75,
  layers: [
    {
      id: 'layer_headline',
      role: 'headline',
      text: 'నీ శ్రమకు ఫలితం\nఒకరోజు చరిత్ర రాస్తుంది',
      x: 50,
      y: 67,
      fontSize: 82,
      fontFamily: 'Noto Sans Telugu',
      fontWeight: 900,
      color: '#ffffff',
      highlightColor: '#fbbf24',
      highlightWords: ['చరిత్ర', 'ఫలితం'],
      outlineColor: '#090205',
      outlineWidth: 10,
      shadowBlur: 22,
      rotation: 0,
      align: 'center',
      lineSpacing: 1.18,
      maxWidthPct: 86,
      visible: true,
    },
    {
      id: 'layer_subtitle',
      role: 'subtitle',
      text: 'HARD WORK CREATES HISTORY',
      x: 50,
      y: 80,
      fontSize: 34,
      fontFamily: 'Outfit',
      fontWeight: 700,
      color: '#fcd34d',
      highlightColor: '#ffffff',
      highlightWords: [],
      outlineColor: '#000000',
      outlineWidth: 5,
      shadowBlur: 12,
      rotation: 0,
      align: 'center',
      lineSpacing: 1.2,
      maxWidthPct: 82,
      visible: true,
    },
  ],
  brandEnabled: true,
  brandText: 'MITRAMA SPEAKS',
  brandPosition: 'top-center',
  brandColor: '#fbbf24',
  brandFont: 'Outfit',
  brandSize: 28,
  gridCropPreview: true,
  safeAreaOffsetY: 0,
  openingCardEnabled: false,
  openingCardDurationSec: 2.0,
};

export type AiCutoutBgType =
  | 'transparent'
  | 'solid'
  | 'custom-image'
  | 'custom-video'
  | 'blur'
  | 'cinematic'
  | 'gradient';

export type AiCutoutManualTool =
  | 'add-point'
  | 'remove-point'
  | 'add-brush'
  | 'remove-brush';

export interface AiCutoutPoint {
  id: string;
  x: number; // normalized [0..1] in source frame space
  y: number;
  type: 'include' | 'exclude';
  refTimeSec: number;
  refAnchorX?: number;
  refAnchorY?: number;
}

export interface AiCutoutBrushStroke {
  id: string;
  type: 'include' | 'exclude';
  radius: number; // px relative to 320px mask grid (6..48)
  points: { x: number; y: number }[]; // normalized [0..1]
  refAnchorX?: number;
  refAnchorY?: number;
}

export type AiCutoutGradientId =
  | 'cyber-aurora'
  | 'sunset-gold'
  | 'crimson-noir'
  | 'emerald-mist'
  | 'royal-violet'
  | 'midnight-ocean';

export interface AiCutoutConfig {
  enabled: boolean;
  mode: 'auto' | 'manual';
  trackSubject: boolean;
  manualTool: AiCutoutManualTool;
  brushRadius: number; // 8..54
  points: AiCutoutPoint[];
  strokes: AiCutoutBrushStroke[];
  // Edge & Matte Refinement
  edgeFeather: number; // 0..100
  edgeSmooth: number; // 0..100
  edgeShift: number; // -15..15 (contract/expand)
  hairDetailBoost: number; // 0..100
  // Subject Transform & Separation
  subjectScale: number; // 0.4..2.4
  subjectX: number; // -60..60 %
  subjectY: number; // -60..60 %
  subjectDropShadow: number; // 0..100
  layerOrder: 'subject-front' | 'soft-blend';
  // Background Replacement
  bgType: AiCutoutBgType;
  bgSolidColor: string;
  bgGradientId: AiCutoutGradientId;
  bgPresetId: string | null;
  bgCustomImageUrl: string | null;
  bgCustomImageName?: string;
  bgCustomVideoUrl: string | null;
  bgCustomVideoName?: string;
  bgBlurIntensity: number; // 4..36
  bgBrightness: number; // 50..160
  bgContrast: number; // 50..160
  bgScale: number; // 1.0..2.0
  // Preview & Analysis
  showBeforeAfter: boolean;
  beforeAfterSplit: number; // 0.1..0.9
}

export const DEFAULT_AI_CUTOUT_CONFIG: AiCutoutConfig = {
  enabled: false,
  mode: 'auto',
  trackSubject: true,
  manualTool: 'add-point',
  brushRadius: 22,
  points: [],
  strokes: [],
  edgeFeather: 52,
  edgeSmooth: 48,
  edgeShift: 0,
  hairDetailBoost: 68,
  subjectScale: 1.0,
  subjectX: 0,
  subjectY: 0,
  subjectDropShadow: 18,
  layerOrder: 'subject-front',
  bgType: 'transparent',
  bgSolidColor: '#0f172a',
  bgGradientId: 'cyber-aurora',
  bgPresetId: 'studio-minimalist',
  bgCustomImageUrl: null,
  bgCustomVideoUrl: null,
  bgBlurIntensity: 18,
  bgBrightness: 100,
  bgContrast: 105,
  bgScale: 1.0,
  showBeforeAfter: false,
  beforeAfterSplit: 0.5,
};

export interface StudioProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  status: 'draft' | 'recording' | 'editing' | 'exported';
  thumbnailDataUrl?: string;
  aspectRatio: AspectRatio;
  clips: VideoClip[];
  audioTracks: AudioTrack[];
  activeMaskId: string | null;
  maskCustomization: MaskCustomization;
  backgroundConfig?: VirtualBackgroundConfig;
  aiCutout?: AiCutoutConfig;
  microphoneConfig?: MicrophoneConfig;
  cameraEnhance?: CameraEnhanceConfig;
  activeFilterId: string | null;
  colorAdjustments: ColorAdjustments;
  frameConfig: FrameConfig;
  visualEffects: VisualEffectsState;
  overlays: EditorOverlay[];
  subtitles?: SubtitleConfig;
  subtitleCues?: SubtitleCue[];
  coverDesign?: CoverDesignConfig;
  savedCovers?: CoverDesignConfig[];
  noiseRemoval: NoiseRemovalConfig;
  muteOriginalVideoAudio: boolean;
  cleanedAudioMediaKey?: string;
  cleanedAudioUrl?: string;
}

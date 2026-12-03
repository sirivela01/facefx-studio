import { encodeWavBlob } from '@/noise-removal/aiNoiseRemover';

export type MusicCategory =
  | 'inspiring'
  | 'love'
  | 'emotional'
  | 'happy'
  | 'chill'
  | 'cinematic'
  | 'upbeat'
  | 'calm';

export const MUSIC_CATEGORIES: { id: MusicCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All Music' },
  { id: 'inspiring', label: 'Inspiring' },
  { id: 'love', label: 'Love' },
  { id: 'emotional', label: 'Emotional' },
  { id: 'happy', label: 'Happy' },
  { id: 'chill', label: 'Chill & Lo-Fi' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'upbeat', label: 'Upbeat & Vlog' },
  { id: 'calm', label: 'Calm & Devotional' },
];

export interface BuiltInMusicPreset {
  id: string;
  name: string;
  category: MusicCategory;
  genre: string;
  mood: string;
  bpm: number;
  duration: number;
  accentGradient: string;
}

export const BUILTIN_MUSIC_PRESETS: BuiltInMusicPreset[] = [
  // Inspiring & Motivational
  {
    id: 'golden-horizon',
    name: 'Golden Horizon',
    category: 'inspiring',
    genre: 'Uplifting Piano & Strings',
    mood: 'Inspiring • Hopeful',
    bpm: 96,
    duration: 20,
    accentGradient: 'from-amber-500/30 to-orange-500/20',
  },
  {
    id: 'rise-above',
    name: 'Rise Above',
    category: 'inspiring',
    genre: 'Motivational Anthem',
    mood: 'Confident • Driven',
    bpm: 112,
    duration: 18,
    accentGradient: 'from-yellow-500/25 to-rose-500/20',
  },
  {
    id: 'morning-victory',
    name: 'Morning Victory',
    category: 'inspiring',
    genre: 'Acoustic Sunrise',
    mood: 'Fresh • Positive',
    bpm: 102,
    duration: 18,
    accentGradient: 'from-emerald-500/25 to-amber-500/20',
  },

  // Love & Romantic
  {
    id: 'eternal-hearts',
    name: 'Eternal Hearts',
    category: 'love',
    genre: 'Romantic Piano Ballad',
    mood: 'Tender • Romantic',
    bpm: 72,
    duration: 20,
    accentGradient: 'from-rose-500/30 to-pink-500/20',
  },
  {
    id: 'moonlight-serenade',
    name: 'Moonlight Serenade',
    category: 'love',
    genre: 'Dreamy Rhodes & Bells',
    mood: 'Intimate • Soft',
    bpm: 76,
    duration: 20,
    accentGradient: 'from-pink-500/25 to-violet-500/25',
  },
  {
    id: 'first-bloom',
    name: 'First Bloom',
    category: 'love',
    genre: 'Warm Acoustic Love',
    mood: 'Sweet • Nostalgic',
    bpm: 84,
    duration: 18,
    accentGradient: 'from-fuchsia-500/25 to-rose-500/20',
  },

  // Emotional & Storytelling
  {
    id: 'quiet-memories',
    name: 'Quiet Memories',
    category: 'emotional',
    genre: 'Cinematic Felt Piano',
    mood: 'Soulful • Deep',
    bpm: 68,
    duration: 20,
    accentGradient: 'from-indigo-500/30 to-slate-500/25',
  },
  {
    id: 'nostalgic-rain',
    name: 'Nostalgic Rain',
    category: 'emotional',
    genre: 'Ambient Storyteller',
    mood: 'Sentimental • Warm',
    bpm: 74,
    duration: 18,
    accentGradient: 'from-sky-500/25 to-indigo-500/25',
  },

  // Happy & Celebration
  {
    id: 'sunny-daydreams',
    name: 'Sunny Daydreams',
    category: 'happy',
    genre: 'Feel-Good Acoustic Pop',
    mood: 'Cheerful • Bright',
    bpm: 116,
    duration: 16,
    accentGradient: 'from-lime-500/25 to-cyan-500/20',
  },
  {
    id: 'celebration-spark',
    name: 'Celebration Spark',
    category: 'happy',
    genre: 'Festive Party Groove',
    mood: 'Joyful • Energetic',
    bpm: 122,
    duration: 16,
    accentGradient: 'from-amber-500/30 to-pink-500/25',
  },

  // Chill & Lo-Fi
  {
    id: 'chill-lofi',
    name: 'Midnight Lo-Fi',
    category: 'chill',
    genre: 'Warm Vinyl Chill',
    mood: 'Cozy • Relaxed',
    bpm: 84,
    duration: 18,
    accentGradient: 'from-violet-500/25 to-cyan-500/20',
  },
  {
    id: 'ocean-breeze',
    name: 'Ocean Breeze',
    category: 'chill',
    genre: 'Tropical Kalimba Chill',
    mood: 'Breezy • Peaceful',
    bpm: 92,
    duration: 18,
    accentGradient: 'from-teal-500/25 to-sky-500/20',
  },

  // Cinematic & Epic
  {
    id: 'cinematic-rise',
    name: 'Cinematic Horizon',
    category: 'cinematic',
    genre: 'Epic Orchestral Ambient',
    mood: 'Grand • Dramatic',
    bpm: 90,
    duration: 20,
    accentGradient: 'from-red-500/25 to-amber-500/20',
  },
  {
    id: 'hero-awakening',
    name: 'Heroic Dawn',
    category: 'cinematic',
    genre: 'Action Trailer Score',
    mood: 'Bold • Powerful',
    bpm: 108,
    duration: 18,
    accentGradient: 'from-orange-500/30 to-red-500/25',
  },

  // Upbeat & Vlog
  {
    id: 'upbeat-vlog',
    name: 'Neon Creator Vlog',
    category: 'upbeat',
    genre: 'Upbeat Future Pop',
    mood: 'Catchy • Trendy',
    bpm: 124,
    duration: 16,
    accentGradient: 'from-cyan-500/30 to-violet-500/25',
  },
  {
    id: 'cyber-pulse',
    name: 'Cyberpunk Pulse',
    category: 'upbeat',
    genre: 'Electronic Synthwave',
    mood: 'Futuristic • Cool',
    bpm: 118,
    duration: 16,
    accentGradient: 'from-purple-500/30 to-fuchsia-500/25',
  },
  {
    id: 'wanderlust-beat',
    name: 'Wanderlust Beat',
    category: 'upbeat',
    genre: 'Travel Lifestyle',
    mood: 'Fun • Adventure',
    bpm: 114,
    duration: 16,
    accentGradient: 'from-emerald-500/25 to-teal-500/25',
  },

  // Calm & Devotional
  {
    id: 'sacred-dawn',
    name: 'Peaceful Sanctuary',
    category: 'calm',
    genre: 'Meditative Flute & Pad',
    mood: 'Serene • Spiritual',
    bpm: 64,
    duration: 20,
    accentGradient: 'from-amber-400/25 to-teal-500/20',
  },
  {
    id: 'deep-focus',
    name: 'Cosmic Flow',
    category: 'calm',
    genre: 'Ambient Study Space',
    mood: 'Calm • Floating',
    bpm: 70,
    duration: 20,
    accentGradient: 'from-blue-500/25 to-indigo-500/25',
  },
];

export const BUILTIN_SFX_PRESETS: { id: string; name: string; duration: number }[] = [
  { id: 'whoosh', name: 'Transition Whoosh', duration: 0.8 },
  { id: 'pop', name: 'Sticker Pop', duration: 0.35 },
  { id: 'sparkle', name: 'Magic Sparkle', duration: 1.2 },
  { id: 'shutter', name: 'Camera Shutter', duration: 0.3 },
  { id: 'heartbeat', name: 'Romantic Heartbeat', duration: 1.4 },
  { id: 'chime', name: 'Warm Bell Chime', duration: 1.5 },
  { id: 'cinematic-boom', name: 'Cinematic Impact', duration: 1.6 },
];

type InstrumentStyle =
  | 'piano-strings'
  | 'romantic-piano'
  | 'rhodes-pad'
  | 'acoustic-harp'
  | 'synthwave'
  | 'epic-brass'
  | 'flute-sanctuary'
  | 'marimba-pop';

type DrumStyle = 'none' | 'soft-pulse' | 'lofi-boom' | 'pop-groove' | 'epic-taiko' | 'synth-beat';

interface MusicalProfile {
  chords: number[][]; // 4 bars x chord voicings (Hz)
  melodyOffsets: number[]; // step multipliers relative to chord root
  instrument: InstrumentStyle;
  drums: DrumStyle;
  reverbMix: number;
}

const MUSICAL_PROFILES: Record<string, MusicalProfile> = {
  'golden-horizon': {
    // Cmaj9 -> G/B -> Am7 -> Fmaj7 (inspiring uplifting progression)
    chords: [
      [261.63, 329.63, 392.0, 587.33],
      [246.94, 293.66, 392.0, 587.33],
      [220.0, 261.63, 329.63, 523.25],
      [174.61, 261.63, 329.63, 440.0],
    ],
    melodyOffsets: [2, 2.5, 3, 2.5, 2, 1.5, 2, 3],
    instrument: 'piano-strings',
    drums: 'soft-pulse',
    reverbMix: 0.42,
  },
  'rise-above': {
    // Dm -> Bb -> F -> C (motivational anthem)
    chords: [
      [146.83, 220.0, 293.66, 349.23],
      [116.54, 233.08, 293.66, 349.23],
      [174.61, 261.63, 349.23, 440.0],
      [130.81, 261.63, 329.63, 392.0],
    ],
    melodyOffsets: [2, 3, 2.5, 2, 3, 4, 3, 2.5],
    instrument: 'piano-strings',
    drums: 'pop-groove',
    reverbMix: 0.35,
  },
  'morning-victory': {
    // G -> D -> Em7 -> C
    chords: [
      [196.0, 293.66, 392.0, 493.88],
      [146.83, 220.0, 293.66, 369.99],
      [164.81, 246.94, 329.63, 392.0],
      [130.81, 261.63, 329.63, 392.0],
    ],
    melodyOffsets: [2, 2.25, 2.5, 3, 2.5, 2, 2.25, 2.5],
    instrument: 'acoustic-harp',
    drums: 'soft-pulse',
    reverbMix: 0.38,
  },
  'eternal-hearts': {
    // Fmaj7 -> C/E -> Dm7 -> Bbmaj7 (warm heartfelt ballad)
    chords: [
      [174.61, 261.63, 329.63, 440.0],
      [164.81, 261.63, 329.63, 392.0],
      [146.83, 220.0, 293.66, 349.23],
      [116.54, 233.08, 293.66, 349.23],
    ],
    melodyOffsets: [2, 2.5, 3, 2.5, 3, 3.33, 3, 2.5],
    instrument: 'romantic-piano',
    drums: 'none',
    reverbMix: 0.52,
  },
  'moonlight-serenade': {
    // EbMaj7 -> Cm9 -> AbMaj7 -> Bb6 (dreamy waltz-feel romance)
    chords: [
      [155.56, 233.08, 311.13, 392.0],
      [130.81, 233.08, 293.66, 392.0],
      [207.65, 261.63, 311.13, 392.0],
      [233.08, 293.66, 349.23, 392.0],
    ],
    melodyOffsets: [2, 2.5, 3, 2.25, 2.5, 2, 1.5, 2],
    instrument: 'rhodes-pad',
    drums: 'none',
    reverbMix: 0.5,
  },
  'first-bloom': {
    // Dmaj7 -> Bm7 -> Gmaj7 -> A6
    chords: [
      [146.83, 220.0, 277.18, 369.99],
      [123.47, 220.0, 293.66, 369.99],
      [196.0, 246.94, 293.66, 369.99],
      [220.0, 277.18, 329.63, 369.99],
    ],
    melodyOffsets: [2, 2.5, 3, 4, 3, 2.5, 2.25, 2],
    instrument: 'acoustic-harp',
    drums: 'none',
    reverbMix: 0.48,
  },
  'quiet-memories': {
    // Am9 -> Fmaj7 -> Cmaj7 -> G6
    chords: [
      [220.0, 261.63, 329.63, 493.88],
      [174.61, 261.63, 329.63, 440.0],
      [130.81, 261.63, 329.63, 493.88],
      [196.0, 246.94, 293.66, 392.0],
    ],
    melodyOffsets: [2, 1.5, 2, 2.25, 2, 1.5, 1.25, 1.5],
    instrument: 'romantic-piano',
    drums: 'none',
    reverbMix: 0.55,
  },
  'nostalgic-rain': {
    // Em9 -> Cmaj7 -> Gmaj7 -> Dadd9
    chords: [
      [164.81, 246.94, 293.66, 369.99],
      [130.81, 246.94, 329.63, 392.0],
      [196.0, 246.94, 293.66, 369.99],
      [146.83, 220.0, 329.63, 369.99],
    ],
    melodyOffsets: [2, 2.5, 2, 1.5, 2, 3, 2.5, 2],
    instrument: 'rhodes-pad',
    drums: 'none',
    reverbMix: 0.52,
  },
  'sunny-daydreams': {
    // C -> F -> Am -> G
    chords: [
      [261.63, 329.63, 392.0, 523.25],
      [174.61, 261.63, 349.23, 440.0],
      [220.0, 261.63, 329.63, 440.0],
      [196.0, 246.94, 293.66, 392.0],
    ],
    melodyOffsets: [2, 2.5, 3, 2.5, 3, 4, 3, 2],
    instrument: 'marimba-pop',
    drums: 'pop-groove',
    reverbMix: 0.28,
  },
  'celebration-spark': {
    // G -> C -> D -> G
    chords: [
      [196.0, 246.94, 293.66, 392.0],
      [261.63, 329.63, 392.0, 523.25],
      [146.83, 220.0, 293.66, 369.99],
      [196.0, 293.66, 392.0, 493.88],
    ],
    melodyOffsets: [2, 3, 2.5, 3, 4, 3, 2.5, 3],
    instrument: 'marimba-pop',
    drums: 'pop-groove',
    reverbMix: 0.25,
  },
  'chill-lofi': {
    // Cmaj7 -> Am7 -> Dm9 -> G13
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [146.83, 261.63, 329.63, 349.23],
      [196.0, 293.66, 329.63, 349.23],
    ],
    melodyOffsets: [1.5, 2, 2.5, 2, 1.5, 1.875, 2, 1.5],
    instrument: 'rhodes-pad',
    drums: 'lofi-boom',
    reverbMix: 0.36,
  },
  'ocean-breeze': {
    // Fmaj7 -> G6 -> Em7 -> Am7
    chords: [
      [174.61, 261.63, 329.63, 440.0],
      [196.0, 293.66, 329.63, 440.0],
      [164.81, 246.94, 293.66, 392.0],
      [220.0, 261.63, 329.63, 392.0],
    ],
    melodyOffsets: [2, 2.5, 3, 2, 2.5, 3, 2.5, 2],
    instrument: 'marimba-pop',
    drums: 'soft-pulse',
    reverbMix: 0.4,
  },
  'cinematic-rise': {
    // Cm -> Ab -> Eb -> Bb
    chords: [
      [130.81, 196.0, 261.63, 311.13],
      [103.83, 207.65, 261.63, 311.13],
      [155.56, 233.08, 311.13, 392.0],
      [116.54, 233.08, 293.66, 349.23],
    ],
    melodyOffsets: [2, 2, 3, 3, 2.5, 2.5, 2, 2],
    instrument: 'epic-brass',
    drums: 'epic-taiko',
    reverbMix: 0.5,
  },
  'hero-awakening': {
    // Dm -> C -> Bb -> A7sus4
    chords: [
      [146.83, 220.0, 293.66, 440.0],
      [130.81, 196.0, 261.63, 392.0],
      [116.54, 174.61, 233.08, 349.23],
      [110.0, 164.81, 220.0, 329.63],
    ],
    melodyOffsets: [2, 3, 2, 3, 4, 3, 2.5, 3],
    instrument: 'epic-brass',
    drums: 'epic-taiko',
    reverbMix: 0.45,
  },
  'upbeat-vlog': {
    // Am -> F -> C -> G
    chords: [
      [220.0, 261.63, 329.63, 440.0],
      [174.61, 261.63, 349.23, 440.0],
      [261.63, 329.63, 392.0, 523.25],
      [196.0, 246.94, 293.66, 392.0],
    ],
    melodyOffsets: [2, 3, 2.5, 2, 3, 3.5, 3, 2],
    instrument: 'synthwave',
    drums: 'pop-groove',
    reverbMix: 0.26,
  },
  'cyber-pulse': {
    // Em -> C -> D -> Bm
    chords: [
      [164.81, 246.94, 329.63, 392.0],
      [130.81, 196.0, 261.63, 329.63],
      [146.83, 220.0, 293.66, 369.99],
      [123.47, 185.0, 246.94, 369.99],
    ],
    melodyOffsets: [2, 1.5, 2, 3, 2, 1.5, 2.5, 3],
    instrument: 'synthwave',
    drums: 'synth-beat',
    reverbMix: 0.3,
  },
  'wanderlust-beat': {
    // D -> A -> Bm -> G
    chords: [
      [146.83, 220.0, 293.66, 369.99],
      [220.0, 277.18, 329.63, 440.0],
      [123.47, 220.0, 293.66, 369.99],
      [196.0, 246.94, 293.66, 392.0],
    ],
    melodyOffsets: [2, 2.5, 3, 2, 3, 2.5, 2, 2.5],
    instrument: 'marimba-pop',
    drums: 'pop-groove',
    reverbMix: 0.32,
  },
  'sacred-dawn': {
    // Pentatonic C-G-D-G open drone + flute lead
    chords: [
      [130.81, 196.0, 261.63, 392.0],
      [146.83, 220.0, 293.66, 440.0],
      [196.0, 293.66, 392.0, 440.0],
      [130.81, 196.0, 293.66, 392.0],
    ],
    melodyOffsets: [2, 2.25, 2.5, 3, 3.33, 3, 2.5, 2],
    instrument: 'flute-sanctuary',
    drums: 'none',
    reverbMix: 0.56,
  },
  'deep-focus': {
    // Am7 -> Em7 -> Fmaj7 -> G6
    chords: [
      [220.0, 261.63, 329.63, 392.0],
      [164.81, 246.94, 329.63, 392.0],
      [174.61, 261.63, 329.63, 440.0],
      [196.0, 246.94, 293.66, 329.63],
    ],
    melodyOffsets: [2, 2.5, 2, 1.5, 2, 2.5, 3, 2],
    instrument: 'rhodes-pad',
    drums: 'none',
    reverbMix: 0.5,
  },
};

const generatedMusicCache = new Map<string, { url: string; blob: Blob; duration: number }>();

function deterministicNoise(idx: number): number {
  const x = Math.sin(idx * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

/**
 * Synthesizes clean, royalty-free stereo background music & SFX locally via OfflineAudioContext
 * with rich multi-voice instrument timbres, expressive chord voicings, and stereo spatial delay.
 */
export async function generateBuiltInAudioTrack(
  presetId: string
): Promise<{ url: string; blob: Blob; duration: number }> {
  const cached = generatedMusicCache.get(presetId);
  if (cached) return cached;

  const musicMeta = BUILTIN_MUSIC_PRESETS.find((m) => m.id === presetId);
  const sfxMeta = BUILTIN_SFX_PRESETS.find((s) => s.id === presetId);
  const duration = musicMeta?.duration ?? sfxMeta?.duration ?? 8;
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, Math.floor(sr * duration), sr);
  const buf = ctx.createBuffer(2, Math.floor(sr * duration), sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);

  if (sfxMeta) {
    for (let i = 0; i < L.length; i++) {
      const t = i / sr;
      let sL = 0;
      let sR = 0;
      if (presetId === 'whoosh') {
        const env = Math.sin((t / duration) * Math.PI);
        const sweep = deterministicNoise(i) * env * 0.42 * Math.sin(2 * Math.PI * (220 + t * 480) * t);
        sL = sweep;
        sR = sweep * 0.9;
      } else if (presetId === 'pop') {
        const env = Math.exp(-t * 24);
        sL = sR = Math.sin(2 * Math.PI * (340 + t * 920) * t) * env * 0.72;
      } else if (presetId === 'sparkle') {
        const env = Math.exp(-t * 3.1);
        sL =
          (Math.sin(2 * Math.PI * 1046.5 * t) +
            Math.sin(2 * Math.PI * 1318.5 * t) +
            Math.sin(2 * Math.PI * 1567.98 * t)) *
          0.22 *
          env;
        sR =
          (Math.sin(2 * Math.PI * 1049.0 * t) +
            Math.sin(2 * Math.PI * 1321.0 * t) +
            Math.sin(2 * Math.PI * 1570.0 * t)) *
          0.22 *
          env;
      } else if (presetId === 'heartbeat') {
        const beat1 = t < 0.25 ? Math.exp(-t * 20) * Math.sin(2 * Math.PI * 58 * t) : 0;
        const t2 = t - 0.34;
        const beat2 = t2 > 0 ? Math.exp(-t2 * 16) * Math.sin(2 * Math.PI * 52 * t2) * 0.8 : 0;
        sL = sR = (beat1 + beat2) * 0.78;
      } else if (presetId === 'chime') {
        const env = Math.exp(-t * 2.4);
        sL =
          (Math.sin(2 * Math.PI * 880 * t) * 0.4 +
            Math.sin(2 * Math.PI * 1318.5 * t) * 0.28 +
            Math.sin(2 * Math.PI * 1760 * t) * 0.16) *
          env;
        sR =
          (Math.sin(2 * Math.PI * 882 * t) * 0.4 +
            Math.sin(2 * Math.PI * 1316 * t) * 0.28 +
            Math.sin(2 * Math.PI * 1764 * t) * 0.16) *
          env;
      } else if (presetId === 'cinematic-boom') {
        const env = Math.exp(-t * 2.1);
        const sub = Math.sin(2 * Math.PI * (42 + 48 * Math.exp(-t * 7)) * t) * env * 0.72;
        const air = deterministicNoise(i) * Math.exp(-t * 5) * 0.25;
        sL = sub + air;
        sR = sub - air * 0.6;
      } else {
        const env = Math.exp(-t * 36);
        sL = sR = deterministicNoise(i) * env * 0.58;
      }
      L[i] = Math.max(-0.95, Math.min(0.95, sL));
      R[i] = Math.max(-0.95, Math.min(0.95, sR));
    }
  } else {
    const profile: MusicalProfile = MUSICAL_PROFILES[presetId] ?? MUSICAL_PROFILES['golden-horizon'];
    const bpm = musicMeta?.bpm ?? 96;
    const beatSec = 60 / bpm;
    const barSec = beatSec * 4;
    const stepSec = beatSec * 0.5; // 8th-note grid

    // Allocate dry stereo buffers before spatial stereo delay pass
    const dryL = new Float32Array(L.length);
    const dryR = new Float32Array(R.length);

    for (let i = 0; i < L.length; i++) {
      const t = i / sr;
      const barIdx = Math.floor(t / barSec) % profile.chords.length;
      const barAge = t % barSec;
      const chord = profile.chords[barIdx];
      const root = chord[0];

      const beatPhase = (t % beatSec) / beatSec;
      const beatAge = t % beatSec;
      const stepIdx = Math.floor(t / stepSec);
      const stepAge = t % stepSec;

      // 1. Warm string / synth pad backing chord (smooth swell per bar)
      const barFade = Math.min(1, barAge * 4.5) * Math.min(1, (barSec - barAge) * 5 + 0.35);
      let padL = 0;
      let padR = 0;
      for (let c = 0; c < chord.length; c++) {
        const f = chord[c];
        const det = 1 + (c % 2 === 0 ? 0.0022 : -0.0022);
        const w = c === 0 ? 0.11 : 0.075;
        padL += Math.sin(2 * Math.PI * f * t) * w;
        padR += Math.sin(2 * Math.PI * f * det * t) * w;
      }
      padL *= barFade;
      padR *= barFade;

      // 2. Arpeggiated chord / piano / pluck layer
      let instL = 0;
      let instR = 0;
      const noteFreq = chord[stepIdx % chord.length];
      const melFreq = root * profile.melodyOffsets[stepIdx % profile.melodyOffsets.length];

      if (profile.instrument === 'romantic-piano' || profile.instrument === 'piano-strings') {
        const decay = profile.instrument === 'romantic-piano' ? 3.2 : 4.2;
        const pEnv = (1 - Math.exp(-stepAge * 140)) * Math.exp(-stepAge * decay);
        const hammer =
          (Math.sin(2 * Math.PI * noteFreq * t) * 0.62 +
            Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.24 * Math.exp(-stepAge * 7) +
            Math.sin(2 * Math.PI * noteFreq * 3 * t) * 0.08 * Math.exp(-stepAge * 14)) *
          pEnv;

        // Expressive top melody every quarter note
        const qAge = t % beatSec;
        const qIdx = Math.floor(t / beatSec);
        const qMel = root * profile.melodyOffsets[qIdx % profile.melodyOffsets.length];
        const qEnv = (1 - Math.exp(-qAge * 110)) * Math.exp(-qAge * 2.2);
        const melTone =
          (Math.sin(2 * Math.PI * qMel * t) * 0.72 +
            Math.sin(2 * Math.PI * qMel * 2 * t) * 0.22 * Math.exp(-qAge * 6)) *
          qEnv *
          0.18;

        instL = hammer * 0.19 + melTone * 0.9;
        instR = hammer * 0.17 + melTone * 1.05;
      } else if (profile.instrument === 'rhodes-pad') {
        const bellEnv = (1 - Math.exp(-stepAge * 90)) * Math.exp(-stepAge * 3.8);
        const tine =
          (Math.sin(2 * Math.PI * noteFreq * t) * 0.7 +
            Math.sin(2 * Math.PI * noteFreq * 4 * t) * 0.12 * Math.exp(-stepAge * 18)) *
          bellEnv *
          0.18;
        const tremolo = 0.85 + 0.15 * Math.sin(2 * Math.PI * 3.2 * t);
        instL = tine * tremolo;
        instR = tine * (1.7 - tremolo);
      } else if (profile.instrument === 'acoustic-harp') {
        const pluckEnv = (1 - Math.exp(-stepAge * 180)) * Math.exp(-stepAge * 5.2);
        const harp =
          (Math.sin(2 * Math.PI * noteFreq * t) * 0.65 +
            Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.25 * Math.exp(-stepAge * 9) +
            Math.sin(2 * Math.PI * noteFreq * 3 * t) * 0.1 * Math.exp(-stepAge * 16)) *
          pluckEnv *
          0.22;
        instL = harp * (stepIdx % 2 === 0 ? 1.05 : 0.82);
        instR = harp * (stepIdx % 2 === 0 ? 0.82 : 1.05);
      } else if (profile.instrument === 'flute-sanctuary') {
        const qAge = t % (beatSec * 2);
        const qIdx = Math.floor(t / (beatSec * 2));
        const fLead = root * profile.melodyOffsets[qIdx % profile.melodyOffsets.length];
        const vibrato = 1 + 0.0045 * Math.sin(2 * Math.PI * 5.0 * t);
        const breathEnv = (1 - Math.exp(-qAge * 5.5)) * Math.exp(-qAge * 0.85);
        const flute =
          (Math.sin(2 * Math.PI * fLead * vibrato * t) * 0.76 +
            Math.sin(2 * Math.PI * fLead * 2 * vibrato * t) * 0.16) *
          breathEnv *
          0.22;
        // Subtle temple shimmer on bar downbeat
        const bell = Math.sin(2 * Math.PI * chord[3] * 2 * t) * Math.exp(-barAge * 2.2) * 0.06;
        instL = flute * 0.95 + bell;
        instR = flute * 1.05 + bell * 0.85;
      } else if (profile.instrument === 'marimba-pop') {
        const mEnv = (1 - Math.exp(-stepAge * 220)) * Math.exp(-stepAge * 8.5);
        const marimba =
          (Math.sin(2 * Math.PI * melFreq * t) * 0.78 +
            Math.sin(2 * Math.PI * melFreq * 4 * t) * 0.14 * Math.exp(-stepAge * 26)) *
          mEnv *
          0.21;
        instL = marimba * 1.05;
        instR = marimba * 0.9;
      } else if (profile.instrument === 'epic-brass') {
        const swell = Math.min(1, barAge * 1.8) * Math.exp(-barAge * 0.35);
        const brass =
          (Math.sin(2 * Math.PI * root * t) * 0.45 +
            Math.sin(2 * Math.PI * root * 1.5 * t) * 0.3 +
            Math.sin(2 * Math.PI * root * 2 * t) * 0.18 +
            Math.sin(2 * Math.PI * root * 3 * t) * 0.07) *
          swell *
          0.22;
        const ostEnv = Math.exp(-stepAge * 7.5);
        const ost = Math.sin(2 * Math.PI * noteFreq * t) * ostEnv * 0.11;
        instL = brass + ost * 0.9;
        instR = brass * 0.95 + ost * 1.08;
      } else {
        // synthwave / pop synth
        const sEnv = (1 - Math.exp(-stepAge * 150)) * Math.exp(-stepAge * 6.5);
        const arp =
          (Math.sin(2 * Math.PI * melFreq * t) * 0.6 +
            Math.sin(2 * Math.PI * melFreq * 2 * t) * 0.25) *
          sEnv *
          0.16;
        const bass = Math.sin(2 * Math.PI * (root * 0.5) * t) * (1 - 0.35 * beatPhase) * 0.17;
        instL = bass + arp * 1.1;
        instR = bass + arp * 0.78;
      }

      // 3. Soft musical percussion layer (only when enabled)
      let drum = 0;
      if (profile.drums === 'soft-pulse') {
        const kick = Math.sin(2 * Math.PI * (48 + 38 * Math.exp(-beatAge * 26)) * beatAge) * Math.exp(-beatAge * 12) * 0.18;
        const shaker = beatPhase > 0.48 && beatPhase < 0.62 ? deterministicNoise(i) * Math.exp(-(beatPhase - 0.5) * 40) * 0.04 : 0;
        drum = kick + shaker;
      } else if (profile.drums === 'lofi-boom') {
        const kick =
          beatIdxHalfCheck(t, beatSec)
            ? Math.sin(2 * Math.PI * (46 + 44 * Math.exp(-beatAge * 22)) * beatAge) * Math.exp(-beatAge * 11) * 0.26
            : 0;
        const snareHit = Math.floor(t / beatSec) % 2 === 1 ? deterministicNoise(i) * Math.exp(-beatAge * 22) * 0.09 : 0;
        drum = kick + snareHit;
      } else if (profile.drums === 'pop-groove' || profile.drums === 'synth-beat') {
        const kick = Math.sin(2 * Math.PI * (50 + 55 * Math.exp(-beatAge * 28)) * beatAge) * Math.exp(-beatAge * 13) * 0.28;
        const hat = deterministicNoise(i) * Math.exp(-stepAge * 34) * 0.045;
        const clap = Math.floor(t / beatSec) % 2 === 1 ? deterministicNoise(i + 7) * Math.exp(-beatAge * 18) * 0.1 : 0;
        drum = kick + hat + clap;
      } else if (profile.drums === 'epic-taiko') {
        const taiko =
          Math.floor(t / beatSec) % 2 === 0
            ? Math.sin(2 * Math.PI * (42 + 45 * Math.exp(-beatAge * 16)) * beatAge) * Math.exp(-beatAge * 6.5) * 0.34
            : 0;
        drum = taiko;
      }

      const loopEdge = Math.min(1, t * 18) * Math.min(1, (duration - t) * 18);
      dryL[i] = (padL + instL + drum) * loopEdge;
      dryR[i] = (padR + instR + drum) * loopEdge;
    }

    // Stereo Spatial Delay / Reverb Pass for lush warmth
    const d1 = Math.floor(0.11 * sr);
    const d2 = Math.floor(0.23 * sr);
    const d3 = Math.floor(0.37 * sr);
    const rev = profile.reverbMix;

    for (let i = 0; i < L.length; i++) {
      const wetL =
        (i >= d1 ? dryR[i - d1] * 0.42 : 0) +
        (i >= d2 ? dryL[i - d2] * 0.28 : 0) +
        (i >= d3 ? dryR[i - d3] * 0.16 : 0);
      const wetR =
        (i >= d1 ? dryL[i - d1] * 0.42 : 0) +
        (i >= d2 ? dryR[i - d2] * 0.28 : 0) +
        (i >= d3 ? dryL[i - d3] * 0.16 : 0);

      L[i] = Math.max(-0.95, Math.min(0.95, dryL[i] + wetL * rev));
      R[i] = Math.max(-0.95, Math.min(0.95, dryR[i] + wetR * rev));
    }
  }

  const blob = encodeWavBlob(buf);
  const result = { url: URL.createObjectURL(blob), blob, duration };
  generatedMusicCache.set(presetId, result);
  return result;
}

function beatIdxHalfCheck(t: number, beatSec: number): boolean {
  const b = Math.floor(t / beatSec) % 4;
  return b === 0 || b === 2;
}

/**
 * Live audio mixer used during camera / virtual background recording so a selected
 * background music track can be mixed seamlessly with microphone audio in real time.
 */
export class LiveMusicMixer {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private monitorGain: GainNode | null = null;

  async createMixedStream(
    micStream: MediaStream | null,
    musicUrl: string,
    musicVolume = 0.35,
    monitorSpeakers = false
  ): Promise<MediaStream> {
    this.stop();
    const ctx = new AudioContext();
    this.ctx = ctx;
    const dest = ctx.createMediaStreamDestination();

    if (micStream && micStream.getAudioTracks().some((t) => t.readyState === 'live')) {
      const micSrc = ctx.createMediaStreamSource(micStream);
      const micGain = ctx.createGain();
      micGain.gain.value = 1.0;
      micSrc.connect(micGain).connect(dest);
    }

    const res = await fetch(musicUrl);
    const decoded = await ctx.decodeAudioData(await res.arrayBuffer());
    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.loop = true;

    const mGain = ctx.createGain();
    mGain.gain.value = Math.max(0, Math.min(1, musicVolume));

    const monGain = ctx.createGain();
    monGain.gain.value = monitorSpeakers ? 0.85 : 0;

    src.connect(mGain);
    mGain.connect(dest);
    mGain.connect(monGain).connect(ctx.destination);

    await ctx.resume();
    src.start(0);

    this.source = src;
    this.musicGain = mGain;
    this.monitorGain = monGain;
    return dest.stream;
  }

  setVolume(volume: number) {
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)), this.ctx.currentTime, 0.04);
    }
  }

  setMonitor(enabled: boolean) {
    if (this.monitorGain && this.ctx) {
      this.monitorGain.gain.setTargetAtTime(enabled ? 0.85 : 0, this.ctx.currentTime, 0.04);
    }
  }

  stop() {
    try {
      this.source?.stop();
    } catch {
      // ignore if already stopped
    }
    this.source?.disconnect();
    this.musicGain?.disconnect();
    this.monitorGain?.disconnect();
    this.ctx?.close().catch(() => {});
    this.source = null;
    this.musicGain = null;
    this.monitorGain = null;
    this.ctx = null;
  }
}

import { encodeWavBlob } from '@/noise-removal/aiNoiseRemover';
import { CoverMotif } from '@/audio/historicalCoverArt';

export type MusicCategory =
  | 'historical'
  | 'inspiring'
  | 'love'
  | 'emotional'
  | 'happy'
  | 'chill'
  | 'cinematic'
  | 'upbeat'
  | 'calm';

export type HistoricalSubcategory =
  | 'indian-historical'
  | 'mythological-epic'
  | 'world-historical';

export type MusicLanguage = 'Telugu' | 'Hindi' | 'Tamil' | 'English';

export const HISTORICAL_SUBCATEGORIES: { id: HistoricalSubcategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All Historical' },
  { id: 'indian-historical', label: 'Indian Historical' },
  { id: 'mythological-epic', label: 'Mythological & Epic' },
  { id: 'world-historical', label: 'World Historical' },
];

export const HISTORICAL_STYLES: string[] = [
  'All Styles',
  'Royal Entry',
  'Warrior Entry',
  'Battle Preparation',
  'Battle Music',
  'Emotional Historical Storytelling',
  'Heroic Victory',
  'Kingdom Celebration',
  'Royal Palace Atmosphere',
  'Ancient Mystery',
  'Spiritual and Divine',
  'Slow Cinematic Historical Music',
];

export const MUSIC_LANGUAGES: ('All' | MusicLanguage)[] = [
  'All',
  'Telugu',
  'Hindi',
  'Tamil',
  'English',
];

export const MUSIC_CATEGORIES: { id: MusicCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All Music' },
  { id: 'historical', label: 'Historical & Epic' },
  { id: 'inspiring', label: 'Inspiring' },
  { id: 'love', label: 'Love' },
  { id: 'emotional', label: 'Emotional' },
  { id: 'happy', label: 'Happy' },
  { id: 'chill', label: 'Chill & Lo-Fi' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'upbeat', label: 'Upbeat & Vlog' },
  { id: 'calm', label: 'Calm & Devotional' },
];

export const HISTORICAL_COPYRIGHT_NOTICE =
  'Original AI-Synthesized • Royalty-Free Score (Inspired-by musical style only; no copyrighted movie audio)';

export interface BuiltInMusicPreset {
  id: string;
  name: string;
  category: MusicCategory;
  subcategory?: HistoricalSubcategory;
  style?: string;
  languages?: MusicLanguage[];
  instruments?: string[];
  coverMotif?: CoverMotif;
  coverColors?: [string, string];
  genre: string;
  mood: string;
  bpm: number;
  duration: number;
  accentGradient: string;
}

export const BUILTIN_MUSIC_PRESETS: BuiltInMusicPreset[] = [
  // =========================================================
  // HISTORICAL & EPIC MUSIC — INDIAN HISTORICAL MUSIC (8)
  // =========================================================
  {
    id: 'shivaji-maharaj-theme',
    name: 'Chatrapathi Shivaji Maharaj Theme',
    category: 'historical',
    subcategory: 'indian-historical',
    style: 'Warrior Entry',
    languages: ['Hindi', 'Telugu', 'Tamil', 'English'],
    instruments: ['Dhol & Nagara', 'Shankh Horn', 'War Brass'],
    coverMotif: 'fort',
    coverColors: ['#ea580c', '#7c2d12'],
    genre: 'Maratha Royal Anthem',
    mood: 'Warrior Pride • Heroic',
    bpm: 104,
    duration: 22,
    accentGradient: 'from-orange-600/35 to-amber-500/20',
  },
  {
    id: 'maratha-warrior-theme',
    name: 'Maratha Warrior Theme',
    category: 'historical',
    subcategory: 'indian-historical',
    style: 'Battle Preparation',
    languages: ['Hindi', 'Telugu'],
    instruments: ['Dhol-Tasha', 'Nagara Drums', 'Epic Strings'],
    coverMotif: 'warrior',
    coverColors: ['#f97316', '#991b1b'],
    genre: 'Cavalry War Drums & Brass',
    mood: 'Fierce • Unstoppable',
    bpm: 116,
    duration: 20,
    accentGradient: 'from-red-600/30 to-orange-500/20',
  },
  {
    id: 'baahubali-royal-kingdom',
    name: 'Baahubali-Inspired Royal Kingdom Music',
    category: 'historical',
    subcategory: 'indian-historical',
    style: 'Royal Entry',
    languages: ['Telugu', 'Hindi', 'Tamil'],
    instruments: ['Royal Brass', 'Grand Choir', 'Heavy Nagara'],
    coverMotif: 'crown',
    coverColors: ['#f59e0b', '#78350f'],
    genre: 'Grand Kingdom Fanfare',
    mood: 'Majestic • Royal Entry',
    bpm: 94,
    duration: 22,
    accentGradient: 'from-amber-500/35 to-yellow-600/20',
  },
  {
    id: 'rrr-warrior-music',
    name: 'RRR-Inspired Warrior Music',
    category: 'historical',
    subcategory: 'indian-historical',
    style: 'Battle Music',
    languages: ['Telugu', 'Hindi', 'Tamil', 'English'],
    instruments: ['Dhol', 'War Taiko', 'Strings & Brass'],
    coverMotif: 'warrior',
    coverColors: ['#dc2626', '#92400e'],
    genre: 'Revolutionary Action Score',
    mood: 'Thunderous • Intense',
    bpm: 122,
    duration: 20,
    accentGradient: 'from-rose-600/35 to-amber-600/20',
  },
  {
    id: 'ponniyin-selvan-chola',
    name: 'Ponniyin Selvan-Inspired Chola Kingdom Music',
    category: 'historical',
    subcategory: 'indian-historical',
    style: 'Royal Palace Atmosphere',
    languages: ['Tamil', 'Telugu', 'Hindi'],
    instruments: ['Temple Bells', 'Veena', 'Chola Percussion'],
    coverMotif: 'temple',
    coverColors: ['#d97706', '#1e3a8a'],
    genre: 'Southern Empire Score',
    mood: 'Regal • Maritime Grandeur',
    bpm: 88,
    duration: 22,
    accentGradient: 'from-amber-500/30 to-indigo-600/25',
  },
  {
    id: 'jodhaa-akbar-royal',
    name: 'Jodhaa Akbar-Inspired Royal Music',
    category: 'historical',
    subcategory: 'indian-historical',
    style: 'Royal Entry',
    languages: ['Hindi', 'Telugu'],
    instruments: ['Royal Strings', 'Shehnai-Flute', 'Tanpura'],
    coverMotif: 'crown',
    coverColors: ['#b45309', '#581c87'],
    genre: 'Imperial Court Symphony',
    mood: 'Noble • Ornate',
    bpm: 82,
    duration: 22,
    accentGradient: 'from-yellow-600/30 to-purple-700/25',
  },
  {
    id: 'padmaavat-historical',
    name: 'Padmaavat-Inspired Historical Music',
    category: 'historical',
    subcategory: 'indian-historical',
    style: 'Slow Cinematic Historical Music',
    languages: ['Hindi', 'Telugu'],
    instruments: ['Deep Rajasthan Dhol', 'Veena', 'Choir'],
    coverMotif: 'fort',
    coverColors: ['#c2410c', '#450a0a'],
    genre: 'Rajputana Epic Score',
    mood: 'Deep • Ceremonial',
    bpm: 78,
    duration: 22,
    accentGradient: 'from-orange-700/30 to-rose-900/30',
  },
  {
    id: 'maharana-pratap-warrior',
    name: 'Maharana Pratap-Inspired Warrior Music',
    category: 'historical',
    subcategory: 'indian-historical',
    style: 'Heroic Victory',
    languages: ['Hindi', 'Telugu'],
    instruments: ['Shankh', 'Nagara', 'Heroic Brass'],
    coverMotif: 'fort',
    coverColors: ['#f59e0b', '#9a3412'],
    genre: 'Mewar Valor Theme',
    mood: 'Courageous • Triumphant',
    bpm: 108,
    duration: 20,
    accentGradient: 'from-amber-600/35 to-red-700/25',
  },

  // =========================================================
  // HISTORICAL & EPIC MUSIC — MYTHOLOGICAL & EPIC MUSIC (8)
  // =========================================================
  {
    id: 'karna-theme',
    name: 'Karna Theme',
    category: 'historical',
    subcategory: 'mythological-epic',
    style: 'Emotional Historical Storytelling',
    languages: ['Telugu', 'Hindi', 'Tamil'],
    instruments: ['Heroic Strings', 'Veena', 'Dhol & Horn'],
    coverMotif: 'chariot',
    coverColors: ['#f59e0b', '#7f1d1d'],
    genre: 'Tragic Heroic Saga',
    mood: 'Soulful • Noble Warrior',
    bpm: 80,
    duration: 22,
    accentGradient: 'from-amber-500/35 to-rose-700/25',
  },
  {
    id: 'mahabharata-epic-theme',
    name: 'Mahabharata Epic Theme',
    category: 'historical',
    subcategory: 'mythological-epic',
    style: 'Battle Music',
    languages: ['Hindi', 'Telugu', 'Tamil', 'English'],
    instruments: ['Shankh', 'Kurukshetra Nagara', 'Grand Choir'],
    coverMotif: 'chariot',
    coverColors: ['#dc2626', '#7c2d12'],
    genre: 'Ancient Battlefield Epic',
    mood: 'Monumental • Sacred War',
    bpm: 102,
    duration: 22,
    accentGradient: 'from-red-600/35 to-amber-500/25',
  },
  {
    id: 'arjuna-warrior-theme',
    name: 'Arjuna Warrior Theme',
    category: 'historical',
    subcategory: 'mythological-epic',
    style: 'Warrior Entry',
    languages: ['Telugu', 'Hindi', 'Tamil'],
    instruments: ['Fast String Ostinato', 'Dhol', 'Flute'],
    coverMotif: 'bow',
    coverColors: ['#eab308', '#1e40af'],
    genre: 'Swift Archer Heroics',
    mood: 'Focused • Lightning Fast',
    bpm: 118,
    duration: 20,
    accentGradient: 'from-amber-500/30 to-blue-600/25',
  },
  {
    id: 'krishna-divine-theme',
    name: 'Krishna Divine Theme',
    category: 'historical',
    subcategory: 'mythological-epic',
    style: 'Spiritual and Divine',
    languages: ['Hindi', 'Telugu', 'Tamil'],
    instruments: ['Bansuri Flute', 'Tanpura Drone', 'Temple Chimes'],
    coverMotif: 'flute',
    coverColors: ['#0d9488', '#312e81'],
    genre: 'Divine Bansuri & Strings',
    mood: 'Ethereal • Blissful',
    bpm: 70,
    duration: 22,
    accentGradient: 'from-teal-500/30 to-amber-500/20',
  },
  {
    id: 'ramayana-epic-theme',
    name: 'Ramayana Epic Theme',
    category: 'historical',
    subcategory: 'mythological-epic',
    style: 'Kingdom Celebration',
    languages: ['Hindi', 'Telugu', 'Tamil'],
    instruments: ['Veena', 'Choir', 'Royal Strings & Chimes'],
    coverMotif: 'temple',
    coverColors: ['#f97316', '#78350f'],
    genre: 'Sacred Heroic Chronicle',
    mood: 'Righteous • Timeless',
    bpm: 86,
    duration: 22,
    accentGradient: 'from-orange-500/30 to-yellow-500/20',
  },
  {
    id: 'lord-rama-victory-theme',
    name: 'Lord Rama Victory Theme',
    category: 'historical',
    subcategory: 'mythological-epic',
    style: 'Heroic Victory',
    languages: ['Hindi', 'Telugu', 'Tamil'],
    instruments: ['Shankh', 'Ayodhya Nagara', 'Victory Brass'],
    coverMotif: 'bow',
    coverColors: ['#f59e0b', '#b91c1c'],
    genre: 'Dharmic Triumph Score',
    mood: 'Glorious • Victorious',
    bpm: 104,
    duration: 20,
    accentGradient: 'from-amber-500/35 to-orange-600/25',
  },
  {
    id: 'ancient-indian-kingdom',
    name: 'Ancient Indian Kingdom Music',
    category: 'historical',
    subcategory: 'mythological-epic',
    style: 'Royal Palace Atmosphere',
    languages: ['Telugu', 'Tamil', 'Hindi'],
    instruments: ['Veena', 'Tabla-Ghatam', 'Tanpura'],
    coverMotif: 'temple',
    coverColors: ['#ca8a04', '#431407'],
    genre: 'Classical Palace Ambience',
    mood: 'Golden Age • Serene',
    bpm: 84,
    duration: 20,
    accentGradient: 'from-yellow-600/30 to-amber-800/25',
  },
  {
    id: 'divine-flute-and-veena',
    name: 'Divine Flute and Veena Music',
    category: 'historical',
    subcategory: 'mythological-epic',
    style: 'Spiritual and Divine',
    languages: ['Telugu', 'Hindi', 'Tamil', 'English'],
    instruments: ['Bansuri Flute', 'Saraswati Veena', 'Tanpura'],
    coverMotif: 'flute',
    coverColors: ['#d97706', '#0f766e'],
    genre: 'Sacred Classical Duet',
    mood: 'Meditative • Pure',
    bpm: 66,
    duration: 22,
    accentGradient: 'from-amber-400/25 to-emerald-600/20',
  },

  // =========================================================
  // HISTORICAL & EPIC MUSIC — WORLD HISTORICAL MUSIC (8)
  // =========================================================
  {
    id: 'gladiator-roman-warrior',
    name: 'Gladiator-Inspired Roman Warrior Music',
    category: 'historical',
    subcategory: 'world-historical',
    style: 'Heroic Victory',
    languages: ['English', 'Telugu', 'Hindi'],
    instruments: ['Arena Choir', 'Orchestral Strings', 'War Drums'],
    coverMotif: 'arena',
    coverColors: ['#b45309', '#451a03'],
    genre: 'Roman Colosseum Epic',
    mood: 'Honorable • Emotional Power',
    bpm: 92,
    duration: 22,
    accentGradient: 'from-amber-600/30 to-stone-700/30',
  },
  {
    id: 'troy-ancient-war',
    name: 'Troy-Inspired Ancient War Music',
    category: 'historical',
    subcategory: 'world-historical',
    style: 'Battle Music',
    languages: ['English', 'Hindi'],
    instruments: ['Bronze Horns', 'Heavy Timpani', 'Choir'],
    coverMotif: 'warrior',
    coverColors: ['#dc2626', '#431407'],
    genre: 'Bronze Age Siege Score',
    mood: 'Mythic • Thundering',
    bpm: 112,
    duration: 20,
    accentGradient: 'from-red-700/30 to-amber-700/25',
  },
  {
    id: 'braveheart-heroic-music',
    name: 'Braveheart-Inspired Heroic Music',
    category: 'historical',
    subcategory: 'world-historical',
    style: 'Emotional Historical Storytelling',
    languages: ['English'],
    instruments: ['Celtic Whistle-Flute', 'Harp', 'Rising Strings'],
    coverMotif: 'castle',
    coverColors: ['#0284c7', '#1e3a8a'],
    genre: 'Highland Freedom Anthem',
    mood: 'Passionate • Stirring',
    bpm: 84,
    duration: 22,
    accentGradient: 'from-sky-600/30 to-amber-500/20',
  },
  {
    id: 'vikings-warrior-music',
    name: 'Vikings-Inspired Warrior Music',
    category: 'historical',
    subcategory: 'world-historical',
    style: 'Battle Preparation',
    languages: ['English'],
    instruments: ['Nordic Bowed Drone', 'Ritual War Drum', 'Chant'],
    coverMotif: 'longship',
    coverColors: ['#475569', '#7f1d1d'],
    genre: 'Nordic Raid & Ritual',
    mood: 'Dark • Fearless',
    bpm: 98,
    duration: 20,
    accentGradient: 'from-slate-600/35 to-red-700/25',
  },
  {
    id: 'medieval-kingdom-music',
    name: 'Medieval Kingdom Music',
    category: 'historical',
    subcategory: 'world-historical',
    style: 'Kingdom Celebration',
    languages: ['English'],
    instruments: ['Castle Harp-Lute', 'Brass Fanfare', 'Frame Drum'],
    coverMotif: 'castle',
    coverColors: ['#ca8a04', '#3f3f46'],
    genre: 'Medieval Court & Citadel',
    mood: 'Chivalrous • Festive',
    bpm: 100,
    duration: 20,
    accentGradient: 'from-yellow-600/30 to-zinc-700/30',
  },
  {
    id: 'ancient-egyptian-theme',
    name: 'Ancient Egyptian Theme',
    category: 'historical',
    subcategory: 'world-historical',
    style: 'Ancient Mystery',
    languages: ['English', 'Hindi'],
    instruments: ['Phrygian Oud-Harp', 'Pyramid Choir', 'Desert Bells'],
    coverMotif: 'pyramid',
    coverColors: ['#d97706', '#292524'],
    genre: 'Pharaoh Dynasty Score',
    mood: 'Mystical • Timeless',
    bpm: 78,
    duration: 22,
    accentGradient: 'from-amber-500/30 to-stone-800/35',
  },
  {
    id: 'samurai-warrior-music',
    name: 'Samurai Warrior Music',
    category: 'historical',
    subcategory: 'world-historical',
    style: 'Warrior Entry',
    languages: ['English'],
    instruments: ['Shamisen Pluck', 'Shakuhachi Flute', 'Taiko'],
    coverMotif: 'samurai',
    coverColors: ['#b91c1c', '#18181b'],
    genre: 'Bushido Honor Score',
    mood: 'Disciplined • Sharp',
    bpm: 96,
    duration: 20,
    accentGradient: 'from-red-600/30 to-zinc-800/35',
  },
  {
    id: 'medieval-battle-music',
    name: 'Medieval Battle Music',
    category: 'historical',
    subcategory: 'world-historical',
    style: 'Battle Music',
    languages: ['English'],
    instruments: ['Anvil Strikes', 'Fast Strings', 'Battle Brass'],
    coverMotif: 'warrior',
    coverColors: ['#991b1b', '#27272a'],
    genre: 'Siege Clash Orchestra',
    mood: 'Relentless • Epic',
    bpm: 126,
    duration: 18,
    accentGradient: 'from-red-700/35 to-orange-600/20',
  },

  // =========================================================
  // EXISTING STUDIO MOOD CATEGORIES
  // =========================================================
  {
    id: 'golden-horizon',
    name: 'Golden Horizon',
    category: 'inspiring',
    languages: ['English', 'Hindi', 'Telugu'],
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
    languages: ['English', 'Hindi'],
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
    languages: ['English', 'Telugu', 'Tamil'],
    genre: 'Acoustic Sunrise',
    mood: 'Fresh • Positive',
    bpm: 102,
    duration: 18,
    accentGradient: 'from-emerald-500/25 to-amber-500/20',
  },
  {
    id: 'eternal-hearts',
    name: 'Eternal Hearts',
    category: 'love',
    languages: ['Telugu', 'Hindi', 'Tamil', 'English'],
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
    languages: ['Hindi', 'Telugu', 'English'],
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
    languages: ['Tamil', 'Telugu', 'Hindi'],
    genre: 'Warm Acoustic Love',
    mood: 'Sweet • Nostalgic',
    bpm: 84,
    duration: 18,
    accentGradient: 'from-fuchsia-500/25 to-rose-500/20',
  },
  {
    id: 'quiet-memories',
    name: 'Quiet Memories',
    category: 'emotional',
    languages: ['Hindi', 'Telugu', 'English'],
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
    languages: ['Tamil', 'Hindi', 'English'],
    genre: 'Ambient Storyteller',
    mood: 'Sentimental • Warm',
    bpm: 74,
    duration: 18,
    accentGradient: 'from-sky-500/25 to-indigo-500/25',
  },
  {
    id: 'sunny-daydreams',
    name: 'Sunny Daydreams',
    category: 'happy',
    languages: ['English', 'Hindi', 'Telugu'],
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
    languages: ['Hindi', 'Telugu', 'Tamil'],
    genre: 'Festive Party Groove',
    mood: 'Joyful • Energetic',
    bpm: 122,
    duration: 16,
    accentGradient: 'from-amber-500/30 to-pink-500/25',
  },
  {
    id: 'chill-lofi',
    name: 'Midnight Lo-Fi',
    category: 'chill',
    languages: ['English', 'Hindi'],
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
    languages: ['English', 'Tamil'],
    genre: 'Tropical Kalimba Chill',
    mood: 'Breezy • Peaceful',
    bpm: 92,
    duration: 18,
    accentGradient: 'from-teal-500/25 to-sky-500/20',
  },
  {
    id: 'cinematic-rise',
    name: 'Cinematic Horizon',
    category: 'cinematic',
    languages: ['English', 'Telugu', 'Hindi'],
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
    languages: ['English', 'Hindi'],
    genre: 'Action Trailer Score',
    mood: 'Bold • Powerful',
    bpm: 108,
    duration: 18,
    accentGradient: 'from-orange-500/30 to-red-500/25',
  },
  {
    id: 'upbeat-vlog',
    name: 'Neon Creator Vlog',
    category: 'upbeat',
    languages: ['English'],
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
    languages: ['English'],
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
    languages: ['English', 'Hindi'],
    genre: 'Travel Lifestyle',
    mood: 'Fun • Adventure',
    bpm: 114,
    duration: 16,
    accentGradient: 'from-emerald-500/25 to-teal-500/25',
  },
  {
    id: 'sacred-dawn',
    name: 'Peaceful Sanctuary',
    category: 'calm',
    languages: ['Hindi', 'Telugu', 'Tamil'],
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
    languages: ['English'],
    genre: 'Ambient Study Space',
    mood: 'Calm • Floating',
    bpm: 70,
    duration: 20,
    accentGradient: 'from-blue-500/25 to-indigo-500/25',
  },
];

export const BUILTIN_SFX_PRESETS: { id: string; name: string; duration: number }[] = [
  { id: 'shankh-call', name: 'Sacred War Shankh', duration: 2.0 },
  { id: 'nagara-roll', name: 'Nagara Battle Drum', duration: 1.6 },
  { id: 'cinematic-boom', name: 'Cinematic Impact', duration: 1.6 },
  { id: 'whoosh', name: 'Transition Whoosh', duration: 0.8 },
  { id: 'pop', name: 'Sticker Pop', duration: 0.35 },
  { id: 'sparkle', name: 'Magic Sparkle', duration: 1.2 },
  { id: 'shutter', name: 'Camera Shutter', duration: 0.3 },
  { id: 'heartbeat', name: 'Romantic Heartbeat', duration: 1.4 },
  { id: 'chime', name: 'Warm Bell Chime', duration: 1.5 },
];

type InstrumentStyle =
  | 'piano-strings'
  | 'romantic-piano'
  | 'rhodes-pad'
  | 'acoustic-harp'
  | 'synthwave'
  | 'epic-brass'
  | 'flute-sanctuary'
  | 'marimba-pop'
  | 'indian-royal-veena'
  | 'indian-war-brass'
  | 'choir-strings-epic'
  | 'phrygian-oud'
  | 'samurai-koto'
  | 'celtic-folk'
  | 'mughal-court-strings';

type DrumStyle =
  | 'none'
  | 'soft-pulse'
  | 'lofi-boom'
  | 'pop-groove'
  | 'epic-taiko'
  | 'synth-beat'
  | 'indian-dhol-nagara'
  | 'nordic-ritual';

interface MusicalProfile {
  chords: number[][]; // 4 bars x chord voicings (Hz)
  melodyOffsets: number[];
  instrument: InstrumentStyle;
  drums: DrumStyle;
  reverbMix: number;
  hasShankh?: boolean;
  hasChoir?: boolean;
  hasTanpura?: boolean;
}

const MUSICAL_PROFILES: Record<string, MusicalProfile> = {
  // ---- INDIAN HISTORICAL ----
  'shivaji-maharaj-theme': {
    chords: [
      [146.83, 220.0, 293.66, 440.0], // D5 heroic power chord
      [130.81, 196.0, 261.63, 392.0], // C5
      [116.54, 174.61, 233.08, 349.23], // Bb
      [130.81, 220.0, 293.66, 440.0], // Dsus4/C resolve
    ],
    melodyOffsets: [2, 2.5, 3, 2.5, 3, 3.33, 3, 2],
    instrument: 'indian-war-brass',
    drums: 'indian-dhol-nagara',
    reverbMix: 0.52,
    hasShankh: true,
    hasChoir: true,
  },
  'maratha-warrior-theme': {
    chords: [
      [164.81, 246.94, 329.63, 493.88],
      [146.83, 220.0, 293.66, 440.0],
      [130.81, 196.0, 261.63, 392.0],
      [146.83, 220.0, 293.66, 493.88],
    ],
    melodyOffsets: [2, 3, 2.5, 3, 4, 3, 2.5, 3],
    instrument: 'indian-war-brass',
    drums: 'indian-dhol-nagara',
    reverbMix: 0.46,
    hasChoir: true,
  },
  'baahubali-royal-kingdom': {
    chords: [
      [130.81, 196.0, 261.63, 392.0],
      [174.61, 261.63, 349.23, 523.25],
      [146.83, 220.0, 293.66, 440.0],
      [196.0, 293.66, 392.0, 587.33],
    ],
    melodyOffsets: [2, 2.5, 3, 4, 3, 3.5, 3, 2.5],
    instrument: 'choir-strings-epic',
    drums: 'indian-dhol-nagara',
    reverbMix: 0.56,
    hasChoir: true,
  },
  'rrr-warrior-music': {
    chords: [
      [110.0, 164.81, 220.0, 329.63],
      [130.81, 196.0, 261.63, 392.0],
      [146.83, 220.0, 293.66, 440.0],
      [123.47, 196.0, 246.94, 392.0],
    ],
    melodyOffsets: [2, 3, 2, 3.5, 3, 4, 3, 2.5],
    instrument: 'indian-war-brass',
    drums: 'epic-taiko',
    reverbMix: 0.48,
    hasChoir: true,
  },
  'ponniyin-selvan-chola': {
    chords: [
      [146.83, 220.0, 293.66, 349.23],
      [174.61, 261.63, 349.23, 440.0],
      [196.0, 293.66, 392.0, 440.0],
      [146.83, 220.0, 293.66, 392.0],
    ],
    melodyOffsets: [2, 2.25, 2.5, 3, 3.33, 3, 2.5, 2],
    instrument: 'indian-royal-veena',
    drums: 'indian-dhol-nagara',
    reverbMix: 0.54,
    hasTanpura: true,
  },
  'jodhaa-akbar-royal': {
    chords: [
      [130.81, 196.0, 261.63, 329.63],
      [146.83, 220.0, 293.66, 392.0],
      [196.0, 293.66, 392.0, 493.88],
      [130.81, 196.0, 293.66, 392.0],
    ],
    melodyOffsets: [2, 2.25, 2.5, 2.8125, 3, 2.5, 2.25, 2],
    instrument: 'mughal-court-strings',
    drums: 'soft-pulse',
    reverbMix: 0.55,
    hasTanpura: true,
  },
  'padmaavat-historical': {
    chords: [
      [123.47, 185.0, 246.94, 369.99],
      [146.83, 220.0, 293.66, 369.99],
      [110.0, 164.81, 220.0, 329.63],
      [123.47, 185.0, 246.94, 329.63],
    ],
    melodyOffsets: [2, 2.13, 2.5, 2.67, 3, 2.5, 2.13, 2],
    instrument: 'indian-royal-veena',
    drums: 'epic-taiko',
    reverbMix: 0.58,
    hasChoir: true,
    hasTanpura: true,
  },
  'maharana-pratap-warrior': {
    chords: [
      [146.83, 220.0, 293.66, 440.0],
      [164.81, 246.94, 329.63, 493.88],
      [196.0, 293.66, 392.0, 587.33],
      [146.83, 220.0, 329.63, 440.0],
    ],
    melodyOffsets: [2, 2.5, 3, 3.5, 4, 3, 2.5, 3],
    instrument: 'indian-war-brass',
    drums: 'indian-dhol-nagara',
    reverbMix: 0.5,
    hasShankh: true,
  },

  // ---- MYTHOLOGICAL & EPIC ----
  'karna-theme': {
    chords: [
      [146.83, 220.0, 261.63, 349.23],
      [116.54, 174.61, 233.08, 349.23],
      [130.81, 196.0, 261.63, 392.0],
      [110.0, 164.81, 220.0, 329.63],
    ],
    melodyOffsets: [2, 2.5, 2.25, 2, 1.5, 2, 2.5, 2],
    instrument: 'choir-strings-epic',
    drums: 'indian-dhol-nagara',
    reverbMix: 0.58,
    hasChoir: true,
    hasTanpura: true,
  },
  'mahabharata-epic-theme': {
    chords: [
      [130.81, 196.0, 261.63, 311.13],
      [146.83, 220.0, 293.66, 349.23],
      [155.56, 233.08, 311.13, 466.16],
      [196.0, 293.66, 392.0, 466.16],
    ],
    melodyOffsets: [2, 2.5, 3, 2.5, 3, 4, 3, 2],
    instrument: 'choir-strings-epic',
    drums: 'indian-dhol-nagara',
    reverbMix: 0.6,
    hasShankh: true,
    hasChoir: true,
  },
  'arjuna-warrior-theme': {
    chords: [
      [164.81, 246.94, 329.63, 392.0],
      [146.83, 220.0, 293.66, 440.0],
      [130.81, 196.0, 261.63, 392.0],
      [196.0, 293.66, 392.0, 493.88],
    ],
    melodyOffsets: [2, 3, 2.5, 3, 4, 3.5, 3, 2.5],
    instrument: 'indian-war-brass',
    drums: 'epic-taiko',
    reverbMix: 0.46,
    hasShankh: true,
  },
  'krishna-divine-theme': {
    chords: [
      [146.83, 220.0, 293.66, 440.0],
      [196.0, 293.66, 392.0, 440.0],
      [130.81, 196.0, 261.63, 392.0],
      [146.83, 220.0, 293.66, 440.0],
    ],
    melodyOffsets: [2, 2.25, 2.5, 3, 3.33, 3, 2.5, 2.25],
    instrument: 'flute-sanctuary',
    drums: 'none',
    reverbMix: 0.6,
    hasTanpura: true,
  },
  'ramayana-epic-theme': {
    chords: [
      [130.81, 196.0, 261.63, 392.0],
      [174.61, 261.63, 349.23, 440.0],
      [196.0, 293.66, 392.0, 493.88],
      [130.81, 196.0, 261.63, 392.0],
    ],
    melodyOffsets: [2, 2.5, 3, 3.33, 4, 3.33, 3, 2.5],
    instrument: 'indian-royal-veena',
    drums: 'soft-pulse',
    reverbMix: 0.56,
    hasChoir: true,
    hasTanpura: true,
  },
  'lord-rama-victory-theme': {
    chords: [
      [174.61, 261.63, 349.23, 523.25],
      [196.0, 293.66, 392.0, 587.33],
      [220.0, 329.63, 440.0, 523.25],
      [174.61, 261.63, 392.0, 523.25],
    ],
    melodyOffsets: [2, 2.5, 3, 4, 3.5, 3, 3.5, 4],
    instrument: 'choir-strings-epic',
    drums: 'indian-dhol-nagara',
    reverbMix: 0.54,
    hasShankh: true,
    hasChoir: true,
  },
  'ancient-indian-kingdom': {
    chords: [
      [146.83, 220.0, 293.66, 369.99],
      [164.81, 246.94, 329.63, 440.0],
      [196.0, 293.66, 369.99, 440.0],
      [146.83, 220.0, 293.66, 440.0],
    ],
    melodyOffsets: [2, 2.25, 2.5, 2.81, 3, 2.5, 2.25, 2],
    instrument: 'indian-royal-veena',
    drums: 'soft-pulse',
    reverbMix: 0.52,
    hasTanpura: true,
  },
  'divine-flute-and-veena': {
    chords: [
      [130.81, 196.0, 261.63, 392.0],
      [146.83, 220.0, 293.66, 440.0],
      [164.81, 246.94, 329.63, 392.0],
      [130.81, 196.0, 261.63, 392.0],
    ],
    melodyOffsets: [2, 2.25, 2.5, 3, 3.33, 3, 2.5, 2],
    instrument: 'flute-sanctuary',
    drums: 'none',
    reverbMix: 0.58,
    hasTanpura: true,
  },

  // ---- WORLD HISTORICAL ----
  'gladiator-roman-warrior': {
    chords: [
      [146.83, 220.0, 293.66, 349.23],
      [116.54, 174.61, 233.08, 349.23],
      [130.81, 196.0, 261.63, 392.0],
      [146.83, 220.0, 293.66, 440.0],
    ],
    melodyOffsets: [2, 2.25, 2.5, 2, 3, 2.5, 2.25, 2],
    instrument: 'choir-strings-epic',
    drums: 'epic-taiko',
    reverbMix: 0.6,
    hasChoir: true,
  },
  'troy-ancient-war': {
    chords: [
      [110.0, 164.81, 220.0, 329.63],
      [103.83, 155.56, 207.65, 311.13],
      [130.81, 196.0, 261.63, 392.0],
      [116.54, 174.61, 233.08, 349.23],
    ],
    melodyOffsets: [2, 2.5, 2, 3, 2.5, 2, 1.5, 2],
    instrument: 'epic-brass',
    drums: 'epic-taiko',
    reverbMix: 0.54,
    hasChoir: true,
  },
  'braveheart-heroic-music': {
    chords: [
      [146.83, 220.0, 293.66, 440.0],
      [196.0, 293.66, 392.0, 493.88],
      [123.47, 185.0, 246.94, 369.99],
      [220.0, 329.63, 440.0, 554.37],
    ],
    melodyOffsets: [2, 2.25, 2.5, 3, 3.33, 3, 2.5, 2],
    instrument: 'celtic-folk',
    drums: 'soft-pulse',
    reverbMix: 0.54,
  },
  'vikings-warrior-music': {
    chords: [
      [98.0, 146.83, 196.0, 293.66],
      [110.0, 164.81, 220.0, 329.63],
      [87.31, 130.81, 174.61, 261.63],
      [98.0, 146.83, 196.0, 293.66],
    ],
    melodyOffsets: [2, 2, 2.5, 2, 1.5, 2, 2.5, 2],
    instrument: 'choir-strings-epic',
    drums: 'nordic-ritual',
    reverbMix: 0.58,
    hasChoir: true,
  },
  'medieval-kingdom-music': {
    chords: [
      [196.0, 293.66, 392.0, 493.88],
      [174.61, 261.63, 349.23, 440.0],
      [130.81, 196.0, 261.63, 392.0],
      [146.83, 220.0, 293.66, 392.0],
    ],
    melodyOffsets: [2, 2.5, 3, 2.5, 2, 3, 2.5, 2],
    instrument: 'acoustic-harp',
    drums: 'soft-pulse',
    reverbMix: 0.48,
  },
  'ancient-egyptian-theme': {
    chords: [
      [146.83, 185.0, 220.0, 293.66], // D Hijaz Phrygian dominant feel
      [155.56, 196.0, 233.08, 311.13], // Eb
      [130.81, 155.56, 196.0, 261.63], // Cm
      [146.83, 185.0, 220.0, 311.13],
    ],
    melodyOffsets: [2, 2.13, 2.5, 2.67, 3, 2.67, 2.13, 2],
    instrument: 'phrygian-oud',
    drums: 'nordic-ritual',
    reverbMix: 0.56,
    hasChoir: true,
  },
  'samurai-warrior-music': {
    chords: [
      [146.83, 155.56, 220.0, 293.66], // Hirajoshi D Eb A
      [116.54, 146.83, 220.0, 233.08], // Bb D A
      [130.81, 155.56, 196.0, 293.66],
      [146.83, 220.0, 233.08, 293.66],
    ],
    melodyOffsets: [2, 2.13, 3, 3.16, 3, 2.5, 2.13, 2],
    instrument: 'samurai-koto',
    drums: 'epic-taiko',
    reverbMix: 0.5,
  },
  'medieval-battle-music': {
    chords: [
      [130.81, 196.0, 261.63, 311.13],
      [116.54, 174.61, 233.08, 293.66],
      [103.83, 155.56, 207.65, 261.63],
      [146.83, 220.0, 293.66, 349.23],
    ],
    melodyOffsets: [2, 3, 2.5, 3, 4, 3, 2.5, 3],
    instrument: 'epic-brass',
    drums: 'epic-taiko',
    reverbMix: 0.48,
    hasChoir: true,
  },

  // ---- EXISTING STUDIO CATEGORIES ----
  'golden-horizon': {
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
    hasTanpura: true,
  },
  'deep-focus': {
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

const FAV_STORAGE_KEY = 'facefx_music_favorites_v1';
const RECENT_STORAGE_KEY = 'facefx_music_recent_v1';

export function getFavoriteMusicIds(): string[] {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteMusicId(id: string): string[] {
  const cur = getFavoriteMusicIds();
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [id, ...cur];
  try {
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage limits
  }
  return next;
}

export function getRecentMusicIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function recordRecentMusicId(id: string): string[] {
  const cur = getRecentMusicIds().filter((x) => x !== id);
  const next = [id, ...cur].slice(0, 10);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

const generatedMusicCache = new Map<string, { url: string; blob: Blob; duration: number }>();

function deterministicNoise(idx: number): number {
  const x = Math.sin(idx * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function beatIdxHalfCheck(t: number, beatSec: number): boolean {
  const b = Math.floor(t / beatSec) % 4;
  return b === 0 || b === 2;
}

/**
 * Synthesizes clean, royalty-free stereo background music & SFX locally via OfflineAudioContext
 * including Dhol/Nagara, Shankh horn calls, Veena, Bansuri flute, Tanpura drones, Choir, and Orchestral Brass.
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
      if (presetId === 'shankh-call') {
        const env = Math.min(1, t * 4.5) * Math.exp(-Math.max(0, t - 0.8) * 1.9);
        const fShankh = 293.66 * (1 + 0.08 * (1 - Math.exp(-t * 3)) + 0.008 * Math.sin(2 * Math.PI * 5.2 * t));
        const horn =
          Math.sin(2 * Math.PI * fShankh * t) * 0.48 +
          Math.sin(2 * Math.PI * fShankh * 2 * t) * 0.3 +
          Math.sin(2 * Math.PI * fShankh * 3 * t) * 0.14 +
          deterministicNoise(i) * 0.035;
        sL = horn * env * 0.78;
        sR = horn * env * 0.74;
      } else if (presetId === 'nagara-roll') {
        const hitSpacing = 0.18;
        const hAge = t % hitSpacing;
        const env = Math.exp(-hAge * 14) * Math.min(1, (duration - t) * 3);
        const drum =
          Math.sin(2 * Math.PI * (64 + 85 * Math.exp(-hAge * 26)) * hAge) * env * 0.65 +
          deterministicNoise(i) * Math.exp(-hAge * 32) * 0.18;
        sL = drum;
        sR = drum * 0.94;
      } else if (presetId === 'whoosh') {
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
    const stepSec = beatSec * 0.5;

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

      // 1. Orchestral String / Choir / Ambient Pad layer
      const barFade = Math.min(1, barAge * 4.0) * Math.min(1, (barSec - barAge) * 4.5 + 0.35);
      let padL = 0;
      let padR = 0;
      for (let c = 0; c < chord.length; c++) {
        const f = chord[c];
        const det = 1 + (c % 2 === 0 ? 0.0024 : -0.0024);
        const w = c === 0 ? 0.11 : 0.07;
        padL += Math.sin(2 * Math.PI * f * t) * w;
        padR += Math.sin(2 * Math.PI * f * det * t) * w;
        if (profile.hasChoir) {
          padL += Math.sin(2 * Math.PI * f * 2.001 * t) * 0.028;
          padR += Math.sin(2 * Math.PI * f * 1.999 * t) * 0.028;
        }
      }
      padL *= barFade;
      padR *= barFade;

      // Optional Sacred Tanpura Drone
      let drone = 0;
      if (profile.hasTanpura) {
        const tCycle = t % (barSec * 0.5);
        const tanEnv = (1 - Math.exp(-tCycle * 18)) * Math.exp(-tCycle * 1.1);
        drone =
          (Math.sin(2 * Math.PI * root * 0.5 * t) * 0.08 +
            Math.sin(2 * Math.PI * root * 0.75 * t) * 0.055 +
            Math.sin(2 * Math.PI * root * 1.5 * t) * 0.03) *
          (0.65 + 0.35 * tanEnv);
      }

      // Optional Resonant Shankh Conch Shell Call on cycle bar 0
      let shankh = 0;
      if (profile.hasShankh && t < 2.6) {
        const sEnv = Math.min(1, t * 3.5) * Math.exp(-Math.max(0, t - 1.1) * 1.7);
        const sFreq = root * 2 * (1 + 0.07 * (1 - Math.exp(-t * 2.5)) + 0.006 * Math.sin(2 * Math.PI * 5 * t));
        shankh =
          (Math.sin(2 * Math.PI * sFreq * t) * 0.16 +
            Math.sin(2 * Math.PI * sFreq * 2 * t) * 0.09 +
            deterministicNoise(i) * 0.015) *
          sEnv;
      }

      // 2. Primary Melodic / Plucked / Brass Instrument
      let instL = 0;
      let instR = 0;
      const noteFreq = chord[stepIdx % chord.length];
      const melFreq = root * profile.melodyOffsets[stepIdx % profile.melodyOffsets.length];

      if (profile.instrument === 'indian-royal-veena' || profile.instrument === 'phrygian-oud') {
        const vEnv = (1 - Math.exp(-stepAge * 170)) * Math.exp(-stepAge * 4.3);
        const bend = 1 + 0.014 * Math.exp(-stepAge * 18);
        const veena =
          (Math.sin(2 * Math.PI * melFreq * bend * t) * 0.54 +
            Math.sin(2 * Math.PI * melFreq * 2 * bend * t) * 0.28 * Math.exp(-stepAge * 5) +
            Math.sin(2 * Math.PI * melFreq * 3 * t) * 0.14 * Math.exp(-stepAge * 9)) *
          vEnv *
          0.22;
        const templeBell =
          profile.instrument === 'indian-royal-veena' && beatIdxHalfCheck(t, beatSec)
            ? Math.sin(2 * Math.PI * chord[3] * 2 * t) * Math.exp(-beatAge * 5) * 0.055
            : 0;
        instL = veena * 1.06 + templeBell;
        instR = veena * 0.88 + templeBell * 0.9;
      } else if (profile.instrument === 'indian-war-brass' || profile.instrument === 'choir-strings-epic') {
        const qAge = t % beatSec;
        const qIdx = Math.floor(t / beatSec);
        const qMel = root * profile.melodyOffsets[qIdx % profile.melodyOffsets.length];
        const attackRate = profile.instrument === 'indian-war-brass' ? 14 : 6;
        const bEnv = (1 - Math.exp(-qAge * attackRate)) * Math.exp(-qAge * 1.15);
        const horn =
          (Math.sin(2 * Math.PI * qMel * t) * 0.5 +
            Math.sin(2 * Math.PI * qMel * 0.5 * t) * 0.28 +
            Math.sin(2 * Math.PI * qMel * 1.5 * t) * 0.16 +
            Math.sin(2 * Math.PI * qMel * 2 * t) * 0.09) *
          bEnv *
          0.24;
        const spiccato = Math.sin(2 * Math.PI * noteFreq * t) * Math.exp(-stepAge * 9) * 0.095;
        instL = horn * 0.96 + spiccato * 1.08;
        instR = horn * 1.04 + spiccato * 0.86;
      } else if (profile.instrument === 'samurai-koto') {
        const kEnv = (1 - Math.exp(-stepAge * 260)) * Math.exp(-stepAge * 7.2);
        const koto =
          (Math.sin(2 * Math.PI * melFreq * t) * 0.55 +
            Math.sin(2 * Math.PI * melFreq * 2 * t) * 0.26 * Math.exp(-stepAge * 8) +
            Math.sin(2 * Math.PI * melFreq * 4 * t) * 0.12 * Math.exp(-stepAge * 16)) *
          kEnv *
          0.22;
        const shaku =
          (Math.sin(2 * Math.PI * (root * 2) * (1 + 0.005 * Math.sin(2 * Math.PI * 4.5 * t)) * t) +
            deterministicNoise(i) * 0.05) *
          Math.exp(-barAge * 0.9) *
          0.08;
        instL = koto + shaku * 0.85;
        instR = koto * 0.88 + shaku * 1.05;
      } else if (profile.instrument === 'celtic-folk' || profile.instrument === 'mughal-court-strings') {
        const qAge = t % (beatSec * 2);
        const qIdx = Math.floor(t / (beatSec * 2));
        const lead = root * profile.melodyOffsets[qIdx % profile.melodyOffsets.length];
        const vib = 1 + 0.005 * Math.sin(2 * Math.PI * 5.2 * t);
        const fEnv = (1 - Math.exp(-qAge * 7)) * Math.exp(-qAge * 0.9);
        const reedFlute =
          (Math.sin(2 * Math.PI * lead * vib * t) * 0.65 +
            Math.sin(2 * Math.PI * lead * 2 * vib * t) * 0.22) *
          fEnv *
          0.21;
        const harpArp = Math.sin(2 * Math.PI * noteFreq * t) * Math.exp(-stepAge * 6) * 0.09;
        instL = reedFlute * 0.94 + harpArp * 1.1;
        instR = reedFlute * 1.06 + harpArp * 0.82;
      } else if (profile.instrument === 'romantic-piano' || profile.instrument === 'piano-strings') {
        const decay = profile.instrument === 'romantic-piano' ? 3.2 : 4.2;
        const pEnv = (1 - Math.exp(-stepAge * 140)) * Math.exp(-stepAge * decay);
        const hammer =
          (Math.sin(2 * Math.PI * noteFreq * t) * 0.62 +
            Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.24 * Math.exp(-stepAge * 7) +
            Math.sin(2 * Math.PI * noteFreq * 3 * t) * 0.08 * Math.exp(-stepAge * 14)) *
          pEnv;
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

      // 3. Percussion Layer (Dhol / Nagara / Taiko / Ritual / Modern)
      let drum = 0;
      if (profile.drums === 'indian-dhol-nagara') {
        const dholBass =
          Math.sin(2 * Math.PI * (52 + 46 * Math.exp(-beatAge * 20)) * beatAge) *
          Math.exp(-beatAge * 9.5) *
          0.32;
        const nagaraRoll =
          stepIdx % 2 === 1
            ? Math.sin(2 * Math.PI * (155 + 60 * Math.exp(-stepAge * 30)) * stepAge) *
                Math.exp(-stepAge * 18) *
                0.15 +
              deterministicNoise(i) * Math.exp(-stepAge * 28) * 0.055
            : 0;
        drum = dholBass + nagaraRoll;
      } else if (profile.drums === 'nordic-ritual') {
        const deepBoom =
          Math.floor(t / beatSec) % 2 === 0
            ? Math.sin(2 * Math.PI * (40 + 38 * Math.exp(-beatAge * 14)) * beatAge) *
              Math.exp(-beatAge * 5.8) *
              0.38
            : 0;
        const frameTap =
          deterministicNoise(i) * Math.exp(-stepAge * 26) * (stepIdx % 4 === 2 ? 0.09 : 0.03);
        drum = deepBoom + frameTap;
      } else if (profile.drums === 'soft-pulse') {
        const kick =
          Math.sin(2 * Math.PI * (48 + 38 * Math.exp(-beatAge * 26)) * beatAge) *
          Math.exp(-beatAge * 12) *
          0.18;
        const shaker =
          beatPhase > 0.48 && beatPhase < 0.62
            ? deterministicNoise(i) * Math.exp(-(beatPhase - 0.5) * 40) * 0.04
            : 0;
        drum = kick + shaker;
      } else if (profile.drums === 'lofi-boom') {
        const kick = beatIdxHalfCheck(t, beatSec)
          ? Math.sin(2 * Math.PI * (46 + 44 * Math.exp(-beatAge * 22)) * beatAge) *
            Math.exp(-beatAge * 11) *
            0.26
          : 0;
        const snareHit =
          Math.floor(t / beatSec) % 2 === 1
            ? deterministicNoise(i) * Math.exp(-beatAge * 22) * 0.09
            : 0;
        drum = kick + snareHit;
      } else if (profile.drums === 'pop-groove' || profile.drums === 'synth-beat') {
        const kick =
          Math.sin(2 * Math.PI * (50 + 55 * Math.exp(-beatAge * 28)) * beatAge) *
          Math.exp(-beatAge * 13) *
          0.28;
        const hat = deterministicNoise(i) * Math.exp(-stepAge * 34) * 0.045;
        const clap =
          Math.floor(t / beatSec) % 2 === 1
            ? deterministicNoise(i + 7) * Math.exp(-beatAge * 18) * 0.1
            : 0;
        drum = kick + hat + clap;
      } else if (profile.drums === 'epic-taiko') {
        const taiko =
          Math.floor(t / beatSec) % 2 === 0
            ? Math.sin(2 * Math.PI * (42 + 45 * Math.exp(-beatAge * 16)) * beatAge) *
              Math.exp(-beatAge * 6.5) *
              0.36
            : deterministicNoise(i) * Math.exp(-beatAge * 22) * 0.07;
        drum = taiko;
      }

      const loopEdge = Math.min(1, t * 18) * Math.min(1, (duration - t) * 18);
      dryL[i] = (padL + drone + shankh + instL + drum) * loopEdge;
      dryR[i] = (padR + drone + shankh * 0.94 + instR + drum) * loopEdge;
    }

    // Stereo Spatial Delay / Hall Reverb Pass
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

/**
 * Live audio mixer used during camera / virtual background recording.
 * Supports independent microphone volume, music volume, speaker monitoring,
 * and automatic speech-triggered music ducking via AnalyserNode RMS tracking.
 */
export class LiveMusicMixer {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private micGain: GainNode | null = null;
  private monitorGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private duckTimer: number | null = null;
  private baseMusicVolume = 0.35;
  private autoDuckEnabled = true;

  async createMixedStream(
    micStream: MediaStream | null,
    musicUrl: string,
    musicVolume = 0.35,
    monitorSpeakers = false,
    micVolume = 1.0,
    autoDuck = true
  ): Promise<MediaStream> {
    this.stop();
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.baseMusicVolume = Math.max(0, Math.min(1, musicVolume));
    this.autoDuckEnabled = autoDuck;

    const dest = ctx.createMediaStreamDestination();

    if (micStream && micStream.getAudioTracks().some((t) => t.readyState === 'live')) {
      const micSrc = ctx.createMediaStreamSource(micStream);
      const mGain = ctx.createGain();
      mGain.gain.value = Math.max(0, Math.min(2, micVolume));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      micSrc.connect(analyser);
      micSrc.connect(mGain).connect(dest);
      this.micGain = mGain;
      this.analyser = analyser;
    }

    const res = await fetch(musicUrl);
    const decoded = await ctx.decodeAudioData(await res.arrayBuffer());
    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.loop = true;

    const bgGain = ctx.createGain();
    bgGain.gain.value = this.baseMusicVolume;

    const monGain = ctx.createGain();
    monGain.gain.value = monitorSpeakers ? 0.85 : 0;

    src.connect(bgGain);
    bgGain.connect(dest);
    bgGain.connect(monGain).connect(ctx.destination);

    await ctx.resume();
    src.start(0);

    this.source = src;
    this.musicGain = bgGain;
    this.monitorGain = monGain;

    if (this.analyser) {
      const timeData = new Uint8Array(this.analyser.fftSize);
      this.duckTimer = window.setInterval(() => {
        if (!this.ctx || !this.musicGain || !this.analyser) return;
        if (!this.autoDuckEnabled) {
          this.musicGain.gain.setTargetAtTime(this.baseMusicVolume, this.ctx.currentTime, 0.12);
          return;
        }
        this.analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const v = (timeData[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const speaking = rms > 0.032;
        const targetVol = speaking ? this.baseMusicVolume * 0.34 : this.baseMusicVolume;
        this.musicGain.gain.setTargetAtTime(
          targetVol,
          this.ctx.currentTime,
          speaking ? 0.07 : 0.38
        );
      }, 45);
    }

    return dest.stream;
  }

  setVolume(volume: number) {
    this.baseMusicVolume = Math.max(0, Math.min(1, volume));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.baseMusicVolume, this.ctx.currentTime, 0.05);
    }
  }

  setMicVolume(volume: number) {
    if (this.micGain && this.ctx) {
      this.micGain.gain.setTargetAtTime(Math.max(0, Math.min(2, volume)), this.ctx.currentTime, 0.05);
    }
  }

  setAutoDuck(enabled: boolean) {
    this.autoDuckEnabled = enabled;
  }

  setMonitor(enabled: boolean) {
    if (this.monitorGain && this.ctx) {
      this.monitorGain.gain.setTargetAtTime(enabled ? 0.85 : 0, this.ctx.currentTime, 0.04);
    }
  }

  stop() {
    if (this.duckTimer !== null) {
      clearInterval(this.duckTimer);
      this.duckTimer = null;
    }
    try {
      this.source?.stop();
    } catch {
      // ignore if already stopped
    }
    this.source?.disconnect();
    this.musicGain?.disconnect();
    this.micGain?.disconnect();
    this.monitorGain?.disconnect();
    this.ctx?.close().catch(() => {});
    this.source = null;
    this.musicGain = null;
    this.micGain = null;
    this.monitorGain = null;
    this.analyser = null;
    this.ctx = null;
  }
}

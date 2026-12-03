import { encodeWavBlob } from '@/noise-removal/aiNoiseRemover';

export interface BuiltInMusicPreset {
  id: string;
  name: string;
  genre: string;
  bpm: number;
  duration: number;
}

export const BUILTIN_MUSIC_PRESETS: BuiltInMusicPreset[] = [
  { id: 'cyber-pulse', name: 'Cyberpunk Pulse', genre: 'Electronic / Synth', bpm: 118, duration: 16 },
  { id: 'chill-lofi', name: 'Midnight Lo-Fi', genre: 'Lo-Fi Chill', bpm: 84, duration: 16 },
  { id: 'cinematic-rise', name: 'Cinematic Horizon', genre: 'Epic Ambient', bpm: 92, duration: 16 },
  { id: 'upbeat-vlog', name: 'Neon Creator Vlog', genre: 'Upbeat Pop', bpm: 124, duration: 16 },
];

export const BUILTIN_SFX_PRESETS: { id: string; name: string; duration: number }[] = [
  { id: 'whoosh', name: 'Transition Whoosh', duration: 0.8 },
  { id: 'pop', name: 'Sticker Pop', duration: 0.35 },
  { id: 'sparkle', name: 'Magic Sparkle', duration: 1.2 },
  { id: 'shutter', name: 'Camera Shutter', duration: 0.3 },
];

const generatedMusicCache = new Map<string, { url: string; blob: Blob; duration: number }>();

/**
 * Synthesizes clean, royalty-free stereo background music & SFX locally via OfflineAudioContext
 * so users always have working background tracks with zero external broken links.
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
      let s = 0;
      if (presetId === 'whoosh') {
        const env = Math.sin((t / duration) * Math.PI);
        s = (Math.random() * 2 - 1) * env * 0.45 * Math.sin(2 * Math.PI * (220 + t * 500) * t);
      } else if (presetId === 'pop') {
        const env = Math.exp(-t * 24);
        s = Math.sin(2 * Math.PI * (340 + t * 900) * t) * env * 0.7;
      } else if (presetId === 'sparkle') {
        const env = Math.exp(-t * 3.2);
        s =
          (Math.sin(2 * Math.PI * 1046.5 * t) +
            Math.sin(2 * Math.PI * 1318.5 * t) +
            Math.sin(2 * Math.PI * 1567.9 * t)) *
          0.2 *
          env;
      } else {
        const env = Math.exp(-t * 36);
        s = (Math.random() * 2 - 1) * env * 0.6;
      }
      L[i] = s;
      R[i] = s;
    }
  } else {
    const chords =
      presetId === 'chill-lofi'
        ? [261.63, 329.63, 392.0, 493.88]
        : presetId === 'cinematic-rise'
          ? [196.0, 246.94, 293.66, 392.0]
          : [220.0, 261.63, 329.63, 440.0];
    const bpm = musicMeta?.bpm ?? 110;
    const beatSec = 60 / bpm;

    for (let i = 0; i < L.length; i++) {
      const t = i / sr;
      const chordIdx = Math.floor(t / (beatSec * 4)) % chords.length;
      const root = chords[chordIdx];
      const beatPhase = (t % beatSec) / beatSec;

      // Soft kick on beat
      const kickEnv = Math.exp(-beatPhase * 14);
      const kick = Math.sin(2 * Math.PI * (55 + 60 * Math.exp(-beatPhase * 20)) * t) * kickEnv * 0.34;

      // Warm pad chord
      const pad =
        (Math.sin(2 * Math.PI * root * t) * 0.14 +
          Math.sin(2 * Math.PI * root * 1.25 * t) * 0.11 +
          Math.sin(2 * Math.PI * root * 1.5 * t) * 0.1) *
        (0.7 + 0.3 * Math.sin(2 * Math.PI * 0.25 * t));

      // Arpeggio / hi-hat shimmer
      const arpNote = root * (1 + ((Math.floor(t / (beatSec / 2)) % 4) * 0.25));
      const arpEnv = Math.exp(-((t % (beatSec / 2)) / (beatSec / 2)) * 6);
      const arp = Math.sin(2 * Math.PI * arpNote * 2 * t) * arpEnv * 0.09;

      const fade = Math.min(1, t * 2) * Math.min(1, (duration - t) * 2);
      L[i] = Math.max(-0.95, Math.min(0.95, (kick + pad + arp) * fade));
      R[i] = Math.max(-0.95, Math.min(0.95, (kick + pad * 0.95 - arp * 0.85) * fade));
    }
  }

  const blob = encodeWavBlob(buf);
  const result = { url: URL.createObjectURL(blob), blob, duration };
  generatedMusicCache.set(presetId, result);
  return result;
}

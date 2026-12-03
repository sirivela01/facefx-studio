import { encodeWavBlob } from '@/noise-removal/aiNoiseRemover';

export const BUILTIN_SFX_PRESETS: { id: string; name: string; duration: number }[] = [
  { id: 'whoosh', name: 'Transition Whoosh', duration: 0.8 },
  { id: 'pop', name: 'Sticker Pop', duration: 0.35 },
  { id: 'sparkle', name: 'Magic Sparkle', duration: 1.2 },
  { id: 'shutter', name: 'Camera Shutter', duration: 0.3 },
];

const generatedAudioCache = new Map<string, { url: string; blob: Blob; duration: number }>();

/**
 * Synthesizes clean stereo sound effects locally via OfflineAudioContext.
 */
export async function generateBuiltInAudioTrack(
  presetId: string
): Promise<{ url: string; blob: Blob; duration: number }> {
  const cached = generatedAudioCache.get(presetId);
  if (cached) return cached;

  const sfxMeta = BUILTIN_SFX_PRESETS.find((s) => s.id === presetId);
  const duration = sfxMeta?.duration ?? 0.6;
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, Math.floor(sr * duration), sr);
  const buf = ctx.createBuffer(2, Math.floor(sr * duration), sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);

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

  const blob = encodeWavBlob(buf);
  const result = { url: URL.createObjectURL(blob), blob, duration };
  generatedAudioCache.set(presetId, result);
  return result;
}

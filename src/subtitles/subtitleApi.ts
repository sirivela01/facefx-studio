import { CoverHeadlineSuggestion, SubtitleCue, SubtitleLanguageCode } from '@/types/studio';
import { apiUrl } from '@/translation/translationApi';

export interface TranscribeSubtitlesResponse {
  ok: boolean;
  detectedLanguage: string;
  detectedLanguageName: string;
  provider: string;
  targetLanguage: string;
  cues: SubtitleCue[];
}

export interface GenerateCoverCopyResponse {
  ok: boolean;
  source: string;
  topicSummary: string;
  keywords: string[];
  suggestions: CoverHeadlineSuggestion[];
}

/**
 * Encodes mono 16kHz Float32Array samples into a tiny 16-bit PCM WAV Blob (~1.9 MB/min)
 * so subtitle AI uploads finish almost instantaneously over any connection.
 */
function encodeWav16kMono(samples: Float32Array, sampleRate = 16000): Blob {
  const numSamples = samples.length;
  const buf = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export async function extractFastAudioForAsr(videoBlobOrUrl: Blob | string): Promise<{
  blob: Blob;
  filename: string;
}> {
  const srcBlob =
    typeof videoBlobOrUrl === 'string'
      ? await (await fetch(videoBlobOrUrl)).blob()
      : videoBlobOrUrl;

  try {
    const arr = await srcBlob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const tmpCtx = new AudioCtx();
    const decoded = await tmpCtx.decodeAudioData(arr.slice(0));
    await tmpCtx.close().catch(() => {});

    const targetRate = 16000;
    const targetLen = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, targetLen, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const wavBlob = encodeWav16kMono(rendered.getChannelData(0), targetRate);
    return { blob: wavBlob, filename: 'speech_audio_16k.wav' };
  } catch {
    // Fall back to direct media upload (server FFmpeg will extract the audio cleanly)
    return {
      blob: srcBlob,
      filename: srcBlob.type.includes('mp4') ? 'video.mp4' : 'video.webm',
    };
  }
}

export async function generateSubtitlesFromMedia(params: {
  mediaSource: Blob | string;
  language: SubtitleLanguageCode;
  bilingualMode: boolean;
  spokenHint?: string;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<TranscribeSubtitlesResponse> {
  params.onProgress?.(12, 'Extracting clean 16kHz speech audio...');
  const { blob, filename } = await extractFastAudioForAsr(params.mediaSource);

  params.onProgress?.(35, 'Uploading audio & running Whisper speech recognition...');
  const form = new FormData();
  form.append('media', blob, filename);
  form.append('language', params.language);
  form.append('bilingualMode', String(params.bilingualMode));
  form.append('spokenHint', params.spokenHint || 'auto');

  const res = await fetch(apiUrl('/api/ai-studio/transcribe-subtitles'), {
    method: 'POST',
    body: form,
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    if (text.trimStart().startsWith('<')) {
      throw new Error(
        'Backend API unavailable on static host. Connect your FaceFX Node Web Service URL in Settings.'
      );
    }
    throw new Error(`Subtitle API returned invalid response (HTTP ${res.status}).`);
  }
  if (!res.ok) {
    throw new Error((parsed as { error?: string } | null)?.error || `Subtitle request failed (${res.status})`);
  }

  params.onProgress?.(100, 'Telugu subtitles synchronized!');
  return parsed as TranscribeSubtitlesResponse;
}

export async function generateAiCoverCopyFromTranscript(params: {
  transcriptText: string;
  mood?: string;
}): Promise<GenerateCoverCopyResponse> {
  const res = await fetch(apiUrl('/api/ai-studio/generate-cover-copy'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const text = await res.text();
  const parsed = text ? (JSON.parse(text) as GenerateCoverCopyResponse & { error?: string }) : null;
  if (!res.ok || !parsed) {
    throw new Error(parsed?.error || `Cover AI request failed (${res.status})`);
  }
  return parsed;
}

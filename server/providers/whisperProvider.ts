import fs from 'node:fs';
import path from 'node:path';
import { SERVER_CONFIG } from '../config.js';
import { normalizeLanguageCode } from '../languages.js';
import { TranscriptSegment } from '../types.js';
import { fetchWithTimeoutRetry } from '../utils/concurrency.js';

export interface WhisperTranscriptionResult {
  languageCode: string;
  languageName: string;
  segments: TranscriptSegment[];
  provider: 'openai_whisper' | 'gemini_multimodal';
}

export async function transcribeAudio(
  audioMp3Path: string,
  durationSec: number,
  languageHint?: string
): Promise<WhisperTranscriptionResult> {
  if (SERVER_CONFIG.openaiApiKey) {
    return transcribeWithOpenAIWhisper(audioMp3Path, durationSec, languageHint);
  }
  if (SERVER_CONFIG.geminiApiKey) {
    return transcribeWithGeminiFallback(audioMp3Path, durationSec, languageHint);
  }
  throw new Error(
    'Speech recognition requires OPENAI_API_KEY (Whisper) or GEMINI_API_KEY configured in server environment variables.'
  );
}

async function transcribeWithOpenAIWhisper(
  audioMp3Path: string,
  durationSec: number,
  languageHint?: string
): Promise<WhisperTranscriptionResult> {
  const bytes = fs.readFileSync(audioMp3Path);
  const blob = new Blob([bytes], { type: 'audio/mpeg' });
  const form = new FormData();
  form.append('file', blob, path.basename(audioMp3Path));
  form.append('model', 'whisper-1');
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'segment');
  if (languageHint && languageHint !== 'auto') {
    form.append('language', normalizeLanguageCode(languageHint).code);
  }

  const res = await fetchWithTimeoutRetry(
    'https://api.openai.com/v1/audio/transcriptions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SERVER_CONFIG.openaiApiKey}`,
      },
      body: form,
    },
    { timeoutMs: 75_000, maxRetries: 2 }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Whisper API error (${res.status}): ${errText.slice(0, 400)}`);
  }

  const json = (await res.json()) as {
    language?: string;
    text?: string;
    segments?: Array<{ id?: number; start?: number; end?: number; text?: string }>;
  };

  const lang = normalizeLanguageCode(json.language || languageHint || 'en');
  const rawSegments = json.segments ?? [];
  const segments: TranscriptSegment[] =
    rawSegments.length > 0
      ? rawSegments
          .map((s, idx) => ({
            id: idx,
            start: Math.max(0, Number(s.start ?? 0)),
            end: Math.max(Number(s.start ?? 0) + 0.25, Number(s.end ?? durationSec)),
            text: (s.text ?? '').trim(),
          }))
          .filter((s) => s.text.length > 0)
      : (json.text ?? '').trim()
        ? [{ id: 0, start: 0, end: Math.max(1, durationSec), text: (json.text ?? '').trim() }]
        : [];

  if (segments.length === 0) {
    throw new Error('Whisper detected no spoken dialogue in this video.');
  }

  return {
    languageCode: lang.code,
    languageName: lang.label,
    segments,
    provider: 'openai_whisper',
  };
}

async function transcribeWithGeminiFallback(
  audioMp3Path: string,
  durationSec: number,
  languageHint?: string
): Promise<WhisperTranscriptionResult> {
  const b64 = fs.readFileSync(audioMp3Path).toString('base64');
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    SERVER_CONFIG.geminiApiKey
  )}`;

  const prompt = [
    'Transcribe the spoken audio accurately with timestamps.',
    languageHint && languageHint !== 'auto'
      ? `Spoken language hint: ${languageHint}.`
      : 'Detect the primary spoken language automatically.',
    `Total audio duration is ${durationSec.toFixed(2)} seconds.`,
    'Return ONLY JSON with shape:',
    '{"languageCode":"<ISO-639-1 e.g. te, en, hi, ta, kn, ml, bn>","segments":[{"start":0.0,"end":3.2,"text":"..."}]}',
  ].join('\n');

  const res = await fetchWithTimeoutRetry(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inlineData: { mimeType: 'audio/mpeg', data: b64 } },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      }),
    },
    { timeoutMs: 75_000, maxRetries: 2 }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini Speech Recognition error (${res.status}): ${errText.slice(0, 400)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = JSON.parse(rawText) as {
    languageCode?: string;
    segments?: Array<{ start?: number; end?: number; text?: string }>;
  };

  const lang = normalizeLanguageCode(parsed.languageCode || languageHint || 'en');
  const segments: TranscriptSegment[] = (parsed.segments ?? [])
    .map((s, idx) => ({
      id: idx,
      start: Math.max(0, Number(s.start ?? 0)),
      end: Math.min(durationSec, Math.max(Number(s.start ?? 0) + 0.3, Number(s.end ?? durationSec))),
      text: (s.text ?? '').trim(),
    }))
    .filter((s) => s.text.length > 0);

  if (segments.length === 0) {
    throw new Error('Speech recognition detected no spoken dialogue in this video.');
  }

  return {
    languageCode: lang.code,
    languageName: lang.label,
    segments,
    provider: 'gemini_multimodal',
  };
}

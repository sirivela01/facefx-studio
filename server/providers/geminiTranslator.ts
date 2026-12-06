import { SERVER_CONFIG } from '../config.js';
import { getLanguageByCode } from '../languages.js';
import { getCachedTranslation, setCachedTranslation } from '../storage/store.js';
import { TranscriptSegment, TranslatedSegment } from '../types.js';

export async function translateSegmentsWithGemini(
  segments: TranscriptSegment[],
  sourceLangCode: string,
  targetLangCode: string
): Promise<TranslatedSegment[]> {
  const srcLang = getLanguageByCode(sourceLangCode);
  const tgtLang = getLanguageByCode(targetLangCode);

  if (srcLang.code === tgtLang.code) {
    return segments.map((s) => ({ ...s, translatedText: s.text }));
  }

  if (!SERVER_CONFIG.geminiApiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in server environment variables. Translation cannot run without a real API key.'
    );
  }

  const results: Array<TranslatedSegment | null> = segments.map((s) => {
    const cached = getCachedTranslation(s.text, srcLang.code, tgtLang.code);
    return cached ? { ...s, translatedText: cached } : null;
  });

  const missing = segments
    .map((s, idx) => ({ s, idx }))
    .filter(({ idx }) => results[idx] === null);

  if (missing.length === 0) {
    return results as TranslatedSegment[];
  }

  // Batch up to 35 segments per Gemini request for accuracy and speed
  const BATCH_SIZE = 35;
  for (let offset = 0; offset < missing.length; offset += BATCH_SIZE) {
    const chunk = missing.slice(offset, offset + BATCH_SIZE);
    const payload = chunk.map(({ s }) => ({
      id: s.id,
      durationSec: Number(Math.max(0.4, s.end - s.start).toFixed(2)),
      text: s.text,
    }));

    const prompt = [
      `You are a professional dubbing & subtitle translator for video content.`,
      `Translate each segment from ${srcLang.label} (${srcLang.code}) into natural, idiomatic ${tgtLang.label} (${tgtLang.nativeLabel}, code: ${tgtLang.code}).`,
      `Rules:`,
      `1. Preserve the speaker's emotion, tone, emphasis, and conversational style.`,
      `2. Keep spoken length concise so it fits naturally within each segment's durationSec without sounding rushed.`,
      `3. Use native script for ${tgtLang.label} (unless English loanwords are standard in natural speech).`,
      `4. Return ONLY a valid JSON array matching input IDs: [{"id": number, "translatedText": string}].`,
      ``,
      `Segments JSON:`,
      JSON.stringify(payload),
    ].join('\n');

    const translatedItems = await callGeminiJsonArray(prompt);
    const byId = new Map<number, string>();
    for (const item of translatedItems) {
      if (typeof item.id === 'number' && typeof item.translatedText === 'string') {
        byId.set(item.id, item.translatedText.trim());
      }
    }

    for (const { s, idx } of chunk) {
      const textOut = byId.get(s.id);
      if (!textOut) {
        throw new Error(`Gemini omitted translated output for segment ${s.id} (${tgtLang.label}).`);
      }
      setCachedTranslation(s.text, srcLang.code, tgtLang.code, textOut);
      results[idx] = { ...s, translatedText: textOut };
    }
  }

  return results as TranslatedSegment[];
}

async function callGeminiJsonArray(
  prompt: string
): Promise<Array<{ id: number; translatedText: string }>> {
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastError = 'Unknown Gemini error';

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      SERVER_CONFIG.geminiApiKey
    )}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.25,
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      lastError = `Gemini (${model}) HTTP ${res.status}: ${errBody.slice(0, 300)}`;
      if (res.status === 404) continue;
      throw new Error(lastError);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) {
      lastError = `Gemini (${model}) returned an empty response.`;
      continue;
    }

    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed as Array<{ id: number; translatedText: string }>;
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { segments?: unknown[] }).segments)
    ) {
      return (parsed as { segments: Array<{ id: number; translatedText: string }> }).segments;
    }
    lastError = `Gemini (${model}) returned non-array JSON.`;
  }

  throw new Error(lastError);
}

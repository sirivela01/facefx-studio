import { SERVER_CONFIG } from '../config.js';
import { getLanguageByCode } from '../languages.js';
import { getCachedTranslation, setCachedTranslation } from '../storage/store.js';
import { TranscriptSegment, TranslatedSegment } from '../types.js';
import { fetchWithTimeoutRetry, runWithConcurrency } from '../utils/concurrency.js';

/**
 * Translates all target languages in a single batched Gemini API call whenever possible
 * (6x faster than sequential per-language calls), leveraging SHA-256 segment caching
 * and falling back to parallel per-language calls if any target was omitted.
 */
export async function translateAllLanguagesWithGemini(
  segments: TranscriptSegment[],
  sourceLangCode: string,
  targetLangCodes: string[]
): Promise<Map<string, TranslatedSegment[]>> {
  const srcLang = getLanguageByCode(sourceLangCode);
  const outputMap = new Map<string, TranslatedSegment[]>();
  const uniqueTargets = Array.from(new Set(targetLangCodes.map((c) => getLanguageByCode(c).code)));

  if (uniqueTargets.length === 0) return outputMap;

  // Check cache first across every target language
  const uncachedTargets: string[] = [];
  for (const tgtCode of uniqueTargets) {
    if (tgtCode === srcLang.code) {
      outputMap.set(
        tgtCode,
        segments.map((s) => ({ ...s, translatedText: s.text }))
      );
      continue;
    }

    const cachedList: Array<TranslatedSegment | null> = segments.map((s) => {
      const hit = getCachedTranslation(s.text, srcLang.code, tgtCode);
      return hit ? { ...s, translatedText: hit } : null;
    });

    if (cachedList.every(Boolean)) {
      outputMap.set(tgtCode, cachedList as TranslatedSegment[]);
    } else {
      uncachedTargets.push(tgtCode);
    }
  }

  if (uncachedTargets.length === 0) return outputMap;

  if (!SERVER_CONFIG.geminiApiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in server environment variables. Translation cannot run without a real API key.'
    );
  }

  // Batch up to 25 segments × all uncached languages in 1 Gemini call
  const BATCH_SIZE = 25;
  const perLangSegments = new Map<string, Map<number, string>>();
  for (const code of uncachedTargets) {
    perLangSegments.set(code, new Map());
  }

  const targetListDesc = uncachedTargets
    .map((c) => {
      const l = getLanguageByCode(c);
      return `"${l.code}" (${l.label} / ${l.nativeLabel})`;
    })
    .join(', ');

  for (let offset = 0; offset < segments.length; offset += BATCH_SIZE) {
    const chunk = segments.slice(offset, offset + BATCH_SIZE);
    const payload = chunk.map((s) => ({
      id: s.id,
      durationSec: Number(Math.max(0.4, s.end - s.start).toFixed(2)),
      text: s.text,
    }));

    const prompt = [
      `You are a professional dubbing & subtitle translator for video content.`,
      `Translate every segment from ${srcLang.label} (${srcLang.code}) into ALL of these target languages: ${targetListDesc}.`,
      `Rules:`,
      `1. Preserve the speaker's emotion, tone, emphasis, and conversational style.`,
      `2. Keep spoken phrasing concise so it fits naturally within each segment's durationSec.`,
      `3. Use native script for each target language.`,
      `4. Return ONLY valid JSON with shape: {"translations":{"<langCode>":[{"id":number,"translatedText":string}]}}`,
      ``,
      `Segments JSON:`,
      JSON.stringify(payload),
    ].join('\n');

    try {
      const rawJson = await callGeminiJson(prompt);
      const translationsObj = (rawJson as { translations?: Record<string, Array<{ id: number; translatedText: string }>> })?.translations;
      if (translationsObj && typeof translationsObj === 'object') {
        for (const tgtCode of uncachedTargets) {
          const arr = translationsObj[tgtCode];
          if (!Array.isArray(arr)) continue;
          const mapForLang = perLangSegments.get(tgtCode)!;
          for (const item of arr) {
            if (typeof item?.id === 'number' && typeof item?.translatedText === 'string' && item.translatedText.trim()) {
              mapForLang.set(item.id, item.translatedText.trim());
            }
          }
        }
      }
    } catch {
      // Fall back below per missing language
    }
  }

  // Finalize and run parallel per-language fallback only for any missing segments
  const missingLanguages: string[] = [];
  for (const tgtCode of uncachedTargets) {
    const mapForLang = perLangSegments.get(tgtCode)!;
    const built: TranslatedSegment[] = [];
    let complete = true;
    for (const s of segments) {
      const cached = getCachedTranslation(s.text, srcLang.code, tgtCode);
      const textOut = cached || mapForLang.get(s.id);
      if (!textOut) {
        complete = false;
        break;
      }
      setCachedTranslation(s.text, srcLang.code, tgtCode, textOut);
      built.push({ ...s, translatedText: textOut });
    }
    if (complete) {
      outputMap.set(tgtCode, built);
    } else {
      missingLanguages.push(tgtCode);
    }
  }

  if (missingLanguages.length > 0) {
    await runWithConcurrency(missingLanguages, 3, async (tgtCode) => {
      const fallbackResult = await translateSegmentsWithGemini(segments, srcLang.code, tgtCode);
      outputMap.set(tgtCode, fallbackResult);
    });
  }

  return outputMap;
}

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
      `3. Use native script for ${tgtLang.label}.`,
      `4. Return ONLY a valid JSON array matching input IDs: [{"id": number, "translatedText": string}].`,
      ``,
      `Segments JSON:`,
      JSON.stringify(payload),
    ].join('\n');

    const parsed = await callGeminiJson(prompt);
    const translatedItems = Array.isArray(parsed)
      ? (parsed as Array<{ id: number; translatedText: string }>)
      : ((parsed as { segments?: Array<{ id: number; translatedText: string }> }).segments ?? []);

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

async function callGeminiJson(prompt: string): Promise<unknown> {
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastError = 'Unknown Gemini error';

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      SERVER_CONFIG.geminiApiKey
    )}`;
    const res = await fetchWithTimeoutRetry(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.25,
          },
        }),
      },
      { timeoutMs: 45_000, maxRetries: 2 }
    );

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

    return JSON.parse(raw) as unknown;
  }

  throw new Error(lastError);
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response } from 'express';
import multer from 'multer';
import { SERVER_CONFIG, getCapabilities } from '../config.js';
import { probeMedia, runFfmpeg } from '../ffmpeg/ffmpegRunner.js';
import { getLanguageByCode, normalizeLanguageCode } from '../languages.js';
import { getTmpDir } from '../storage/store.js';
import { fetchWithTimeoutRetry } from '../utils/concurrency.js';

export const aiStudioRouter = express.Router();

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, getTmpDir()),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.webm';
    cb(null, `aistudio_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: SERVER_CONFIG.maxUploadMb * 1024 * 1024 },
});

interface RawWordTiming {
  word: string;
  start: number;
  end: number;
}

interface RawSegmentTiming {
  start: number;
  end: number;
  text: string;
  words?: RawWordTiming[];
}

interface SubtitleCueOutput {
  id: string;
  start: number;
  end: number;
  text: string;
  secondaryText?: string;
  spokenText: string;
  words: RawWordTiming[];
}

const LANGUAGE_LABELS: Record<string, { name: string; native: string }> = {
  te: { name: 'Telugu', native: 'తెలుగు' },
  en: { name: 'English', native: 'English' },
  hi: { name: 'Hindi', native: 'हिन्दी' },
  ta: { name: 'Tamil', native: 'தமிழ்' },
  kn: { name: 'Kannada', native: 'ಕನ್ನಡ' },
  ml: { name: 'Malayalam', native: 'മലയാളം' },
};

async function callGeminiJson(prompt: string, inlineMp3B64?: string): Promise<unknown> {
  if (!SERVER_CONFIG.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment variables.');
  }
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastError = 'Unknown Gemini error';

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      SERVER_CONFIG.geminiApiKey
    )}`;
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    if (inlineMp3B64) {
      parts.push({ inlineData: { mimeType: 'audio/mpeg', data: inlineMp3B64 } });
    }
    const res = await fetchWithTimeoutRetry(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
        }),
      },
      { timeoutMs: 65_000, maxRetries: 2 }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      lastError = `Gemini (${model}) HTTP ${res.status}: ${errText.slice(0, 320)}`;
      if (res.status === 404) continue;
      throw new Error(lastError);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return JSON.parse(raw);
  }
  throw new Error(lastError);
}

async function recognizeSpeechWithWordTimings(
  mp3Path: string,
  durationSec: number,
  spokenHint?: string
): Promise<{
  languageCode: string;
  languageName: string;
  provider: string;
  segments: RawSegmentTiming[];
}> {
  if (SERVER_CONFIG.openaiApiKey) {
    const bytes = fs.readFileSync(mp3Path);
    const blob = new Blob([bytes], { type: 'audio/mpeg' });
    const form = new FormData();
    form.append('file', blob, path.basename(mp3Path));
    form.append('model', 'whisper-1');
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'segment');
    form.append('timestamp_granularities[]', 'word');
    if (spokenHint && spokenHint !== 'auto') {
      form.append('language', normalizeLanguageCode(spokenHint).code);
    }

    const res = await fetchWithTimeoutRetry(
      'https://api.openai.com/v1/audio/transcriptions',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${SERVER_CONFIG.openaiApiKey}` },
        body: form,
      },
      { timeoutMs: 75_000, maxRetries: 2 }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Whisper ASR error (${res.status}): ${errText.slice(0, 360)}`);
    }

    const json = (await res.json()) as {
      language?: string;
      text?: string;
      segments?: Array<{ start?: number; end?: number; text?: string }>;
      words?: Array<{ word?: string; start?: number; end?: number }>;
    };

    const lang = normalizeLanguageCode(json.language || spokenHint || 'te');
    const allWords: RawWordTiming[] = (json.words ?? [])
      .map((w) => ({
        word: (w.word ?? '').trim(),
        start: Math.max(0, Number(w.start ?? 0)),
        end: Math.max(Number(w.start ?? 0) + 0.08, Number(w.end ?? 0.2)),
      }))
      .filter((w) => w.word.length > 0);

    const rawSegs = json.segments ?? [];
    const segments: RawSegmentTiming[] =
      rawSegs.length > 0
        ? rawSegs
            .map((s) => {
              const st = Math.max(0, Number(s.start ?? 0));
              const en = Math.max(st + 0.25, Number(s.end ?? durationSec));
              const segWords = allWords.filter((w) => w.start >= st - 0.12 && w.end <= en + 0.12);
              return {
                start: st,
                end: en,
                text: (s.text ?? '').trim(),
                words: segWords.length > 0 ? segWords : undefined,
              };
            })
            .filter((s) => s.text.length > 0)
        : (json.text ?? '').trim()
          ? [
              {
                start: 0,
                end: Math.max(1, durationSec),
                text: (json.text ?? '').trim(),
                words: allWords.length > 0 ? allWords : undefined,
              },
            ]
          : [];

    if (segments.length === 0) {
      throw new Error('No clear spoken speech was detected in this video.');
    }

    return {
      languageCode: lang.code,
      languageName: lang.label,
      provider: 'openai_whisper',
      segments,
    };
  }

  if (SERVER_CONFIG.geminiApiKey) {
    const b64 = fs.readFileSync(mp3Path).toString('base64');
    const prompt = [
      'Transcribe ALL spoken dialogue accurately with precise start/end timestamps.',
      'The speaker may speak Telugu, English, or mixed Telugu-English (Tanglish).',
      'Write Telugu speech in natural Telugu script (తెలుగు లిపి) and preserve technical English words clearly.',
      'Do NOT invent sentences that were not spoken.',
      `Audio duration: ${durationSec.toFixed(2)}s.`,
      'Return ONLY JSON: {"languageCode":"te|en|hi|ta|kn|ml","segments":[{"start":0.0,"end":2.8,"text":"..."}]}',
    ].join('\n');

    const parsed = (await callGeminiJson(prompt, b64)) as {
      languageCode?: string;
      segments?: Array<{ start?: number; end?: number; text?: string }>;
    };
    const lang = normalizeLanguageCode(parsed.languageCode || spokenHint || 'te');
    const segs: RawSegmentTiming[] = (parsed.segments ?? [])
      .map((s) => ({
        start: Math.max(0, Number(s.start ?? 0)),
        end: Math.max(Number(s.start ?? 0) + 0.25, Number(s.end ?? durationSec)),
        text: (s.text ?? '').trim(),
      }))
      .filter((s) => s.text.length > 0);
    if (segs.length === 0) {
      throw new Error('No clear spoken speech was detected in this video.');
    }
    return {
      languageCode: lang.code,
      languageName: lang.label,
      provider: 'gemini_multimodal',
      segments: segs,
    };
  }

  throw new Error(
    'Subtitle AI requires OPENAI_API_KEY (Whisper) or GEMINI_API_KEY in server environment variables.'
  );
}

function alignWordsToText(text: string, start: number, end: number, sourceWords?: RawWordTiming[]): RawWordTiming[] {
  const tokens = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return [];
  const totalDur = Math.max(0.25, end - start);

  if (sourceWords && sourceWords.length === tokens.length) {
    return tokens.map((w, idx) => ({
      word: w,
      start: sourceWords[idx].start,
      end: sourceWords[idx].end,
    }));
  }

  // Weight duration proportionally by syllable/character length for smooth Telugu word sync
  const weights = tokens.map((t) => Math.max(2, t.length));
  const weightSum = weights.reduce((a, b) => a + b, 0) || tokens.length;
  let cursor = start;
  return tokens.map((word, idx) => {
    const sliceDur = (weights[idx] / weightSum) * totalDur;
    const wStart = cursor;
    const wEnd = idx === tokens.length - 1 ? end : Math.min(end, cursor + sliceDur);
    cursor = wEnd;
    return {
      word,
      start: Number(wStart.toFixed(3)),
      end: Number(Math.max(wStart + 0.06, wEnd).toFixed(3)),
    };
  });
}

function splitLongCue(cue: SubtitleCueOutput, maxWordsPerCue = 8): SubtitleCueOutput[] {
  const words = cue.text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWordsPerCue && cue.end - cue.start <= 4.2) {
    return [cue];
  }
  const chunksCount = Math.max(2, Math.ceil(words.length / maxWordsPerCue));
  const perChunk = Math.ceil(words.length / chunksCount);
  const totalDur = Math.max(0.4, cue.end - cue.start);
  const secWords = cue.secondaryText ? cue.secondaryText.trim().split(/\s+/).filter(Boolean) : [];
  const secPerChunk = Math.max(1, Math.ceil(secWords.length / chunksCount));

  const out: SubtitleCueOutput[] = [];
  for (let c = 0; c < chunksCount; c++) {
    const slice = words.slice(c * perChunk, (c + 1) * perChunk);
    if (slice.length === 0) continue;
    const fracStart = (c * perChunk) / words.length;
    const fracEnd = Math.min(1, ((c + 1) * perChunk) / words.length);
    const st = Number((cue.start + fracStart * totalDur).toFixed(3));
    const en = Number(Math.max(st + 0.35, cue.start + fracEnd * totalDur).toFixed(3));
    const chunkText = slice.join(' ');
    const chunkSec =
      secWords.length > 0
        ? secWords.slice(c * secPerChunk, (c + 1) * secPerChunk).join(' ')
        : undefined;
    const origWordSlice = cue.words.slice(c * perChunk, (c + 1) * perChunk);
    out.push({
      id: `${cue.id}_${c}`,
      start: st,
      end: en,
      text: chunkText,
      secondaryText: chunkSec || undefined,
      spokenText: cue.spokenText,
      words: alignWordsToText(chunkText, st, en, origWordSlice),
    });
  }
  return out;
}

/**
 * POST /api/ai-studio/transcribe-subtitles
 * Extracts clean audio, runs Whisper word+segment ASR, and refines natural Telugu / mixed Telugu-English subtitles.
 */
aiStudioRouter.post('/transcribe-subtitles', upload.single('media'), async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Missing multipart "media" video/audio file.' });
    return;
  }

  const targetLangRaw = String(req.body?.language || 'te').trim();
  const bilingualMode = String(req.body?.bilingualMode || 'false') === 'true' || targetLangRaw === 'te-en';
  const baseTargetLang = targetLangRaw === 'te-en' ? 'te' : targetLangRaw;
  const spokenHint = String(req.body?.spokenHint || 'auto').trim();
  const mp3Temp = path.join(getTmpDir(), `sub_asr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.mp3`);

  try {
    let durationSec = 10;
    try {
      const info = await probeMedia(file.path);
      if (!info.hasAudio) {
        res.status(400).json({ error: 'This video/recording contains no audio track for subtitle generation.' });
        return;
      }
      durationSec = info.durationSec;
    } catch {
      // Proceed to ffmpeg audio normalization directly if probe metadata is incomplete on browser WebM
    }

    await runFfmpeg([
      '-i',
      file.path,
      '-vn',
      '-acodec',
      'libmp3lame',
      '-ar',
      '16000',
      '-ac',
      '1',
      '-b:a',
      '64k',
      mp3Temp,
    ]);

    const asr = await recognizeSpeechWithWordTimings(mp3Temp, durationSec, spokenHint);
    const tgtMeta = LANGUAGE_LABELS[baseTargetLang] ?? {
      name: getLanguageByCode(baseTargetLang).label,
      native: getLanguageByCode(baseTargetLang).nativeLabel,
    };

    let cues: SubtitleCueOutput[] = asr.segments.map((seg, idx) => ({
      id: `cue_${Date.now()}_${idx}`,
      start: Number(seg.start.toFixed(3)),
      end: Number(seg.end.toFixed(3)),
      text: seg.text,
      spokenText: seg.text,
      words: alignWordsToText(seg.text, seg.start, seg.end, seg.words),
    }));

    // Native Telugu / Tanglish / Multilingual NLP contextual refinement via Gemini
    if (SERVER_CONFIG.geminiApiKey) {
      const BATCH = 28;
      for (let off = 0; off < cues.length; off += BATCH) {
        const chunk = cues.slice(off, off + BATCH);
        const prompt = [
          `You are a native ${tgtMeta.name} (${tgtMeta.native}) cinema/creator subtitle editor & NLP specialist.`,
          `Refine or translate these spoken ASR segments into natural, grammatically accurate ${tgtMeta.name} subtitles.`,
          baseTargetLang === 'te'
            ? `CRITICAL TELUGU RULES:
- Speakers often speak pure Telugu OR Telugu mixed with English (Tanglish / Romanized Telugu).
- Convert Telugu and Telugu-English meanings into natural, idiomatic Telugu script (తెలుగు లిపి) that sounds like a native Telugu speaker wrote it.
- Keep common modern/technical English words clean in script or natural Telugu-English usage where appropriate (e.g., AI, Camera, Focus, Studio) if natural in speech context.
- Fix ASR spelling mistakes and add clean punctuation (comma, full stop, exclamation when natural).`
            : `Write crisp, natural, grammatically accurate ${tgtMeta.name} (${tgtMeta.native}) subtitles preserving context and tone.`,
          `STRICT TRUTHFULNESS: Preserve ONLY what the speaker actually said in each segment. NEVER invent or hallucinate unspoken sentences.`,
          bilingualMode
            ? `Also provide "secondaryText" containing concise, accurate English subtitles for every segment.`
            : `Omit "secondaryText" unless needed.`,
          `Return ONLY JSON: {"cues":[{"idx":0,"text":"...","secondaryText":"optional"}]}`,
          `Input segments:`,
          JSON.stringify(chunk.map((c, j) => ({ idx: j, text: c.spokenText }))),
        ].join('\n');

        try {
          const parsed = (await callGeminiJson(prompt)) as {
            cues?: Array<{ idx?: number; text?: string; secondaryText?: string }>;
          };
          const arr = parsed.cues ?? [];
          for (const item of arr) {
            if (typeof item.idx === 'number' && typeof item.text === 'string' && item.text.trim()) {
              const targetCue = cues[off + item.idx];
              if (targetCue) {
                const cleanText = item.text.trim();
                targetCue.text = cleanText;
                if (typeof item.secondaryText === 'string' && item.secondaryText.trim()) {
                  targetCue.secondaryText = item.secondaryText.trim();
                }
                targetCue.words = alignWordsToText(cleanText, targetCue.start, targetCue.end, targetCue.words);
              }
            }
          }
        } catch {
          // Keep Whisper transcript intact if LLM refinement hits a transient error
        }
      }
    }

    // Split overly long sentences cleanly into readable subtitle segments
    const splitCues = cues.flatMap((c) => splitLongCue(c, 8));

    res.json({
      ok: true,
      detectedLanguage: asr.languageCode,
      detectedLanguageName: asr.languageName,
      provider: asr.provider,
      targetLanguage: baseTargetLang,
      cues: splitCues,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Subtitle generation failed.';
    res.status(500).json({ error: msg });
  } finally {
    fs.rmSync(file.path, { force: true });
    fs.rmSync(mp3Temp, { force: true });
  }
});

/**
 * POST /api/ai-studio/generate-cover-copy
 * Analyzes actual video transcript/subtitles and returns 7 categorized, non-clickbait Telugu cover headlines.
 */
aiStudioRouter.post('/generate-cover-copy', async (req: Request, res: Response) => {
  const transcriptText = String(req.body?.transcriptText || req.body?.subtitlesText || '').trim();
  const mood = String(req.body?.mood || 'auto').trim();
  const caps = getCapabilities();

  if (!transcriptText) {
    res.status(400).json({
      error: 'No speech transcript or subtitles provided. Generate Telugu Subtitles first or enter topic text.',
    });
    return;
  }

  if (caps.geminiConfigured) {
    try {
      const prompt = [
        'You are an award-winning Telugu cinema poster designer & YouTube/Instagram Reels creative director.',
        'Analyze the ACTUAL video transcript below and create 7 powerful, memorable Telugu cover headlines strictly faithful to the real meaning of the video.',
        'RULES:',
        '1. Every headline MUST directly reflect the real topic & message of the video. NEVER invent unrelated clickbait.',
        '2. Keep each teluguHeadline short & punchy (2 to 6 words, suitable for giant mobile cover typography, max 2 short lines using \\n).',
        '3. Ensure flawless Telugu Unicode spelling and grammar (తెలుగు లిపి).',
        '4. Provide exact 1-2 key Telugu words from each headline in "highlightWords" so they stand out in Gold/Red.',
        '5. Suggest an English supporting subtitle (3-6 words uppercase) and one matching templateId from:',
        '["dark-red-mass","cinematic-black-gold","telugu-historical","powerful-motivational","emotional-inspirational","futuristic-superhero","professional-podcast","warrior-cinematic","royal-red-gold","dark-blue-cinematic","minimal-professional","instagram-reel-impact"]',
        mood && mood !== 'auto' ? `Preferred mood emphasis: ${mood}` : '',
        'Return ONLY valid JSON:',
        '{"topicSummary":"...","keywords":["..."],"suggestions":[{"category":"Mass Elevation|Motivational|Historical|Emotional|Curiosity|One-Line Punch|Short Title","teluguHeadline":"...","englishSubtitle":"...","recommendedTemplateId":"...","highlightWords":["..."]}]}',
        '',
        'Actual Video Transcript / Subtitles:',
        transcriptText.slice(0, 6000),
      ].join('\n');

      const parsed = (await callGeminiJson(prompt)) as {
        topicSummary?: string;
        keywords?: string[];
        suggestions?: Array<{
          category?: string;
          teluguHeadline?: string;
          englishSubtitle?: string;
          recommendedTemplateId?: string;
          highlightWords?: string[];
        }>;
      };

      const validSuggestions = (parsed.suggestions ?? []).filter(
        (s) => typeof s.teluguHeadline === 'string' && s.teluguHeadline.trim().length > 0
      );

      if (validSuggestions.length > 0) {
        res.json({
          ok: true,
          source: 'gemini_nlp',
          topicSummary: parsed.topicSummary || '',
          keywords: parsed.keywords ?? [],
          suggestions: validSuggestions,
        });
        return;
      }
    } catch {
      // Fall through to deterministic transcript analyzer below if Gemini request fails
    }
  }

  // Deterministic content-faithful fallback strictly derived from the user's actual transcript lines
  const cleanLines = transcriptText
    .split(/\n+|(?<=[.!?।])\s+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3);
  const firstWords = (cleanLines[0] || transcriptText).split(/\s+/).slice(0, 5).join(' ');
  const keyWords = Array.from(
    new Set(
      transcriptText
        .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((w) => Array.from(w).length >= 3)
    )
  ).slice(0, 5);

  res.json({
    ok: true,
    source: 'transcript_extractor',
    topicSummary: firstWords,
    keywords: keyWords,
    suggestions: [
      {
        category: 'Mass Elevation',
        teluguHeadline: firstWords,
        englishSubtitle: 'TRUE WORDS • REAL POWER',
        recommendedTemplateId: 'dark-red-mass',
        highlightWords: keyWords.slice(0, 2),
      },
      {
        category: 'Motivational',
        teluguHeadline: cleanLines[1]?.split(/\s+/).slice(0, 5).join(' ') || firstWords,
        englishSubtitle: 'MINDSET THAT WINS',
        recommendedTemplateId: 'powerful-motivational',
        highlightWords: keyWords.slice(0, 2),
      },
      {
        category: 'One-Line Punch',
        teluguHeadline: keyWords.slice(0, 3).join(' ') || firstWords,
        englishSubtitle: 'LISTEN CAREFULLY',
        recommendedTemplateId: 'cinematic-black-gold',
        highlightWords: keyWords.slice(0, 1),
      },
    ],
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { SERVER_CONFIG } from '../config.js';
import { getLanguageByCode } from '../languages.js';
import { VoiceGenerationMode } from '../types.js';
import { fetchWithTimeoutRetry } from '../utils/concurrency.js';

export interface VoiceSynthesisResult {
  audioPath: string;
  voiceMode: VoiceGenerationMode;
}

/**
 * Isolates clean spoken voice from background music/noise via ElevenLabs Audio Isolation.
 */
export async function isolateVocalsWithElevenLabs(
  sourceAudioPath: string,
  outVocalsAudioPath: string
): Promise<void> {
  if (!SERVER_CONFIG.elevenlabsApiKey) {
    throw new Error('ELEVENLABS_API_KEY is required for neural vocal/music separation.');
  }

  const bytes = fs.readFileSync(sourceAudioPath);
  const ext = path.extname(sourceAudioPath).toLowerCase();
  const mime = ext === '.mp3' ? 'audio/mpeg' : 'audio/wav';
  const form = new FormData();
  form.append('audio', new Blob([bytes], { type: mime }), path.basename(sourceAudioPath));

  const res = await fetchWithTimeoutRetry(
    'https://api.elevenlabs.io/v1/audio-isolation',
    {
      method: 'POST',
      headers: {
        'xi-api-key': SERVER_CONFIG.elevenlabsApiKey,
      },
      body: form,
    },
    { timeoutMs: 60_000, maxRetries: 1 }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`ElevenLabs Audio Isolation failed (${res.status}): ${errText.slice(0, 350)}`);
  }

  const outBuf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outVocalsAudioPath, outBuf);
}

/**
 * Creates a consented temporary speaker voice clone in ElevenLabs from clean voice sample.
 */
export async function createConsentedSpeakerClone(
  sampleAudioPath: string,
  speakerName: string
): Promise<string> {
  if (!SERVER_CONFIG.elevenlabsApiKey) {
    throw new Error('ELEVENLABS_API_KEY is not configured for consent-based voice cloning.');
  }

  const bytes = fs.readFileSync(sampleAudioPath);
  const ext = path.extname(sampleAudioPath).toLowerCase();
  const mime = ext === '.mp3' ? 'audio/mpeg' : 'audio/wav';

  const form = new FormData();
  form.append('name', speakerName);
  form.append('files', new Blob([bytes], { type: mime }), path.basename(sampleAudioPath));
  form.append(
    'description',
    'Authorized temporary voice profile created with explicit speaker consent inside FaceFX Studio.'
  );

  const res = await fetchWithTimeoutRetry(
    'https://api.elevenlabs.io/v1/voices/add',
    {
      method: 'POST',
      headers: {
        'xi-api-key': SERVER_CONFIG.elevenlabsApiKey,
      },
      body: form,
    },
    { timeoutMs: 45_000, maxRetries: 1 }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`ElevenLabs Voice Clone failed (${res.status}): ${errText.slice(0, 350)}`);
  }

  const json = (await res.json()) as { voice_id?: string };
  if (!json.voice_id) {
    throw new Error('ElevenLabs Voice Clone response missing voice_id.');
  }
  return json.voice_id;
}

export async function deleteClonedVoice(voiceId: string): Promise<void> {
  if (!SERVER_CONFIG.elevenlabsApiKey || !voiceId) return;
  try {
    await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}`, {
      method: 'DELETE',
      headers: {
        'xi-api-key': SERVER_CONFIG.elevenlabsApiKey,
      },
    });
  } catch {
    // non-fatal cleanup
  }
}

/**
 * Generates translated speech for a segment:
 * 1) ElevenLabs `eleven_v3` with cloned voice (if consented & available)
 * 2) ElevenLabs `eleven_v3` stock licensed voice fallback (if consent omitted)
 * 3) Google Cloud TTS fallback (supports Telugu, Hindi, Tamil, Kannada, Malayalam, Bengali, etc.)
 * 4) OpenAI TTS fallback (only for OpenAI-supported languages)
 */
export async function synthesizeTranslatedSegment(params: {
  text: string;
  targetLanguageCode: string;
  outAudioBasePath: string; // extensionless base path
  clonedVoiceId?: string | null;
}): Promise<VoiceSynthesisResult> {
  const { text, targetLanguageCode, outAudioBasePath, clonedVoiceId } = params;
  const lang = getLanguageByCode(targetLanguageCode);

  if (SERVER_CONFIG.elevenlabsApiKey && lang.elevenV3Supported) {
    const voiceId = clonedVoiceId || SERVER_CONFIG.elevenlabsFallbackVoiceId;
    const mode: VoiceGenerationMode = clonedVoiceId ? 'elevenlabs_cloned' : 'elevenlabs_tts';
    const mp3Path = `${outAudioBasePath}.mp3`;

    const res = await fetchWithTimeoutRetry(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': SERVER_CONFIG.elevenlabsApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_v3',
          language_code: lang.code,
          voice_settings: {
            stability: 0.5,
            similarity_boost: clonedVoiceId ? 0.85 : 0.72,
            style: 0.25,
            use_speaker_boost: true,
          },
        }),
      },
      { timeoutMs: 45_000, maxRetries: 2 }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`ElevenLabs eleven_v3 TTS error (${res.status}): ${errText.slice(0, 350)}`);
    }

    fs.writeFileSync(mp3Path, Buffer.from(await res.arrayBuffer()));
    return { audioPath: mp3Path, voiceMode: mode };
  }

  if (SERVER_CONFIG.googleTtsApiKey) {
    const mp3Path = `${outAudioBasePath}.mp3`;
    const res = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(
        SERVER_CONFIG.googleTtsApiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { text },
          voice: { languageCode: lang.googleLocale, ssmlGender: 'NEUTRAL' },
          audioConfig: { audioEncoding: 'MP3', speakingRate: 1.0 },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Google TTS error (${res.status}): ${errText.slice(0, 350)}`);
    }

    const json = (await res.json()) as { audioContent?: string };
    if (!json.audioContent) {
      throw new Error('Google TTS returned empty audioContent.');
    }
    fs.writeFileSync(mp3Path, Buffer.from(json.audioContent, 'base64'));
    return { audioPath: mp3Path, voiceMode: 'google_tts' };
  }

  if (SERVER_CONFIG.openaiApiKey && lang.openaiTtsSupported) {
    const mp3Path = `${outAudioBasePath}.mp3`;
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SERVER_CONFIG.openaiApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini-tts',
        voice: 'alloy',
        input: text,
        response_format: 'mp3',
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`OpenAI TTS error (${res.status}): ${errText.slice(0, 350)}`);
    }
    fs.writeFileSync(mp3Path, Buffer.from(await res.arrayBuffer()));
    return { audioPath: mp3Path, voiceMode: 'openai_tts' };
  }

  throw new Error(
    `No TTS provider configured that supports ${lang.label} (${lang.code}). Configure ELEVENLABS_API_KEY (supports eleven_v3 for Telugu/Hindi/Tamil/Kannada/Malayalam/Bengali + voice cloning) or GOOGLE_TTS_API_KEY on the server.`
  );
}

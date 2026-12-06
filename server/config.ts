import fs from 'node:fs';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { ServerCapabilities } from './types.js';

export const SERVER_CONFIG = {
  port: Number(process.env.PORT || 3001),
  storageDir: path.resolve(process.env.UPLOAD_STORAGE_DIR || path.join(process.cwd(), 'server-data')),
  distDir: path.resolve(process.env.DIST_DIR || path.join(process.cwd(), 'dist')),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 500),
  cleanupMaxAgeMs: Number(process.env.CLEANUP_MAX_AGE_HOURS || 48) * 3600 * 1000,
  openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  elevenlabsApiKey: (process.env.ELEVENLABS_API_KEY || '').trim(),
  elevenlabsFallbackVoiceId: (process.env.ELEVENLABS_FALLBACK_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL').trim(), // Sarah - multilingual default stock voice
  googleTtsApiKey: (process.env.GOOGLE_TTS_API_KEY || '').trim(),
  ffmpegPath: String(process.env.FFMPEG_PATH || (ffmpegStatic as unknown as string) || 'ffmpeg').trim(),
  ffprobePath: String(process.env.FFPROBE_PATH || ffprobeStatic?.path || 'ffprobe').trim(),
};

export function getCapabilities(): ServerCapabilities {
  const ffmpegExists =
    SERVER_CONFIG.ffmpegPath === 'ffmpeg' || fs.existsSync(SERVER_CONFIG.ffmpegPath);
  const eleven = Boolean(SERVER_CONFIG.elevenlabsApiKey);
  return {
    ffmpegReady: ffmpegExists,
    whisperConfigured: Boolean(SERVER_CONFIG.openaiApiKey),
    geminiConfigured: Boolean(SERVER_CONFIG.geminiApiKey),
    elevenlabsConfigured: eleven,
    googleTtsConfigured: Boolean(SERVER_CONFIG.googleTtsApiKey),
    voiceCloningAvailable: eleven,
    backgroundMusicSeparationAvailable: eleven,
    maxUploadMb: SERVER_CONFIG.maxUploadMb,
  };
}

export interface TranslationLanguageDef {
  code: string;
  iso639_2: string;
  label: string;
  nativeLabel: string;
  googleLocale: string;
  elevenV3Supported: boolean;
  openaiTtsSupported: boolean;
}

export interface TranslationCapabilities {
  ffmpegReady: boolean;
  whisperConfigured: boolean;
  geminiConfigured: boolean;
  elevenlabsConfigured: boolean;
  googleTtsConfigured: boolean;
  voiceCloningAvailable: boolean;
  backgroundMusicSeparationAvailable: boolean;
  maxUploadMb: number;
}

export interface TranslatedSegmentClient {
  id: number;
  start: number;
  end: number;
  text: string;
  translatedText: string;
}

export interface TranslationTrackInfo {
  code: string;
  languageCode: string;
  iso639_2: string;
  label: string;
  type: 'original' | 'translated' | 'original_music';
  isDefault: boolean;
  audioUrl: string;
  downloadSingleUrl: string;
  voiceMode: 'original' | 'elevenlabs_cloned' | 'elevenlabs_tts' | 'google_tts' | 'openai_tts';
  m4aFileName: string;
  segments?: TranslatedSegmentClient[];
  notes?: string;
}

export interface SeparationReportClient {
  preservedBackgroundMusic: boolean;
  method: 'elevenlabs_audio_isolation' | 'none' | 'unavailable';
  explanation: string;
  musicEnergyDb?: number;
}

export interface UploadedVideoInfo {
  videoId: string;
  filename: string;
  durationSec: number;
  width: number;
  height: number;
  videoCodec: string;
  hasAudio: boolean;
  sourcePreviewUrl: string;
  streamUrl: string;
  capabilities: TranslationCapabilities;
}

export interface TranslationJobStatus {
  jobId: string;
  videoId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  stage: string;
  progress: number;
  targetLanguages: string[];
  originalLanguage?: string;
  originalLanguageName?: string;
  separationReport?: SeparationReportClient;
  completedLanguages: string[];
  error?: string;
  tracks?: TranslationTrackInfo[];
  hlsReady?: boolean;
  mkvReady?: boolean;
  mp4Ready?: boolean;
  published?: boolean;
}

export interface VideoLanguagesResponse {
  videoId: string;
  filename: string;
  durationSec: number;
  width: number;
  height: number;
  originalLanguage: string;
  originalLanguageName: string;
  published: boolean;
  hlsReady: boolean;
  mkvReady: boolean;
  mp4Ready: boolean;
  hlsMasterUrl: string;
  sourcePreviewUrl: string;
  downloadAllMkvUrl: string;
  downloadAllMp4Url: string;
  separationReport?: SeparationReportClient;
  transcriptSegments: Array<{ id: number; start: number; end: number; text: string }>;
  tracks: TranslationTrackInfo[];
}

export interface PublishedVideoSummary {
  videoId: string;
  filename: string;
  durationSec: number;
  width: number;
  height: number;
  originalLanguage: string;
  originalLanguageName: string;
  published: boolean;
  hlsReady: boolean;
  trackCount: number;
  tracks: Array<{ code: string; label: string; type: string; isDefault: boolean }>;
  streamUrl: string;
  sourcePreviewUrl: string;
  updatedAt: number;
}

const API_BASE_STORAGE_KEY = 'facefx_backend_api_url';

export function getApiBaseUrl(): string {
  try {
    const saved = localStorage.getItem(API_BASE_STORAGE_KEY)?.trim();
    if (saved) return saved.replace(/\/+$/, '');
  } catch {
    // ignore storage errors
  }
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host === 'facefx-studio.onrender.com' || host === 'sirivela01.github.io') {
      return 'https://facefx-studio-api.onrender.com';
    }
  }
  return '';
}

export function setCustomApiBaseUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, '');
  try {
    if (clean) {
      localStorage.setItem(API_BASE_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(API_BASE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function apiUrl(pathOrRelative: string): string {
  if (/^https?:\/\//i.test(pathOrRelative)) return pathOrRelative;
  const base = getApiBaseUrl();
  const normalized = pathOrRelative.startsWith('/') ? pathOrRelative : `/${pathOrRelative}`;
  return `${base}${normalized}`;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    if (text.trimStart().startsWith('<')) {
      throw new Error(
        'STATIC_HOST_ONLY: This site is currently hosted on a Static Site (which cannot run /api routes or FFmpeg). Deploy the Node Web Service from render.yaml or connect its URL in Backend Settings.'
      );
    }
    throw new Error(
      `Backend API returned non-JSON response (HTTP ${res.status}). Make sure FaceFX backend server is running.`
    );
  }
  if (!res.ok) {
    const errMsg =
      (parsed as { error?: string } | null)?.error || `Request failed with HTTP ${res.status}`;
    throw new Error(errMsg);
  }
  return parsed as T;
}

export async function fetchTranslationCapabilities(): Promise<{
  capabilities: TranslationCapabilities;
  languages: TranslationLanguageDef[];
}> {
  const res = await fetch(apiUrl('/api/video-translation/capabilities'));
  return parseJsonOrThrow(res);
}

export async function fetchPublishedVideos(): Promise<{ videos: PublishedVideoSummary[] }> {
  const res = await fetch(apiUrl('/api/video-translation/videos'));
  return parseJsonOrThrow(res);
}

export function uploadVideoForTranslation(
  file: Blob,
  filename: string,
  onUploadProgress?: (pct: number) => void
): Promise<UploadedVideoInfo> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', apiUrl('/api/video-translation/upload'));

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onUploadProgress) {
        onUploadProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as UploadedVideoInfo & { error?: string };
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(new Error(parsed.error || `Upload failed with HTTP ${xhr.status}`));
        }
      } catch {
        reject(
          new Error(
            `Upload failed (HTTP ${xhr.status}). Ensure FaceFX Node Web Service is active.`
          )
        );
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading video to translation server.'));

    const form = new FormData();
    form.append('video', file, filename);
    xhr.send(form);
  });
}

export async function startTranslationGeneration(params: {
  videoId: string;
  targetLanguages: string[];
  sourceLanguageHint?: string;
  voiceCloneConsent: boolean;
  preserveBackgroundMusic: boolean;
}): Promise<TranslationJobStatus> {
  const res = await fetch(apiUrl('/api/video-translation/generate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function retryTranslationJob(jobId: string): Promise<TranslationJobStatus> {
  const res = await fetch(apiUrl(`/api/video-translation/retry/${encodeURIComponent(jobId)}`), {
    method: 'POST',
  });
  return parseJsonOrThrow(res);
}

export async function pollTranslationStatus(jobId: string): Promise<TranslationJobStatus> {
  const res = await fetch(apiUrl(`/api/video-translation/status/${encodeURIComponent(jobId)}`));
  return parseJsonOrThrow(res);
}

export async function fetchVideoLanguages(videoId: string): Promise<VideoLanguagesResponse> {
  const res = await fetch(apiUrl(`/api/video-translation/languages/${encodeURIComponent(videoId)}`));
  return parseJsonOrThrow(res);
}

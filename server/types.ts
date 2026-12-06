export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export type TrackType = 'original' | 'translated' | 'original_music';

export type VoiceGenerationMode =
  | 'original'
  | 'elevenlabs_cloned'
  | 'elevenlabs_tts'
  | 'google_tts'
  | 'openai_tts';

export interface LanguageDefinition {
  code: string; // ISO-639-1 e.g. 'te', 'en', 'hi'
  iso639_2: string; // ISO-639-2/B/T e.g. 'tel', 'eng', 'hin' for MKV/MP4/HLS
  label: string;
  nativeLabel: string;
  googleLocale: string;
  elevenV3Supported: boolean;
  openaiTtsSupported: boolean;
}

export interface TranscriptSegment {
  id: number;
  start: number;
  end: number;
  text: string;
}

export interface TranslatedSegment extends TranscriptSegment {
  translatedText: string;
}

export interface AudioTrackManifest {
  code: string; // e.g. 'te', 'en', 'hi', 'te-music'
  languageCode: string; // base ISO-639-1 language code
  iso639_2: string;
  label: string; // e.g. 'Telugu (Original)', 'English', 'Hindi'
  type: TrackType;
  isDefault: boolean;
  audioUrl: string;
  downloadSingleUrl: string;
  voiceMode: VoiceGenerationMode;
  m4aFileName: string;
  segments?: TranslatedSegment[];
  notes?: string;
}

export interface SeparationReport {
  preservedBackgroundMusic: boolean;
  method: 'elevenlabs_audio_isolation' | 'none' | 'unavailable';
  explanation: string;
  musicEnergyDb?: number;
}

export interface VideoTranslationMetadata {
  videoId: string;
  filename: string;
  originalPath: string;
  normalizedVideoPath?: string;
  durationSec: number;
  width: number;
  height: number;
  videoCodec: string;
  hasAudio: boolean;
  originalLanguage: string;
  originalLanguageName: string;
  published: boolean;
  hlsReady: boolean;
  mkvReady: boolean;
  mp4Ready: boolean;
  transcriptSegments: TranscriptSegment[];
  separationReport?: SeparationReport;
  tracks: AudioTrackManifest[];
  createdAt: number;
  updatedAt: number;
}

export interface TranslationJobState {
  jobId: string;
  videoId: string;
  status: JobStatus;
  stage: string;
  progress: number;
  targetLanguages: string[];
  sourceLanguageHint?: string;
  voiceCloneConsent: boolean;
  preserveBackgroundMusic: boolean;
  originalLanguage?: string;
  originalLanguageName?: string;
  separationReport?: SeparationReport;
  completedLanguages: string[];
  error?: string;
  retries: number;
  createdAt: number;
  updatedAt: number;
}

export interface ServerCapabilities {
  ffmpegReady: boolean;
  whisperConfigured: boolean;
  geminiConfigured: boolean;
  elevenlabsConfigured: boolean;
  googleTtsConfigured: boolean;
  voiceCloningAvailable: boolean;
  backgroundMusicSeparationAvailable: boolean;
  maxUploadMb: number;
}

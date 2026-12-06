import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Film,
  Globe,
  Languages,
  Loader2,
  Music,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import { MultiLanguagePlayer } from '@/components/MultiLanguagePlayer';
import {
  apiUrl,
  fetchPublishedVideos,
  fetchTranslationCapabilities,
  fetchVideoLanguages,
  getApiBaseUrl,
  pollTranslationStatus,
  PublishedVideoSummary,
  retryTranslationJob,
  setCustomApiBaseUrl,
  startTranslationGeneration,
  TranslationCapabilities,
  TranslationJobStatus,
  TranslationLanguageDef,
  UploadedVideoInfo,
  uploadVideoForTranslation,
  VideoLanguagesResponse,
} from '@/translation/translationApi';

const DEFAULT_LANG_GRID: TranslationLanguageDef[] = [
  { code: 'te', iso639_2: 'tel', label: 'Telugu', nativeLabel: 'తెలుగు', googleLocale: 'te-IN', elevenV3Supported: true, openaiTtsSupported: false },
  { code: 'en', iso639_2: 'eng', label: 'English', nativeLabel: 'English', googleLocale: 'en-US', elevenV3Supported: true, openaiTtsSupported: true },
  { code: 'hi', iso639_2: 'hin', label: 'Hindi', nativeLabel: 'हिन्दी', googleLocale: 'hi-IN', elevenV3Supported: true, openaiTtsSupported: true },
  { code: 'ta', iso639_2: 'tam', label: 'Tamil', nativeLabel: 'தமிழ்', googleLocale: 'ta-IN', elevenV3Supported: true, openaiTtsSupported: true },
  { code: 'kn', iso639_2: 'kan', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', googleLocale: 'kn-IN', elevenV3Supported: true, openaiTtsSupported: false },
  { code: 'ml', iso639_2: 'mal', label: 'Malayalam', nativeLabel: 'മലയാളം', googleLocale: 'ml-IN', elevenV3Supported: true, openaiTtsSupported: false },
  { code: 'bn', iso639_2: 'ben', label: 'Bengali', nativeLabel: 'বাংলা', googleLocale: 'bn-IN', elevenV3Supported: true, openaiTtsSupported: false },
  { code: 'mr', iso639_2: 'mar', label: 'Marathi', nativeLabel: 'मराठी', googleLocale: 'mr-IN', elevenV3Supported: true, openaiTtsSupported: false },
  { code: 'gu', iso639_2: 'guj', label: 'Gujarati', nativeLabel: 'ગુજરાતી', googleLocale: 'gu-IN', elevenV3Supported: true, openaiTtsSupported: false },
  { code: 'pa', iso639_2: 'pan', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', googleLocale: 'pa-IN', elevenV3Supported: true, openaiTtsSupported: false },
  { code: 'es', iso639_2: 'spa', label: 'Spanish', nativeLabel: 'Español', googleLocale: 'es-ES', elevenV3Supported: true, openaiTtsSupported: true },
  { code: 'fr', iso639_2: 'fra', label: 'French', nativeLabel: 'Français', googleLocale: 'fr-FR', elevenV3Supported: true, openaiTtsSupported: true },
  { code: 'de', iso639_2: 'deu', label: 'German', nativeLabel: 'Deutsch', googleLocale: 'de-DE', elevenV3Supported: true, openaiTtsSupported: true },
  { code: 'ja', iso639_2: 'jpn', label: 'Japanese', nativeLabel: '日本語', googleLocale: 'ja-JP', elevenV3Supported: true, openaiTtsSupported: true },
  { code: 'ko', iso639_2: 'kor', label: 'Korean', nativeLabel: '한국어', googleLocale: 'ko-KR', elevenV3Supported: true, openaiTtsSupported: true },
  { code: 'ar', iso639_2: 'ara', label: 'Arabic', nativeLabel: 'العربية', googleLocale: 'ar-XA', elevenV3Supported: true, openaiTtsSupported: true },
];

export const VideoTranslationPage: React.FC = () => {
  const { project, showToast } = useStudio();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [capabilities, setCapabilities] = useState<TranslationCapabilities | null>(null);
  const [serverReachable, setServerReachable] = useState<boolean | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [languages, setLanguages] = useState<TranslationLanguageDef[]>(DEFAULT_LANG_GRID);
  const [publishedList, setPublishedList] = useState<PublishedVideoSummary[]>([]);

  const [apiUrlDraft, setApiUrlDraft] = useState(getApiBaseUrl());
  const [showApiConfig, setShowApiConfig] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [activeVideo, setActiveVideo] = useState<UploadedVideoInfo | null>(null);
  const [videoDetails, setVideoDetails] = useState<VideoLanguagesResponse | null>(null);

  // Translation configuration state
  const [sourceHint, setSourceHint] = useState('auto');
  const [selectedTargets, setSelectedTargets] = useState<string[]>(['en', 'hi', 'ta', 'kn', 'ml', 'bn']);
  const [voiceCloneConsent, setVoiceCloneConsent] = useState(true);
  const [preserveBgMusic, setPreserveBgMusic] = useState(true);

  const [job, setJob] = useState<TranslationJobStatus | null>(null);
  const [playerLang, setPlayerLang] = useState<string>('te');
  const [singleDownloadLang, setSingleDownloadLang] = useState<string>('en');

  const refreshServerInfo = useCallback(async () => {
    try {
      const [capsRes, vidsRes] = await Promise.all([
        fetchTranslationCapabilities(),
        fetchPublishedVideos(),
      ]);
      setCapabilities(capsRes.capabilities);
      if (capsRes.languages.length > 0) setLanguages(capsRes.languages);
      setPublishedList(vidsRes.videos);
      setServerReachable(true);
      setServerError(null);
    } catch (err) {
      setServerReachable(false);
      setServerError(
        err instanceof Error ? err.message : 'Backend translation server is not reachable.'
      );
    }
  }, []);

  useEffect(() => {
    void refreshServerInfo();
  }, [refreshServerInfo]);

  const loadVideoById = useCallback(async (videoId: string) => {
    try {
      const details = await fetchVideoLanguages(videoId);
      setVideoDetails(details);
      const def = details.tracks.find((t) => t.isDefault) || details.tracks[0];
      if (def) setPlayerLang(def.code);
      const firstTranslated = details.tracks.find((t) => t.type === 'translated');
      if (firstTranslated) setSingleDownloadLang(firstTranslated.code);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load video languages');
    }
  }, [showToast]);

  // Poll running translation job
  useEffect(() => {
    if (!job || (job.status !== 'queued' && job.status !== 'processing')) return;
    const timer = window.setInterval(async () => {
      try {
        const next = await pollTranslationStatus(job.jobId);
        setJob(next);
        if (next.status === 'completed') {
          window.clearInterval(timer);
          await loadVideoById(next.videoId);
          await refreshServerInfo();
          showToast('Multi-language video ready & published!');
        } else if (next.status === 'failed') {
          window.clearInterval(timer);
        }
      } catch {
        // retry next tick
      }
    }, 750);
    return () => window.clearInterval(timer);
  }, [job, loadVideoById, refreshServerInfo, showToast]);

  const handleUploadFile = async (blob: Blob, filename: string) => {
    setUploading(true);
    setUploadPct(0);
    setJob(null);
    setServerError(null);
    try {
      const info = await uploadVideoForTranslation(blob, filename, setUploadPct);
      setActiveVideo(info);
      setCapabilities(info.capabilities);
      setServerReachable(true);
      await loadVideoById(info.videoId);
      showToast(`Uploaded "${filename}" (${info.durationSec.toFixed(1)}s)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Video upload failed.';
      setServerError(msg);
      showToast(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleUseProjectClip = async () => {
    const firstClip = project.clips[0];
    if (!firstClip?.objectUrl) {
      showToast('Record or upload a clip in Live Camera / Video Editor first.');
      return;
    }
    try {
      const res = await fetch(firstClip.objectUrl);
      const blob = await res.blob();
      const fname = firstClip.name.endsWith('.mp4') || firstClip.name.endsWith('.webm')
        ? firstClip.name
        : `${firstClip.name}.webm`;
      await handleUploadFile(blob, fname);
    } catch {
      showToast('Could not read active project clip.');
    }
  };

  const toggleLanguage = (code: string) => {
    setSelectedTargets((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleGenerate = async () => {
    const vid = activeVideo?.videoId || videoDetails?.videoId;
    if (!vid) {
      showToast('Upload a video first.');
      return;
    }
    if (selectedTargets.length === 0) {
      showToast('Select at least one target language.');
      return;
    }

    setServerError(null);
    try {
      const created = await startTranslationGeneration({
        videoId: vid,
        targetLanguages: selectedTargets,
        sourceLanguageHint: sourceHint === 'auto' ? undefined : sourceHint,
        voiceCloneConsent,
        preserveBackgroundMusic: preserveBgMusic,
      });
      setJob(created);
      showToast('Started multi-language translation pipeline...');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start translation.';
      setServerError(msg);
      showToast(msg);
    }
  };

  const handleRetry = async () => {
    if (!job) return;
    try {
      const retried = await retryTranslationJob(job.jobId);
      setJob(retried);
      showToast('Retrying translation job...');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Retry failed.');
    }
  };

  const currentVideoId = videoDetails?.videoId || activeVideo?.videoId || '';
  const activeTrackForTranscript = useMemo(() => {
    if (!videoDetails?.tracks) return undefined;
    return videoDetails.tracks.find((t) => t.code === playerLang) || videoDetails.tracks[0];
  }, [videoDetails, playerLang]);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadFile(f, f.name);
          e.target.value = '';
        }}
      />

      {/* Header & Server Capability Strip */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-cyan-500/25 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300 mb-1">
              <Languages className="w-4 h-4" />
              One Video • Multiple Languages • Seamless Netflix/YouTube Audio Switcher
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Multi-Language AI Video Dubbing Studio
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Upload one video (e.g. Telugu), generate English, Hindi, Tamil, Kannada, Malayalam &amp; Bengali tracks with consented speaker voice cloning, stream with instant audio switching, and download multi-audio MKV/MP4 files.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowApiConfig((s) => !s)}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-300 flex items-center gap-1.5"
            >
              <Server className="w-3.5 h-3.5 text-cyan-400" />
              Backend Settings
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="px-5 py-2.5 rounded-xl neon-gradient-btn text-white text-xs sm:text-sm font-bold shadow-neon flex items-center gap-2 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              {uploading ? `Uploading ${uploadPct}%...` : 'Upload Video'}
            </button>
            {project.clips.length > 0 && (
              <button
                onClick={() => void handleUseProjectClip()}
                disabled={uploading}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold text-white flex items-center gap-1.5"
              >
                <Film className="w-4 h-4 text-violet-400" />
                Use Active Clip
              </button>
            )}
          </div>
        </div>

        {/* Backend Status Pills */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={`px-2.5 py-1 rounded-full border font-semibold ${
              serverReachable
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
            }`}
          >
            {serverReachable ? 'Backend API Connected' : 'Backend API Offline / Static Host'}
          </span>
          {capabilities && (
            <>
              <span className={`px-2.5 py-1 rounded-full border ${capabilities.ffmpegReady ? 'bg-cyan-500/15 border-cyan-400/30 text-cyan-200' : 'bg-red-500/15 border-red-400/30 text-red-200'}`}>
                FFmpeg Multi-Track: {capabilities.ffmpegReady ? 'Ready' : 'Missing'}
              </span>
              <span className={`px-2.5 py-1 rounded-full border ${capabilities.whisperConfigured ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200' : 'bg-amber-500/15 border-amber-400/30 text-amber-200'}`}>
                Whisper ASR: {capabilities.whisperConfigured ? 'Configured' : 'Needs OPENAI_API_KEY'}
              </span>
              <span className={`px-2.5 py-1 rounded-full border ${capabilities.geminiConfigured ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200' : 'bg-amber-500/15 border-amber-400/30 text-amber-200'}`}>
                Gemini Translate: {capabilities.geminiConfigured ? 'Configured' : 'Needs GEMINI_API_KEY'}
              </span>
              <span className={`px-2.5 py-1 rounded-full border ${capabilities.elevenlabsConfigured ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200' : 'bg-amber-500/15 border-amber-400/30 text-amber-200'}`}>
                ElevenLabs v3 Voice Clone &amp; Music Sep: {capabilities.elevenlabsConfigured ? 'Configured' : 'Needs ELEVENLABS_API_KEY'}
              </span>
            </>
          )}
        </div>

        {/* Optional Backend URL config for static deployments */}
        {showApiConfig && (
          <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 flex flex-wrap items-end gap-3 text-xs">
            <label className="flex-1 min-w-[240px] space-y-1">
              <span className="text-zinc-300 font-medium">
                FaceFX Backend Server URL (leave blank on Render Web Service / local dev)
              </span>
              <input
                type="url"
                value={apiUrlDraft}
                onChange={(e) => setApiUrlDraft(e.target.value)}
                placeholder="https://facefx-studio.onrender.com"
                className="w-full bg-zinc-900 border border-white/15 rounded-xl px-3 py-2 text-white"
              />
            </label>
            <button
              onClick={() => {
                setCustomApiBaseUrl(apiUrlDraft);
                void refreshServerInfo();
                showToast('Updated Backend API URL');
              }}
              className="px-4 py-2 rounded-xl neon-gradient-btn text-white font-semibold"
            >
              Connect Server
            </button>
          </div>
        )}

        {serverError && (
          <div
            className={`p-3.5 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              serverError.includes('STATIC_HOST_ONLY')
                ? 'bg-amber-500/15 border-amber-400/35 text-amber-100'
                : 'bg-red-500/15 border-red-500/30 text-red-200'
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  serverError.includes('STATIC_HOST_ONLY') ? 'text-amber-400' : 'text-red-400'
                }`}
              />
              <div className="space-y-1">
                <div>{serverError.replace('STATIC_HOST_ONLY: ', '')}</div>
                {serverError.includes('STATIC_HOST_ONLY') && (
                  <div className="text-[11px] text-amber-200/85">
                    In Render Dashboard: deploy a <strong>Node Web Service</strong> (<code className="text-white">npm ci && npm run build</code> → <code className="text-white">npm start</code>) with <code className="text-white">OPENAI_API_KEY</code>, <code className="text-white">GEMINI_API_KEY</code>, and <code className="text-white">ELEVENLABS_API_KEY</code>, then paste its URL in <strong>Backend Settings</strong> (or open the Web Service URL directly).
                  </div>
                )}
              </div>
            </div>
            {serverError.includes('STATIC_HOST_ONLY') && (
              <button
                onClick={() => setShowApiConfig(true)}
                className="px-3.5 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-100 font-semibold shrink-0"
              >
                Enter Backend URL
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Language Selection, Voice Cloning Consent & Generation */}
        <div className="lg:col-span-5 space-y-5">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-400" />
                1. Configure Translation &amp; Voice
              </h2>
              {videoDetails && (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-200 font-semibold">
                  Orig: {videoDetails.originalLanguageName}
                </span>
              )}
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="text-zinc-300 font-medium">Original Spoken Language</span>
              <select
                value={sourceHint}
                onChange={(e) => setSourceHint(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white"
              >
                <option value="auto">Auto-Detect Automatically (Recommended • Whisper)</option>
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300 font-medium">
                  Select Target Audio Languages ({selectedTargets.length} selected)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setSelectedTargets(['en', 'hi', 'ta', 'kn', 'ml', 'bn'])}
                    className="px-2 py-1 rounded-lg bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 text-[11px] font-semibold"
                  >
                    Indian Pack
                  </button>
                  <button
                    onClick={() => setSelectedTargets([])}
                    className="px-2 py-1 rounded-lg bg-white/5 text-zinc-400 hover:text-white text-[11px]"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-56 overflow-y-auto pr-1">
                {languages.map((lang) => {
                  const picked = selectedTargets.includes(lang.code);
                  return (
                    <button
                      key={lang.code}
                      onClick={() => toggleLanguage(lang.code)}
                      className={`px-2.5 py-2 rounded-xl border text-left text-xs transition ${
                        picked
                          ? 'bg-cyan-500/20 border-cyan-400/50 text-white font-semibold'
                          : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="truncate">{lang.label}</div>
                      <div className="text-[10px] text-zinc-400 truncate">{lang.nativeLabel}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Consent-based Speaker Voice Cloning */}
            <label className="p-3 rounded-xl bg-violet-500/10 border border-violet-400/30 flex items-start gap-2.5 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={voiceCloneConsent}
                onChange={(e) => setVoiceCloneConsent(e.target.checked)}
                className="mt-0.5 accent-violet-500"
              />
              <div className="space-y-0.5">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Preserve Same Speaker&apos;s Voice (Explicit Consent)
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  I confirm I am the voice owner or have explicit permission to clone this speaker&apos;s pitch, tone, and speaking style via ElevenLabs <code className="text-cyan-300">eleven_v3</code> (falls back to licensed natural TTS if unchecked/unavailable).
                </p>
              </div>
            </label>

            {/* Background Music Preservation */}
            <label className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-start gap-2.5 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={preserveBgMusic}
                onChange={(e) => setPreserveBgMusic(e.target.checked)}
                className="mt-0.5 accent-cyan-500"
              />
              <div className="space-y-0.5">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-cyan-400" />
                  Separate &amp; Preserve Background Music
                </div>
                <p className="text-[11px] text-zinc-400">
                  Isolates spoken voice from background music and ducks music beneath translated audio. If clean separation isn&apos;t possible, reports the limitation instead of overlapping voices.
                </p>
              </div>
            </label>

            <button
              onClick={() => void handleGenerate()}
              disabled={!currentVideoId || job?.status === 'queued' || job?.status === 'processing'}
              className="w-full py-3 rounded-2xl neon-gradient-btn text-white font-bold text-sm shadow-neon flex items-center justify-center gap-2 disabled:opacity-45"
            >
              {job?.status === 'queued' || job?.status === 'processing' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating Languages ({job.progress}%)...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  Generate &amp; Publish Multi-Language Video
                </>
              )}
            </button>
          </div>

          {/* Pipeline Progress & Separation Status */}
          {job && (
            <div className="glass-panel rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Pipeline Progress</span>
                <span className="font-mono text-cyan-300 font-bold">{job.progress}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    job.status === 'failed' ? 'bg-red-500' : 'neon-gradient-btn'
                  }`}
                  style={{ width: `${job.progress}%` }}
                />
              </div>
              <div className="text-zinc-300">{job.stage}</div>

              {job.completedLanguages.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {job.completedLanguages.map((code) => (
                    <span
                      key={code}
                      className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-[10px] font-bold uppercase"
                    >
                      ✓ {code}
                    </span>
                  ))}
                </div>
              )}

              {job.status === 'failed' && job.error && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/30 text-red-200 space-y-2">
                  <div>{job.error}</div>
                  <button
                    onClick={() => void handleRetry()}
                    className="px-3 py-1.5 rounded-lg bg-red-500/25 hover:bg-red-500/35 text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Translation
                  </button>
                </div>
              )}

              {job.separationReport && (
                <div
                  className={`p-2.5 rounded-xl border text-[11px] ${
                    job.separationReport.preservedBackgroundMusic
                      ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                      : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                  }`}
                >
                  {job.separationReport.explanation}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Single Video Multi-Language Player + Multi-Audio Download Package */}
        <div className="lg:col-span-7 space-y-5">
          {videoDetails ? (
            <>
              <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display font-bold text-base sm:text-lg text-white truncate max-w-[320px]">
                        {videoDetails.filename}
                      </h2>
                      {videoDetails.published && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Published ({videoDetails.tracks.length} tracks)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Use ⚙ Settings → 🌐 Audio Language inside the player to switch audio instantaneously without restarting playback.
                    </p>
                  </div>
                </div>

                <MultiLanguagePlayer
                  videoId={videoDetails.videoId}
                  title={videoDetails.filename}
                  hlsMasterUrl={videoDetails.hlsMasterUrl}
                  sourcePreviewUrl={videoDetails.sourcePreviewUrl}
                  hlsReady={videoDetails.hlsReady}
                  tracks={videoDetails.tracks}
                  selectedLanguageCode={playerLang}
                  onSelectLanguage={setPlayerLang}
                />

                {/* Multi-Audio Package Downloads (MKV / MP4 / Single Language) */}
                {videoDetails.tracks.length > 0 && (
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-500/10 via-violet-500/10 to-transparent border border-cyan-400/25 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
                          <Download className="w-4 h-4 text-cyan-400" />
                          Download Multi-Language Video Package
                        </h3>
                        <p className="text-[11px] text-zinc-300 mt-0.5">
                          Contains 1 video stream + {videoDetails.tracks.length} discrete labeled audio tracks (compatible with VLC, MPV, Kodi &amp; modern media players).
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <a
                        href={apiUrl(videoDetails.downloadAllMkvUrl)}
                        download
                        className="px-4 py-2.5 rounded-xl neon-gradient-btn text-white text-xs font-bold shadow-neon flex items-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        Download Video with All Audio Languages (MKV)
                      </a>

                      <a
                        href={apiUrl(videoDetails.downloadAllMp4Url)}
                        download
                        className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5 text-cyan-400" />
                        Download Multi-Audio MP4
                      </a>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-zinc-300 font-medium">Download Single Language:</span>
                      <select
                        value={singleDownloadLang}
                        onChange={(e) => setSingleDownloadLang(e.target.value)}
                        className="bg-zinc-900 border border-white/15 rounded-xl px-2.5 py-1.5 text-white text-xs"
                      >
                        {videoDetails.tracks.map((t) => (
                          <option key={t.code} value={t.code}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <a
                        href={apiUrl(
                          `/api/video-translation/download/${videoDetails.videoId}?mode=single&language=${encodeURIComponent(
                            singleDownloadLang
                          )}&format=mp4`
                        )}
                        download
                        className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-cyan-200 font-semibold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download MP4 ({singleDownloadLang.toUpperCase()})
                      </a>
                    </div>
                  </div>
                )}

                {/* Individual Audio Tracks & Bilingual Subtitles Inspector */}
                {videoDetails.tracks.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <Volume2 className="w-4 h-4 text-violet-400" />
                        Available Audio Tracks
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {videoDetails.tracks.map((t) => (
                          <div
                            key={t.code}
                            className="p-2 rounded-xl bg-black/30 border border-white/5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-zinc-100 truncate">{t.label}</div>
                              <div className="text-[10px] text-zinc-400 truncate">
                                {t.voiceMode === 'elevenlabs_cloned'
                                  ? 'Consented Speaker Voice'
                                  : t.notes || t.voiceMode}
                              </div>
                            </div>
                            <a
                              href={apiUrl(`${t.audioUrl}?download=1`)}
                              download
                              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-cyan-300 text-[11px] font-semibold shrink-0"
                            >
                              .m4a
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-cyan-400" />
                        Timed Transcript ({activeTrackForTranscript?.label || 'Transcript'})
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {(activeTrackForTranscript?.segments || videoDetails.transcriptSegments).map((s) => (
                          <div key={s.id} className="p-2 rounded-xl bg-black/30 border border-white/5">
                            <div className="text-[10px] font-mono text-cyan-400">
                              {s.start.toFixed(1)}s – {s.end.toFixed(1)}s
                            </div>
                            <div className="text-zinc-200 mt-0.5">
                              {'translatedText' in s && typeof s.translatedText === 'string'
                                ? s.translatedText
                                : s.text}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="glass-panel rounded-2xl p-10 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl neon-gradient-btn flex items-center justify-center mx-auto shadow-neon">
                <Languages className="w-8 h-8 text-white" />
              </div>
              <h3 className="font-display text-xl font-bold text-white">
                Upload One Video to Begin Multi-Language Translation
              </h3>
              <p className="text-sm text-zinc-400 max-w-lg mx-auto">
                Upload any video (e.g. Telugu speech) or import your current FaceFX Studio recording. You&apos;ll get a single video player with live ⚙ Audio Language switching and downloadable multi-track MKV/MP4 packages.
              </p>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-6 py-3 rounded-2xl neon-gradient-btn text-white font-bold text-sm shadow-neon inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Upload Video File
              </button>
            </div>
          )}

          {/* Published Multi-Language Videos Library */}
          {publishedList.length > 0 && (
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-white">
                Published Multi-Language Videos ({publishedList.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {publishedList.map((v) => (
                  <button
                    key={v.videoId}
                    onClick={() => void loadVideoById(v.videoId)}
                    className={`p-3 rounded-xl border text-left transition ${
                      currentVideoId === v.videoId
                        ? 'bg-cyan-500/15 border-cyan-400/40'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-semibold text-xs text-white truncate">{v.filename}</div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      {v.originalLanguageName} • {v.trackCount} audio tracks • {v.durationSec.toFixed(1)}s
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

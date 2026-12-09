import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Captions,
  Download,
  FileText,
  Languages,
  LayoutTemplate,
  Loader2,
  Merge,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import {
  DEFAULT_SUBTITLE_CONFIG,
  SubtitleAnimationStyle,
  SubtitleConfig,
  SubtitleCue,
  SubtitleHighlightColor,
  SubtitleLanguageCode,
} from '@/types/studio';
import {
  SUBTITLE_LANGUAGES,
  SUBTITLE_TEMPLATES,
  TELUGU_FONT_OPTIONS,
  generateSrtContent,
  generateVttContent,
  mergeWithNextSubtitleCue,
  splitSubtitleCueAtMidpoint,
} from '@/subtitles/subtitleTemplates';
import { renderSubtitlesOnCanvas } from '@/subtitles/subtitleRenderer';
import { generateSubtitlesFromMedia } from '@/subtitles/subtitleApi';
import { triggerBlobDownload } from '@/recording/videoRecorder';

type SubTab = 'generate' | 'style' | 'timeline';

export const SubtitlesStudioPage: React.FC = () => {
  const { project, updateProject, uploadVideoFile, setNav, setExportModalOpen, showToast } = useStudio();
  const subCfg = project.subtitles ?? DEFAULT_SUBTITLE_CONFIG;
  const cues = project.subtitleCues ?? [];
  const mainClip = project.clips.find((c) => c.layer === 0) ?? project.clips[0] ?? null;

  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<SubTab>('generate');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(mainClip?.sourceDuration ?? 0);
  const [generating, setGenerating] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detectedInfo, setDetectedInfo] = useState<string | null>(null);
  const [spokenHint, setSpokenHint] = useState<'auto' | 'te' | 'en'>('auto');

  const updateSubCfg = useCallback(
    (patch: Partial<SubtitleConfig>) => {
      updateProject((p) => ({
        ...p,
        subtitles: { ...(p.subtitles ?? DEFAULT_SUBTITLE_CONFIG), ...patch },
      }));
    },
    [updateProject]
  );

  const setCues = useCallback(
    (next: SubtitleCue[]) => {
      updateProject((p) => ({
        ...p,
        subtitleCues: next,
      }));
    },
    [updateProject]
  );

  // Sync Canvas subtitle preview smoothly on play or seek
  useEffect(() => {
    const draw = () => {
      const video = videoRef.current;
      const canvas = overlayCanvasRef.current;
      if (!video || !canvas) return;
      const w = video.videoWidth || 1280;
      const h = video.videoHeight || 720;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      const t = video.currentTime || 0;
      setCurrentTime(t);
      renderSubtitlesOnCanvas(ctx, w, h, cues, subCfg, t);
    };

    draw();
    if (!isPlaying) return;
    let raf = 0;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, cues, subCfg]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = '';
    try {
      await uploadVideoFile(f, false);
      showToast(`Loaded "${f.name}" for Telugu Auto Subtitles`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load video');
    }
  };

  const handleGenerate = async () => {
    if (!mainClip) {
      showToast('Record a video in Live Camera or upload a video first.');
      return;
    }
    setErrorMsg(null);
    setGenerating(true);
    setProgressPct(5);
    setProgressMsg('Preparing video audio...');
    try {
      const res = await generateSubtitlesFromMedia({
        mediaSource: mainClip.objectUrl,
        language: subCfg.language,
        bilingualMode: subCfg.bilingualMode || subCfg.language === 'te-en',
        spokenHint,
        onProgress: (pct, msg) => {
          setProgressPct(pct);
          setProgressMsg(msg);
        },
      });
      setCues(res.cues);
      updateSubCfg({ enabled: true });
      setDetectedInfo(`Spoken: ${res.detectedLanguageName} • Provider: ${res.provider} • ${res.cues.length} cues`);
      setActiveTab('timeline');
      showToast(`Generated ${res.cues.length} synchronized Telugu subtitles!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Subtitle generation failed.';
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      setGenerating(false);
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const previewCue = (cue: SubtitleCue) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, cue.start + 0.02);
    setCurrentTime(v.currentTime);
    void v.play().catch(() => {});
    setIsPlaying(true);
  };

  const handleAddCue = () => {
    const start = Number(currentTime.toFixed(2));
    const end = Number((start + 2.5).toFixed(2));
    const newCue: SubtitleCue = {
      id: `cue_${Date.now()}`,
      start,
      end,
      text: 'కొత్త తెలుగు ఉపశీర్షిక',
      secondaryText: subCfg.bilingualMode ? 'New Telugu subtitle' : undefined,
    };
    const next = [...cues, newCue].sort((a, b) => a.start - b.start);
    setCues(next);
  };

  const handleDownloadSrt = () => {
    if (cues.length === 0) {
      showToast('No subtitles to export yet.');
      return;
    }
    const content = generateSrtContent(cues, subCfg.bilingualMode);
    const blob = new Blob(['\uFEFF' + content], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-telugu.srt`);
    showToast('Downloaded Telugu SRT subtitle file');
  };

  const handleDownloadVtt = () => {
    if (cues.length === 0) {
      showToast('No subtitles to export yet.');
      return;
    }
    const content = generateVttContent(cues, subCfg.bilingualMode);
    const blob = new Blob(['\uFEFF' + content], { type: 'text/vtt;charset=utf-8' });
    triggerBlobDownload(blob, `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-telugu.vtt`);
    showToast('Downloaded Telugu WebVTT subtitle file');
  };

  const openExport = (withSubtitles: boolean) => {
    if (!mainClip) {
      showToast('Add or record a video first.');
      return;
    }
    updateSubCfg({ enabled: withSubtitles });
    setExportModalOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <Captions className="w-6 h-6 text-red-400" />
            AI Telugu Auto Subtitles Studio
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Natural Telugu &amp; Telugu-English (Tanglish) speech recognition with word-by-word golden highlights, Notion/Noto Telugu typography &amp; permanent video burn-in.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4 text-cyan-400" />
            Upload Video
          </button>
          <button
            onClick={handleGenerate}
            disabled={generating || !mainClip}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg disabled:opacity-45 transition"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {cues.length > 0 ? 'Regenerate Telugu Subtitles' : 'Generate Telugu Subtitles'}
          </button>
          <button
            onClick={() => setNav('cover')}
            className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1.5"
          >
            <LayoutTemplate className="w-4 h-4" />
            AI Create Powerful Cover
          </button>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Live Synchronized Subtitle Video Preview + Exports */}
        <div className="xl:col-span-7 space-y-4">
          <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-[#050509] aspect-video flex items-center justify-center">
            {mainClip ? (
              <>
                <video
                  ref={videoRef}
                  src={mainClip.objectUrl}
                  playsInline
                  onLoadedMetadata={(e) => {
                    const vd = e.currentTarget.duration;
                    setDuration(Number.isFinite(vd) && vd > 0 ? vd : mainClip.sourceDuration);
                  }}
                  onEnded={() => setIsPlaying(false)}
                  onTimeUpdate={(e) => {
                    if (!isPlaying) setCurrentTime(e.currentTarget.currentTime);
                  }}
                  className="w-full h-full object-contain"
                />
                <canvas
                  ref={overlayCanvasRef}
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                />
              </>
            ) : (
              <div className="text-center p-8 space-y-3">
                <Captions className="w-12 h-12 text-red-400/70 mx-auto" />
                <div className="text-sm font-semibold text-white">No video loaded yet</div>
                <p className="text-xs text-zinc-400 max-w-sm">
                  Record a video in Live Camera or click Upload Video above to generate natural Telugu subtitles.
                </p>
              </div>
            )}
          </div>

          {/* Playback & Scrub Bar */}
          {mainClip && (
            <div className="glass-panel rounded-2xl p-3 flex items-center gap-3 text-xs">
              <button
                onClick={togglePlay}
                className="w-9 h-9 rounded-xl bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shrink-0"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <span className="font-mono text-zinc-300 w-16">{currentTime.toFixed(1)}s</span>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, duration)}
                step={0.05}
                value={currentTime}
                onChange={(e) => {
                  const t = parseFloat(e.target.value);
                  if (videoRef.current) videoRef.current.currentTime = t;
                  setCurrentTime(t);
                }}
                className="flex-1 h-1.5 bg-white/10 rounded-lg cursor-pointer"
              />
              <span className="font-mono text-zinc-400 w-14 text-right">{duration.toFixed(1)}s</span>
            </div>
          )}

          {/* Progress & Status */}
          {(generating || detectedInfo || errorMsg) && (
            <div className="glass-panel rounded-2xl p-3.5 space-y-2 text-xs">
              {generating && (
                <>
                  <div className="flex justify-between text-amber-200 font-medium">
                    <span>{progressMsg}</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-red-500 to-amber-400 transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </>
              )}
              {detectedInfo && !generating && (
                <div className="text-emerald-300 font-medium">{detectedInfo}</div>
              )}
              {errorMsg && <div className="text-red-300">{errorMsg}</div>}
            </div>
          )}

          {/* Export Options (A, B, C, D) */}
          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="text-xs font-semibold text-zinc-200 flex items-center justify-between">
              <span>Export Video &amp; Subtitles</span>
              <span className="text-[11px] text-zinc-400">{cues.length} subtitle cues</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <button
                onClick={() => openExport(true)}
                className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-amber-600 hover:brightness-110 text-white font-bold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Video + Embedded Telugu Subtitles
              </button>
              <button
                onClick={() => openExport(false)}
                className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 font-semibold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 text-zinc-400" />
                Original Video (No Subtitles)
              </button>
              <button
                onClick={handleDownloadSrt}
                disabled={cues.length === 0}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-amber-200 font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <FileText className="w-4 h-4" />
                Download Telugu .SRT
              </button>
              <button
                onClick={handleDownloadVtt}
                disabled={cues.length === 0}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-cyan-200 font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <FileText className="w-4 h-4" />
                Download .VTT File
              </button>
            </div>
          </div>
        </div>

        {/* Right: Sub-Panels (Generator / Style Editor / Subtitle Timeline) */}
        <div className="xl:col-span-5 glass-panel rounded-3xl p-4 space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/40 border border-white/10 text-xs">
            {(
              [
                ['generate', 'Language & AI', Languages],
                ['style', '8 Styles & Font', Palette],
                ['timeline', `Editor (${cues.length})`, Captions],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`py-2 px-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition ${
                  activeTab === id
                    ? 'bg-red-600/30 border border-red-400/50 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {activeTab === 'generate' && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                <div>
                  <div className="font-semibold text-white">Show Subtitles in Preview &amp; Export</div>
                  <div className="text-[11px] text-zinc-400">Render active subtitle style over video frames</div>
                </div>
                <input
                  type="checkbox"
                  checked={subCfg.enabled}
                  onChange={(e) => updateSubCfg({ enabled: e.target.checked })}
                  className="w-4 h-4 accent-red-500 cursor-pointer"
                />
              </div>

              <label className="block space-y-1.5">
                <span className="text-zinc-300 font-semibold">Output Subtitle Language</span>
                <select
                  value={subCfg.language}
                  onChange={(e) => {
                    const lang = e.target.value as SubtitleLanguageCode;
                    updateSubCfg({
                      language: lang,
                      bilingualMode: lang === 'te-en' ? true : subCfg.bilingualMode,
                    });
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-white/10 text-white"
                >
                  {SUBTITLE_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} — {l.nativeLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
                <div>
                  <div className="font-semibold text-amber-200">Telugu + English Dual Subtitles</div>
                  <div className="text-[11px] text-zinc-400">Display natural Telugu line with English line below</div>
                </div>
                <input
                  type="checkbox"
                  checked={subCfg.bilingualMode}
                  onChange={(e) => updateSubCfg({ bilingualMode: e.target.checked })}
                  className="w-4 h-4 accent-amber-500"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-zinc-300 font-semibold">Spoken Audio Hint (Telugu / Tanglish)</span>
                <select
                  value={spokenHint}
                  onChange={(e) => setSpokenHint(e.target.value as 'auto' | 'te' | 'en')}
                  className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-white/10 text-white"
                >
                  <option value="auto">Auto-Detect (Telugu + Mixed English)</option>
                  <option value="te">Telugu Primary</option>
                  <option value="en">English Primary (Translate to Telugu)</option>
                </select>
              </label>

              <button
                onClick={handleGenerate}
                disabled={generating || !mainClip}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                {cues.length > 0 ? 'Regenerate Subtitles' : 'Generate Telugu Subtitles'}
              </button>
            </div>
          )}

          {activeTab === 'style' && (
            <div className="space-y-4 text-xs max-h-[600px] overflow-y-auto pr-1">
              <div className="space-y-2">
                <div className="font-semibold text-zinc-200">8 Professional Subtitle Templates</div>
                <div className="grid grid-cols-2 gap-2">
                  {SUBTITLE_TEMPLATES.map((tpl) => {
                    const active = subCfg.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        onClick={() => updateSubCfg({ templateId: tpl.id, ...tpl.patch })}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          active
                            ? 'border-amber-400 bg-gradient-to-br ' + tpl.previewBg
                            : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="font-bold text-white text-[11px]">{tpl.name}</div>
                        <div className="text-[10px] text-amber-300 font-medium mt-0.5">{tpl.badge}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-white/10">
                <label className="space-y-1 col-span-2">
                  <span className="text-zinc-300">Telugu Font Family</span>
                  <select
                    value={subCfg.fontFamily}
                    onChange={(e) => updateSubCfg({ fontFamily: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-white"
                  >
                    {TELUGU_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-300">Size ({subCfg.fontSize}px)</span>
                  <input
                    type="range"
                    min={24}
                    max={72}
                    value={subCfg.fontSize}
                    onChange={(e) => updateSubCfg({ fontSize: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-300">Weight ({subCfg.fontWeight})</span>
                  <select
                    value={subCfg.fontWeight}
                    onChange={(e) => updateSubCfg({ fontWeight: Number(e.target.value) as 600 | 700 | 800 | 900 })}
                    className="w-full px-2 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-white"
                  >
                    <option value={600}>SemiBold 600</option>
                    <option value={700}>Bold 700</option>
                    <option value={800}>ExtraBold 800</option>
                    <option value={900}>Black 900</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-300">Text Color</span>
                  <input
                    type="color"
                    value={subCfg.textColor}
                    onChange={(e) => updateSubCfg({ textColor: e.target.value })}
                    className="w-full h-8 rounded bg-transparent cursor-pointer"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-300">Outline Width ({subCfg.outlineWidth}px)</span>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    value={subCfg.outlineWidth}
                    onChange={(e) => updateSubCfg({ outlineWidth: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-300">Position</span>
                  <select
                    value={subCfg.position}
                    onChange={(e) => updateSubCfg({ position: e.target.value as SubtitleConfig['position'] })}
                    className="w-full px-2 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-white"
                  >
                    <option value="bottom">Bottom Center</option>
                    <option value="center">Middle Center</option>
                    <option value="top">Top Center</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-300">Vertical Y ({subCfg.offsetYPercent}%)</span>
                  <input
                    type="range"
                    min={12}
                    max={92}
                    value={subCfg.offsetYPercent}
                    onChange={(e) => updateSubCfg({ offsetYPercent: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-300">Line Spacing ({subCfg.lineSpacing.toFixed(2)})</span>
                  <input
                    type="range"
                    min={1.05}
                    max={1.65}
                    step={0.05}
                    value={subCfg.lineSpacing}
                    onChange={(e) => updateSubCfg({ lineSpacing: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-300">Animation</span>
                  <select
                    value={subCfg.animationStyle}
                    onChange={(e) => updateSubCfg({ animationStyle: e.target.value as SubtitleAnimationStyle })}
                    className="w-full px-2 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-white"
                  >
                    <option value="karaoke">Karaoke Highlight</option>
                    <option value="pop">Pop Bounce</option>
                    <option value="slide">Slide Up</option>
                    <option value="fade">Smooth Fade</option>
                    <option value="none">Static</option>
                  </select>
                </label>
              </div>

              {/* Word-by-word highlight controls */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25 space-y-2">
                <label className="flex items-center justify-between font-semibold text-amber-200">
                  <span>Dynamic Word-by-Word Highlighting</span>
                  <input
                    type="checkbox"
                    checked={subCfg.wordHighlightEnabled}
                    onChange={(e) => updateSubCfg({ wordHighlightEnabled: e.target.checked })}
                    className="w-4 h-4 accent-amber-400"
                  />
                </label>
                {subCfg.wordHighlightEnabled && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(['gold', 'yellow', 'red', 'white'] as SubtitleHighlightColor[]).map((hc) => (
                      <button
                        key={hc}
                        onClick={() => updateSubCfg({ highlightColor: hc })}
                        className={`px-2.5 py-1 rounded-lg capitalize font-semibold border ${
                          subCfg.highlightColor === hc
                            ? 'border-amber-400 bg-amber-500/25 text-white'
                            : 'border-white/10 bg-white/5 text-zinc-300'
                        }`}
                      >
                        {hc}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'timeline' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-300 font-semibold">Edit Telugu Text, Timing &amp; Splits</span>
                <button
                  onClick={handleAddCue}
                  className="px-2.5 py-1.5 rounded-lg bg-red-600/25 border border-red-400/40 text-red-200 font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Subtitle
                </button>
              </div>

              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {cues.length === 0 && (
                  <div className="text-center py-8 text-zinc-500">
                    No subtitle segments yet. Generate from video audio or click Add Subtitle.
                  </div>
                )}
                {cues.map((cue, idx) => {
                  const isActive = currentTime >= cue.start && currentTime <= cue.end;
                  return (
                    <div
                      key={cue.id}
                      className={`p-3 rounded-xl border space-y-2 ${
                        isActive ? 'border-amber-400 bg-amber-500/10' : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] text-zinc-400">#{idx + 1}</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          value={cue.start}
                          onChange={(e) => {
                            const next = [...cues];
                            next[idx] = { ...cue, start: Math.max(0, Number(e.target.value)) };
                            setCues(next);
                          }}
                          className="w-16 px-1.5 py-1 rounded bg-black/50 border border-white/10 text-white font-mono text-[11px]"
                        />
                        <span className="text-zinc-500">→</span>
                        <input
                          type="number"
                          step={0.1}
                          min={cue.start + 0.1}
                          value={cue.end}
                          onChange={(e) => {
                            const next = [...cues];
                            next[idx] = { ...cue, end: Math.max(cue.start + 0.1, Number(e.target.value)) };
                            setCues(next);
                          }}
                          className="w-16 px-1.5 py-1 rounded bg-black/50 border border-white/10 text-white font-mono text-[11px]"
                        />
                        <div className="ml-auto flex items-center gap-1">
                          <button
                            onClick={() => previewCue(cue)}
                            title="Preview this subtitle"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => {
                              const pair = splitSubtitleCueAtMidpoint(cue);
                              if (!pair) return;
                              const next = [...cues.slice(0, idx), pair[0], pair[1], ...cues.slice(idx + 1)];
                              setCues(next);
                            }}
                            title="Split long sentence"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-amber-300"
                          >
                            <Scissors className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setCues(mergeWithNextSubtitleCue(cues, idx))}
                            disabled={idx === cues.length - 1}
                            title="Merge with next segment"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-violet-300 disabled:opacity-30"
                          >
                            <Merge className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setCues(cues.filter((c) => c.id !== cue.id))}
                            title="Delete subtitle"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={cue.text}
                        onChange={(e) => {
                          const next = [...cues];
                          next[idx] = { ...cue, text: e.target.value, words: undefined };
                          setCues(next);
                        }}
                        style={{ fontFamily: `"${subCfg.fontFamily}", "Noto Sans Telugu", sans-serif` }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-white text-sm leading-snug"
                      />

                      {subCfg.bilingualMode && (
                        <input
                          value={cue.secondaryText || ''}
                          placeholder="Companion English subtitle..."
                          onChange={(e) => {
                            const next = [...cues];
                            next[idx] = { ...cue, secondaryText: e.target.value };
                            setCues(next);
                          }}
                          className="w-full px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-amber-200 text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

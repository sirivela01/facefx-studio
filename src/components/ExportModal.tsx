import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import { ExportSettings } from '@/types/studio';
import { exportEditedVideo, ExportJobResult } from '@/export/videoExporter';
import { triggerBlobDownload } from '@/recording/videoRecorder';

export const ExportModal: React.FC = () => {
  const {
    exportModalOpen,
    setExportModalOpen,
    project,
    settings,
    cleanedAudio,
    saveCurrentProject,
    showToast,
  } = useStudio();

  const [exportCfg, setExportCfg] = useState<ExportSettings>({
    resolution: settings.defaultResolution,
    fps: settings.defaultFps,
    format: 'mp4',
    quality: 'high',
    includeMasks: true,
    includeFilters: true,
    includeFrames: true,
    includeText: true,
    includeStickers: true,
    includeTransitions: true,
    includeBackgroundMusic: true,
    includeOriginalAudio: true,
    includeCleanedAudio: Boolean(cleanedAudio || project.cleanedAudioUrl || project.noiseRemoval.enabled),
    includeSubtitles: Boolean((project.subtitleCues?.length ?? 0) > 0 && project.subtitles?.enabled !== false),
    includeCoverIntro: Boolean(project.coverDesign?.openingCardEnabled),
    filename: project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'facefx-studio-export',
  });

  const [phase, setPhase] = useState<'settings' | 'rendering' | 'complete' | 'error'>('settings');
  const [progress, setProgress] = useState(0);
  const [stageMsg, setStageMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<ExportJobResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (exportModalOpen) {
      setExportCfg((prev) => ({
        ...prev,
        includeCleanedAudio: Boolean(cleanedAudio || project.cleanedAudioUrl || project.noiseRemoval.enabled),
        includeSubtitles: Boolean((project.subtitleCues?.length ?? 0) > 0 && project.subtitles?.enabled !== false),
        includeCoverIntro: Boolean(project.coverDesign?.openingCardEnabled),
        filename: project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'facefx-studio-export',
      }));
    }
  }, [exportModalOpen, cleanedAudio, project.cleanedAudioUrl, project.name, project.noiseRemoval.enabled]);

  if (!exportModalOpen) return null;

  const startExport = async () => {
    setErrorMsg('');
    setProgress(0);
    setStageMsg('Preparing video for download...');
    setPhase('rendering');

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const out = await exportEditedVideo({
        settings: exportCfg,
        aspectRatio: project.aspectRatio,
        clips: project.clips,
        audioTracks: project.audioTracks,
        activeMaskId: project.activeMaskId,
        maskCustomization: project.maskCustomization,
        cameraEnhance: project.cameraEnhance,
        aiCutout: project.aiCutout,
        activeFilterId: project.activeFilterId,
        colorAdjustments: project.colorAdjustments,
        frameConfig: project.frameConfig,
        visualEffects: project.visualEffects,
        overlays: project.overlays,
        subtitles: project.subtitles,
        subtitleCues: project.subtitleCues,
        coverDesign: project.coverDesign,
        noiseRemoval: project.noiseRemoval,
        cleanedAudioUrl: cleanedAudio?.wavUrl ?? project.cleanedAudioUrl ?? null,
        muteOriginalVideoAudio: project.muteOriginalVideoAudio,
        onProgress: (pct, msg) => {
          setProgress(pct);
          setStageMsg(msg);
        },
        abortSignal: ctrl.signal,
      });

      setResult(out);
      setPhase('complete');
      const cleanName = exportCfg.filename.replace(/\.(mp4|webm)$/i, '');
      triggerBlobDownload(out.blob, `${cleanName}.${out.actualFormat}`);
      showToast(`Downloading ${cleanName}.${out.actualFormat}`);
      await saveCurrentProject('exported').catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Video download failed unexpectedly.');
      setPhase('error');
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setPhase('settings');
  };

  const handleDownload = () => {
    if (!result) return;
    const ext = result.actualFormat;
    const cleanName = exportCfg.filename.replace(/\.(mp4|webm)$/i, '');
    triggerBlobDownload(result.blob, `${cleanName}.${ext}`);
    showToast(`Downloading ${cleanName}.${ext}`);
  };

  const handleClose = () => {
    if (phase === 'rendering') {
      abortRef.current?.abort();
    }
    if (result?.objectUrl) {
      URL.revokeObjectURL(result.objectUrl);
    }
    setResult(null);
    setPhase('settings');
    setExportModalOpen(false);
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="glass-panel rounded-3xl w-full max-w-2xl p-6 border border-white/15 shadow-2xl space-y-5 my-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl neon-gradient-btn flex items-center justify-center">
              <Film className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">Download Video</h2>
              <p className="text-xs text-zinc-400">
                Render full video with masks, filters, frames, text, transitions &amp; cleaned audio
              </p>
            </div>
          </div>
          <button onClick={handleClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* SETTINGS VIEW */}
        {phase === 'settings' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="text-zinc-300 font-medium">Video Filename</span>
                <input
                  value={exportCfg.filename}
                  onChange={(e) => setExportCfg({ ...exportCfg, filename: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white outline-none focus:border-violet-500"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-zinc-300 font-medium">Resolution</span>
                <select
                  value={exportCfg.resolution}
                  onChange={(e) =>
                    setExportCfg({ ...exportCfg, resolution: e.target.value as ExportSettings['resolution'] })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-white"
                >
                  <option value="480p">480p SD</option>
                  <option value="720p">720p HD</option>
                  <option value="1080p">1080p Full HD</option>
                  <option value="2k">2K QHD</option>
                  <option value="4k">4K Ultra HD</option>
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-zinc-300 font-medium">Frame Rate</span>
                <select
                  value={exportCfg.fps}
                  onChange={(e) => setExportCfg({ ...exportCfg, fps: Number(e.target.value) as 24 | 30 | 60 })}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 text-white"
                >
                  <option value={24}>24 FPS (Cinema)</option>
                  <option value={30}>30 FPS (Standard)</option>
                  <option value={60}>60 FPS (Smooth)</option>
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-zinc-300 font-medium">Format &amp; Quality</span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={exportCfg.format}
                    onChange={(e) => setExportCfg({ ...exportCfg, format: e.target.value as 'mp4' | 'webm' })}
                    className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-white"
                  >
                    <option value="mp4">MP4</option>
                    <option value="webm">WebM</option>
                  </select>
                  <select
                    value={exportCfg.quality}
                    onChange={(e) =>
                      setExportCfg({ ...exportCfg, quality: e.target.value as ExportSettings['quality'] })
                    }
                    className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="ultra">Ultra</option>
                  </select>
                </div>
              </label>
            </div>

            {/* Include Toggles */}
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <div className="font-semibold text-zinc-200 mb-1">Include in Downloaded Video</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['includeMasks', 'Applied Face Masks'],
                    ['includeFilters', 'Filters & Effects'],
                    ['includeFrames', 'Frames & Borders'],
                    ['includeText', 'Text & Subtitles'],
                    ['includeStickers', 'Stickers & Logos'],
                    ['includeTransitions', 'Transitions'],
                    ['includeBackgroundMusic', 'Background Music'],
                    ['includeOriginalAudio', 'Original Audio'],
                    ['includeCleanedAudio', 'AI Cleaned Audio'],
                    ['includeSubtitles', 'Telugu Auto Subtitles'],
                    ['includeCoverIntro', 'Opening Cover Card'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(exportCfg[key])}
                      onChange={(e) => setExportCfg({ ...exportCfg, [key]: e.target.checked })}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {project.clips.length === 0 && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200">
                Your timeline has no video clips yet. Record a video in Live Camera or upload a video in the Video Editor first.
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                onClick={handleClose}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 font-medium"
              >
                Cancel
              </button>
              <button
                onClick={startExport}
                disabled={project.clips.length === 0}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl neon-gradient-btn text-white font-semibold shadow-neon disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                DOWNLOAD VIDEO
              </button>
            </div>
          </div>
        )}

        {/* RENDERING PROGRESS VIEW */}
        {phase === 'rendering' && (
          <div className="py-8 space-y-5 text-center">
            <Loader2 className="w-12 h-12 text-violet-400 animate-spin mx-auto" />
            <div>
              <div className="font-display text-2xl font-bold text-white">{progress}%</div>
              <div className="text-sm text-zinc-300 mt-1">{stageMsg}</div>
            </div>
            <div className="w-full h-3 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full neon-gradient-btn transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
            <button
              onClick={handleCancel}
              className="px-5 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        )}

        {/* ERROR VIEW */}
        {phase === 'error' && (
          <div className="py-6 space-y-4 text-center">
            <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
            <div className="text-base font-bold text-white">Download Failed</div>
            <p className="text-xs text-red-200 bg-red-500/10 border border-red-500/30 p-3 rounded-xl">
              {errorMsg}
            </p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setPhase('settings')}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white"
              >
                Back to Settings
              </button>
              <button
                onClick={startExport}
                className="px-4 py-2 rounded-xl neon-gradient-btn text-xs font-semibold text-white"
              >
                Retry Download
              </button>
            </div>
          </div>
        )}

        {/* DOWNLOAD COMPLETE VIEW */}
        {phase === 'complete' && result && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 text-emerald-300 text-sm font-semibold">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" />
                Video Ready — Downloading Now!
              </span>
              {result.exportElapsedSec !== undefined && (
                <span className="text-xs font-mono text-cyan-300 bg-cyan-500/15 border border-cyan-400/30 px-2.5 py-0.5 rounded-full">
                  Finished in {result.exportElapsedSec.toFixed(1)}s
                </span>
              )}
            </div>

            {result.note && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-xs text-amber-200">
                {result.note}
              </div>
            )}

            <video
              src={result.objectUrl}
              controls
              playsInline
              className="w-full rounded-2xl bg-black aspect-video border border-white/10"
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-zinc-400">Filename</div>
                <div className="font-semibold text-white truncate">
                  {exportCfg.filename}.{result.actualFormat}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-zinc-400">Resolution</div>
                <div className="font-semibold text-white">{result.width}×{result.height}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-zinc-400">Format &amp; FPS</div>
                <div className="font-semibold text-white uppercase">{result.actualFormat} • {exportCfg.fps} FPS</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-zinc-400">File Size</div>
                <div className="font-semibold text-white">{formatSize(result.blob.size)}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                onClick={handleClose}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                BACK TO EDITOR
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (result.objectUrl) URL.revokeObjectURL(result.objectUrl);
                    setResult(null);
                    setPhase('settings');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  RENDER AGAIN
                </button>
                <button
                  onClick={handleDownload}
                  className="px-6 py-2.5 rounded-xl neon-gradient-btn text-white text-xs sm:text-sm font-bold shadow-neon flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  DOWNLOAD AGAIN
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

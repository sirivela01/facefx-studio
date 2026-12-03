import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  Crop,
  Eye,
  Film,
  FlipHorizontal2,
  Frame,
  Layers,
  Merge,
  Music,
  Palette,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCw,
  Scissors,
  Sliders,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import {
  AspectRatio,
  ColorAdjustments,
  DEFAULT_COLOR_ADJUSTMENTS,
  DEFAULT_FRAME_CONFIG,
  DEFAULT_VISUAL_EFFECTS,
  EditorOverlay,
  FilterCategory,
  TextAnimation,
  TransitionType,
  VisualEffectsState,
} from '@/types/studio';
import {
  FILTER_CATEGORIES,
  FILTER_PRESETS,
  buildFilterCssString,
  getFilterPresetById,
  mergeAdjustments,
  renderFilterOverlays,
} from '@/filters/filterPresets';
import { FRAME_TEMPLATES, renderFrameOnCanvas } from '@/frames/frameRenderer';
import { renderOverlaysOnCanvas } from '@/stickers/overlayRenderer';
import { computeTransitionTransform, renderVisualEffectsOnCanvas } from '@/rendering/effectsRenderer';
import {
  getActiveMainClipAtTime,
  getCanvasDimensionsForAspect,
  getClipEffectiveDuration,
  getTotalTimelineDuration,
  mergeWithNextClip,
  splitClipAtTimelineTime,
} from '@/video-editor/timelineUtils';
import { MASK_CATALOG, getMaskById } from '@/masks/maskCatalog';
import { ThreeMaskStage } from '@/rendering/threeMaskStage';
import { faceLandmarkerService } from '@/face-tracking/faceLandmarkerService';
import { ExpressionSmoother } from '@/animations/expressionSmoother';
import {
  BuiltInMusicPreset,
  HISTORICAL_COPYRIGHT_NOTICE,
  generateBuiltInAudioTrack,
} from '@/audio/audioStudioEngine';
import { BackgroundMusicLibrary } from '@/components/BackgroundMusicLibrary';
import { decodeAudioFromUrl } from '@/noise-removal/aiNoiseRemover';
import { saveMediaBlob } from '@/storage/indexedDb';

type InspectorTab = 'clips' | 'filters' | 'frames' | 'text' | 'fx' | 'music';

const ASPECT_RATIOS: { id: AspectRatio; label: string }[] = [
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
];

const TRANSITIONS: TransitionType[] = [
  'none',
  'fade',
  'zoom',
  'slide',
  'blur',
  'glitch',
  'flash',
  'spin',
  'dissolve',
  'smooth',
];

const EMOJI_STICKERS = ['🔥', '✨', '🦁', '🐯', '😎', '⚡', '🎬', '💖', '🚀', '👑', '🎉', '🤖'];
const FONTS = ['Outfit', 'Inter', 'JetBrains Mono', 'Georgia', 'Impact'];

export const VideoEditorPage: React.FC = () => {
  const {
    project,
    updateProject,
    uploadVideoFile,
    setNav,
    setExportModalOpen,
    showToast,
  } = useStudio();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoElementsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const threeStageRef = useRef<ThreeMaskStage | null>(null);
  const smootherRef = useRef<ExpressionSmoother>(new ExpressionSmoother());

  const [tab, setTab] = useState<InspectorTab>('filters');
  const [filterCat, setFilterCat] = useState<FilterCategory | 'all'>('all');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id ?? null
  );
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [compareOriginal, setCompareOriginal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const totalDuration = Math.max(0.1, getTotalTimelineDuration(project.clips));
  const selectedClip =
    project.clips.find((c) => c.id === selectedClipId) ?? project.clips[0] ?? null;

  useEffect(() => {
    if (!selectedClipId && project.clips[0]) {
      setSelectedClipId(project.clips[0].id);
    }
  }, [project.clips, selectedClipId]);

  useEffect(() => {
    threeStageRef.current = new ThreeMaskStage();
    return () => {
      threeStageRef.current?.dispose();
    };
  }, []);

  // Preload hidden <video> elements for clips
  useEffect(() => {
    const map = videoElementsRef.current;
    const urls = new Set(project.clips.map((c) => c.objectUrl).filter(Boolean));
    for (const [u, el] of map.entries()) {
      if (!urls.has(u)) {
        el.pause();
        map.delete(u);
      }
    }
    for (const clip of project.clips) {
      if (clip.objectUrl && !map.has(clip.objectUrl)) {
        const v = document.createElement('video');
        v.src = clip.objectUrl;
        v.playsInline = true;
        v.preload = 'auto';
        v.muted = true; // Canvas loop controls audio separately
        map.set(clip.objectUrl, v);
      }
    }
  }, [project.clips]);

  // Sync audio playback when playing
  useEffect(() => {
    const aMap = audioElementsRef.current;
    if (!isPlaying) {
      for (const a of aMap.values()) a.pause();
      return;
    }
    for (const trk of project.audioTracks) {
      if (!trk.objectUrl) continue;
      let a = aMap.get(trk.id);
      if (!a) {
        a = new Audio(trk.objectUrl);
        aMap.set(trk.id, a);
      }
      a.volume = trk.muted
        ? 0
        : Math.min(
            1,
            trk.kind === 'music'
              ? trk.volume * (project.noiseRemoval.musicVolume / 100)
              : trk.volume
          );
      const trackSpan = Math.max(0.2, trk.trimEnd - trk.trimStart);
      const shouldLoop = trk.kind === 'music' && trk.loop !== false;
      if (shouldLoop && playhead >= trk.startTime) {
        a.loop = true;
        const wrappedLocal = trk.trimStart + ((playhead - trk.startTime) % trackSpan);
        if (Math.abs(a.currentTime - wrappedLocal) > 0.45) a.currentTime = wrappedLocal;
        if (a.paused) a.play().catch(() => {});
      } else {
        a.loop = false;
        const trackLocal = playhead - trk.startTime + trk.trimStart;
        if (trackLocal >= trk.trimStart && trackLocal <= trk.trimEnd) {
          if (Math.abs(a.currentTime - trackLocal) > 0.35) a.currentTime = trackLocal;
          if (a.paused) a.play().catch(() => {});
        } else {
          a.pause();
        }
      }
    }
  }, [isPlaying, playhead, project.audioTracks, project.noiseRemoval.musicVolume]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPlayhead((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, totalDuration]);

  // Render current playhead frame onto preview canvas
  const renderPreviewFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dims = getCanvasDimensionsForAspect(project.aspectRatio, '720p');
    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width;
      canvas.height = dims.height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = dims;
    ctx.fillStyle = '#05050a';
    ctx.fillRect(0, 0, width, height);

    const active = getActiveMainClipAtTime(project.clips, playhead);
    if (!active) {
      ctx.fillStyle = '#52525b';
      ctx.font = '600 18px Outfit, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Upload or record a video clip to begin editing', width / 2, height / 2);
      return;
    }

    const v = videoElementsRef.current.get(active.clip.objectUrl);
    if (v && v.readyState >= 2) {
      if (Math.abs(v.currentTime - active.localTime) > 0.06) {
        v.currentTime = active.localTime;
      }

      const preset = compareOriginal ? null : getFilterPresetById(project.activeFilterId);
      const effAdj = compareOriginal
        ? DEFAULT_COLOR_ADJUSTMENTS
        : mergeAdjustments(project.colorAdjustments, preset);
      const cssFilter = compareOriginal ? 'none' : buildFilterCssString(effAdj);

      const transDur = active.clip.transitionDuration;
      const transProgress =
        transDur > 0 && active.clipElapsed < transDur ? active.clipElapsed / transDur : 1;
      const tr = computeTransitionTransform(active.clip.transitionIn, transProgress, width, height);

      ctx.save();
      ctx.globalAlpha = active.clip.opacity * tr.alpha;
      ctx.filter = tr.blurPx > 0 ? `${cssFilter === 'none' ? '' : cssFilter + ' '}blur(${tr.blurPx}px)` : cssFilter;

      let shakeX = 0;
      let shakeY = 0;
      if (!compareOriginal && project.visualEffects.cameraShake.enabled) {
        const amp = (project.visualEffects.cameraShake.intensity / 100) * 12;
        shakeX = Math.sin(playhead * 33) * amp;
        shakeY = Math.cos(playhead * 29) * amp;
      }

      ctx.translate(width / 2 + tr.translateX + shakeX, height / 2 + tr.translateY + shakeY);
      ctx.rotate((active.clip.rotate * Math.PI) / 180 + tr.rotateRad);
      ctx.scale((active.clip.flipH ? -1 : 1) * tr.scale, tr.scale);

      const crop = active.clip.crop;
      const sx = crop.x * v.videoWidth;
      const sy = crop.y * v.videoHeight;
      const sw = Math.max(1, crop.width * v.videoWidth);
      const sh = Math.max(1, crop.height * v.videoHeight);

      const vidAspect = sw / sh;
      const outAspect = width / height;
      let drawW = width;
      let drawH = height;
      if (vidAspect > outAspect) drawW = height * vidAspect;
      else drawH = width / vidAspect;

      ctx.drawImage(v, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      if (tr.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255,255,255,${tr.flashAlpha})`;
        ctx.fillRect(0, 0, width, height);
      }

      // Apply 3D Mask preview on video if enabled on clip
      const mask = getMaskById(project.activeMaskId);
      if (!compareOriginal && mask && active.clip.appliedMaskId === mask.id && threeStageRef.current) {
        const detected = faceLandmarkerService.detectVideoFrame(v, playhead * 1000);
        if (detected.length > 0) {
          const smoothed = detected.map((f) => smootherRef.current.update(f, playhead * 1000));
          const mc = threeStageRef.current.renderMasks(
            mask,
            smoothed,
            project.maskCustomization,
            width,
            height,
            false,
            playhead
          );
          if (mc) ctx.drawImage(mc, 0, 0, width, height);
        }
      }

      if (!compareOriginal) {
        renderFilterOverlays(ctx, width, height, effAdj, preset?.specialEffect, playhead);
        renderVisualEffectsOnCanvas(ctx, width, height, project.visualEffects, playhead);
        renderFrameOnCanvas(ctx, width, height, project.frameConfig, playhead);
        renderOverlaysOnCanvas(ctx, width, height, project.overlays, playhead);
      }
    }
  }, [
    compareOriginal,
    playhead,
    project.activeFilterId,
    project.activeMaskId,
    project.aspectRatio,
    project.clips,
    project.colorAdjustments,
    project.frameConfig,
    project.maskCustomization,
    project.overlays,
    project.visualEffects,
  ]);

  useEffect(() => {
    renderPreviewFrame();
  }, [renderPreviewFrame]);

  const updateSelectedClip = (patch: Partial<NonNullable<typeof selectedClip>>) => {
    if (!selectedClip) return;
    updateProject(
      (p) => ({
        ...p,
        clips: p.clips.map((c) => (c.id === selectedClip.id ? { ...c, ...patch } : c)),
      }),
      true
    );
  };

  const handleCreateDemoClip = async () => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 360;
    const ctx = c.getContext('2d')!;
    const stream = c.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.start();
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const draw = () => {
        const t = (performance.now() - start) / 1000;
        const grad = ctx.createLinearGradient(0, 0, 640, 360);
        grad.addColorStop(0, `hsl(${(t * 45) % 360}, 65%, 24%)`);
        grad.addColorStop(1, `hsl(${(t * 45 + 90) % 360}, 70%, 16%)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 640, 360);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 30px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('FaceFX Studio Sample Clip', 320, 165);
        ctx.font = '18px Inter, sans-serif';
        ctx.fillStyle = '#a5f3fc';
        ctx.fillText(`Time: ${t.toFixed(2)}s`, 320, 205);
        if (t < 3.0) requestAnimationFrame(draw);
        else {
          rec.stop();
          resolve();
        }
      };
      draw();
    });
    const blob = await new Promise<Blob>((res) => {
      rec.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
    });
    const file = new File([blob], 'facefx-sample-clip.webm', { type: 'video/webm' });
    await uploadVideoFile(file, false);
  };

  const handleAddOverlay = (kind: EditorOverlay['kind'], content: string, imageDataUrl?: string) => {
    const id = `ov_${Date.now()}`;
    const ov: EditorOverlay = {
      id,
      kind,
      content,
      imageDataUrl,
      startTime: Math.max(0, playhead),
      endTime: Math.min(totalDuration, Math.max(playhead + 3, 3)),
      x: 50,
      y: kind === 'subtitle' ? 84 : kind === 'watermark' ? 88 : 48,
      scale: 1,
      rotation: 0,
      fontFamily: 'Outfit',
      fontSize: kind === 'watermark' ? 16 : kind === 'subtitle' ? 24 : 34,
      color: '#ffffff',
      bgColor: kind === 'subtitle' ? 'rgba(0,0,0,0.65)' : 'transparent',
      opacity: kind === 'watermark' ? 0.65 : 1,
      animation: kind === 'text' ? 'pop' : 'none',
    };
    updateProject((p) => ({ ...p, overlays: [...p.overlays, ov] }), true);
    setSelectedOverlayId(id);
    showToast(`Added ${kind} overlay`);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleAddOverlay('logo', f.name, reader.result);
      }
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  };

  const selectedOverlay = project.overlays.find((o) => o.id === selectedOverlayId) ?? null;

  return (
    <div className="max-w-[1600px] mx-auto p-3 sm:p-4 space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) await uploadVideoFile(f, false);
          e.target.value = '';
        }}
      />
      <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />

      {/* Top Editor Toolbar */}
      <div className="glass-panel rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 rounded-xl neon-gradient-btn text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Add Video
          </button>
          <button
            onClick={() => setNav('camera')}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium flex items-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5 text-rose-400" /> Record
          </button>
          {project.clips.length === 0 && (
            <button
              onClick={handleCreateDemoClip}
              className="px-3 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 text-xs font-semibold"
            >
              + Generate Sample Clip
            </button>
          )}

          <div className="h-5 w-px bg-white/10 mx-1 hidden sm:block" />

          {/* Clip Actions */}
          <button
            disabled={!selectedClip}
            onClick={() => {
              if (!selectedClip) return;
              updateProject(
                (p) => ({ ...p, clips: splitClipAtTimelineTime(p.clips, selectedClip.id, playhead) }),
                true
              );
              showToast('Clip split at playhead');
            }}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs flex items-center gap-1"
          >
            <Scissors className="w-3.5 h-3.5 text-violet-300" /> Split
          </button>
          <button
            disabled={!selectedClip || project.clips.length < 2}
            onClick={() => {
              if (!selectedClip) return;
              updateProject(
                (p) => ({ ...p, clips: mergeWithNextClip(p.clips, selectedClip.id) }),
                true
              );
              showToast('Merged with next clip');
            }}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs flex items-center gap-1"
          >
            <Merge className="w-3.5 h-3.5 text-blue-300" /> Merge
          </button>
          <button
            disabled={!selectedClip}
            onClick={() =>
              selectedClip &&
              updateSelectedClip({ rotate: (((selectedClip.rotate + 90) % 360) as 0 | 90 | 180 | 270) })
            }
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs flex items-center gap-1"
          >
            <RotateCw className="w-3.5 h-3.5" /> Rotate
          </button>
          <button
            disabled={!selectedClip}
            onClick={() => selectedClip && updateSelectedClip({ flipH: !selectedClip.flipH })}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs flex items-center gap-1"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" /> Flip
          </button>
          <button
            disabled={!selectedClip}
            onClick={() => {
              if (!selectedClip) return;
              const dup = {
                ...selectedClip,
                id: `clip_${Date.now()}`,
                name: `${selectedClip.name} (Copy)`,
              };
              updateProject((p) => ({ ...p, clips: [...p.clips, dup] }), true);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs flex items-center gap-1"
          >
            <Copy className="w-3.5 h-3.5" /> Duplicate
          </button>
          <button
            disabled={!selectedClip}
            onClick={() => {
              if (!selectedClip) return;
              updateProject(
                (p) => ({ ...p, clips: p.clips.filter((c) => c.id !== selectedClip.id) }),
                true
              );
              setSelectedClipId(null);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 disabled:opacity-35 text-red-300 text-xs flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>

        {/* Aspect Ratio & Clean Audio Shortcut */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-white/5 rounded-xl p-0.5 border border-white/10">
            {ASPECT_RATIOS.map((ar) => (
              <button
                key={ar.id}
                onClick={() => updateProject((p) => ({ ...p, aspectRatio: ar.id }), true)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition ${
                  project.aspectRatio === ar.id
                    ? 'bg-violet-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {ar.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setNav('audio')}
            className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5"
          >
            <Volume2 className="w-3.5 h-3.5" />
            CLEAN AUDIO (AI)
          </button>
        </div>
      </div>

      {/* Center Workspace: Preview Monitor + Right Properties Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Center Video Monitor */}
        <div className="lg:col-span-7 xl:col-span-8 glass-panel rounded-2xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400 font-medium">
              Preview ({project.aspectRatio})
            </span>
            <button
              onMouseDown={() => setCompareOriginal(true)}
              onMouseUp={() => setCompareOriginal(false)}
              onMouseLeave={() => setCompareOriginal(false)}
              onClick={() => setCompareOriginal((c) => !c)}
              className={`px-3 py-1 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition ${
                compareOriginal
                  ? 'bg-amber-500/25 border-amber-400/40 text-amber-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              {compareOriginal ? 'Showing Original' : 'Compare Original'}
            </button>
          </div>

          <div className="relative bg-[#040408] rounded-2xl border border-white/10 flex items-center justify-center min-h-[280px] sm:min-h-[380px] max-h-[480px] overflow-hidden">
            <canvas ref={canvasRef} className="max-w-full max-h-[460px] object-contain" />
          </div>

          {/* Playback Controls */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsPlaying((p) => !p)}
              className="w-10 h-10 rounded-xl neon-gradient-btn text-white flex items-center justify-center shrink-0 shadow-neon"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <span className="font-mono text-xs text-zinc-300 w-24 shrink-0">
              {playhead.toFixed(1)}s / {totalDuration.toFixed(1)}s
            </span>

            <input
              type="range"
              min={0}
              max={totalDuration}
              step={0.05}
              value={playhead}
              onChange={(e) => {
                setIsPlaying(false);
                setPlayhead(parseFloat(e.target.value));
              }}
              className="flex-1 h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />

            <button
              onClick={() => setExportModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white shrink-0"
            >
              Export
            </button>
          </div>
        </div>

        {/* Right Inspector Panel (Filters, Frames, Text/Stickers, Transitions/FX, Clip Props, Music) */}
        <div className="lg:col-span-5 xl:col-span-4 glass-panel rounded-2xl p-4 flex flex-col max-h-[580px]">
          <div className="grid grid-cols-6 gap-1 bg-white/5 p-1 rounded-xl border border-white/10 mb-3 shrink-0">
            {(
              [
                ['clips', 'Clip', Sliders],
                ['filters', 'Filters', Palette],
                ['frames', 'Frames', Frame],
                ['text', 'Text/FX', Type],
                ['fx', 'Trans', Wand2],
                ['music', 'Music', Music],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold flex flex-col items-center gap-0.5 transition ${
                  tab === id ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto pr-1 space-y-4 text-xs">
            {/* CLIP PROPERTIES TAB */}
            {tab === 'clips' && (
              <>
                {!selectedClip ? (
                  <p className="text-zinc-400 p-4 text-center">Select or upload a clip to adjust trim, speed, crop, and mask.</p>
                ) : (
                  <div className="space-y-4">
                    <div className="font-semibold text-sm text-white truncate">{selectedClip.name}</div>

                    <div className="space-y-2 p-3 rounded-xl bg-white/5 border border-white/10">
                      <div className="font-semibold text-zinc-200">Trim Clip</div>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-zinc-400">
                          <span>Start</span>
                          <span className="font-mono text-violet-300">{selectedClip.trimStart.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.2, selectedClip.trimEnd - 0.2)}
                          step={0.1}
                          value={selectedClip.trimStart}
                          onChange={(e) => updateSelectedClip({ trimStart: parseFloat(e.target.value) })}
                          className="w-full"
                        />
                      </label>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-zinc-400">
                          <span>End</span>
                          <span className="font-mono text-violet-300">{selectedClip.trimEnd.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={Math.min(selectedClip.sourceDuration, selectedClip.trimStart + 0.2)}
                          max={selectedClip.sourceDuration}
                          step={0.1}
                          value={selectedClip.trimEnd}
                          onChange={(e) => updateSelectedClip({ trimEnd: parseFloat(e.target.value) })}
                          className="w-full"
                        />
                      </label>
                    </div>

                    <div className="space-y-2 p-3 rounded-xl bg-white/5 border border-white/10">
                      <div className="flex justify-between">
                        <span className="font-semibold text-zinc-200">Playback Speed</span>
                        <span className="font-mono text-cyan-300">{selectedClip.speed}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={4}
                        step={0.25}
                        value={selectedClip.speed}
                        onChange={(e) => updateSelectedClip({ speed: parseFloat(e.target.value) })}
                        className="w-full"
                      />
                      <div className="flex gap-1.5 pt-1">
                        {[0.5, 1, 1.5, 2].map((sp) => (
                          <button
                            key={sp}
                            onClick={() => updateSelectedClip({ speed: sp })}
                            className={`flex-1 py-1 rounded-lg border ${
                              selectedClip.speed === sp
                                ? 'bg-violet-600/30 border-violet-400 text-white'
                                : 'bg-white/5 border-white/10 text-zinc-400'
                            }`}
                          >
                            {sp}x
                          </button>
                        ))}
                      </div>
                      <label className="flex items-center justify-between pt-2">
                        <span>Reverse Video</span>
                        <input
                          type="checkbox"
                          checked={selectedClip.reversed}
                          onChange={(e) => updateSelectedClip({ reversed: e.target.checked })}
                        />
                      </label>
                    </div>

                    <div className="space-y-2 p-3 rounded-xl bg-white/5 border border-white/10">
                      <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                        <Crop className="w-3.5 h-3.5 text-cyan-400" /> Crop &amp; Layer Opacity
                      </div>
                      <label className="block space-y-1">
                        <span className="text-zinc-400">Zoom / Crop Width ({Math.round(selectedClip.crop.width * 100)}%)</span>
                        <input
                          type="range"
                          min={0.4}
                          max={1}
                          step={0.05}
                          value={selectedClip.crop.width}
                          onChange={(e) => {
                            const w = parseFloat(e.target.value);
                            const offset = (1 - w) / 2;
                            updateSelectedClip({ crop: { x: offset, y: offset, width: w, height: w } });
                          }}
                          className="w-full"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-zinc-400">Clip Opacity ({Math.round(selectedClip.opacity * 100)}%)</span>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={selectedClip.opacity}
                          onChange={(e) => updateSelectedClip({ opacity: parseFloat(e.target.value) })}
                          className="w-full"
                        />
                      </label>
                    </div>

                    {/* Attach AI Mask onto uploaded/edited clip */}
                    <div className="space-y-2 p-3 rounded-xl bg-white/5 border border-white/10">
                      <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-violet-400" /> AI Face Mask on Clip
                      </div>
                      <select
                        value={selectedClip.appliedMaskId || ''}
                        onChange={(e) => {
                          const maskId = e.target.value || null;
                          updateSelectedClip({ appliedMaskId: maskId });
                          if (maskId) updateProject((p) => ({ ...p, activeMaskId: maskId }));
                        }}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-2 text-zinc-200"
                      >
                        <option value="">None (Use Clip As-Is)</option>
                        {MASK_CATALOG.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.category})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* FILTERS & COLOR GRADING TAB */}
            {tab === 'filters' && (
              <div className="space-y-4">
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {FILTER_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setFilterCat(c.id)}
                      className={`px-2.5 py-1 rounded-lg whitespace-nowrap ${
                        filterCat === c.id ? 'bg-violet-600 text-white' : 'bg-white/5 text-zinc-400'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => updateProject((p) => ({ ...p, activeFilterId: null }), true)}
                    className={`p-2 rounded-xl border text-center ${
                      !project.activeFilterId ? 'border-violet-400 bg-violet-500/20' : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="h-9 rounded-lg bg-zinc-800 mb-1" />
                    <div className="text-[11px] truncate">Original</div>
                  </button>
                  {FILTER_PRESETS.filter((f) => filterCat === 'all' || f.category === filterCat).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => updateProject((p) => ({ ...p, activeFilterId: f.id }), true)}
                      className={`p-2 rounded-xl border text-center ${
                        project.activeFilterId === f.id
                          ? 'border-violet-400 bg-violet-500/20'
                          : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <div className="h-9 rounded-lg mb-1" style={{ background: f.previewGradient }} />
                      <div className="text-[11px] truncate">{f.name}</div>
                    </button>
                  ))}
                </div>

                <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Manual Color Adjustments</span>
                    <button
                      onClick={() =>
                        updateProject((p) => ({
                          ...p,
                          activeFilterId: null,
                          colorAdjustments: { ...DEFAULT_COLOR_ADJUSTMENTS },
                        }))
                      }
                      className="text-[11px] text-violet-300 hover:underline"
                    >
                      Reset All
                    </button>
                  </div>
                  {(
                    [
                      ['brightness', 'Brightness', -100, 100],
                      ['contrast', 'Contrast', -100, 100],
                      ['saturation', 'Saturation', -100, 100],
                      ['exposure', 'Exposure', -100, 100],
                      ['temperature', 'Temperature', -100, 100],
                      ['tint', 'Tint', -100, 100],
                      ['highlights', 'Highlights', -100, 100],
                      ['shadows', 'Shadows', -100, 100],
                      ['sharpness', 'Sharpness', 0, 100],
                      ['vignette', 'Vignette', 0, 100],
                      ['filmGrain', 'Film Grain', 0, 100],
                    ] as [keyof ColorAdjustments, string, number, number][]
                  ).map(([key, label, min, max]) => (
                    <label key={key} className="block space-y-1">
                      <div className="flex justify-between text-zinc-300">
                        <span>{label}</span>
                        <span className="font-mono text-violet-300">{project.colorAdjustments[key]}</span>
                      </div>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={project.colorAdjustments[key]}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            colorAdjustments: { ...p.colorAdjustments, [key]: Number(e.target.value) },
                          }))
                        }
                        className="w-full h-1"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* FRAMES & BORDERS TAB */}
            {tab === 'frames' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {FRAME_TEMPLATES.map((fr) => (
                    <button
                      key={fr.id}
                      onClick={() =>
                        updateProject(
                          (p) => ({ ...p, frameConfig: { ...p.frameConfig, id: fr.id } }),
                          true
                        )
                      }
                      className={`p-2.5 rounded-xl border text-left transition ${
                        project.frameConfig.id === fr.id
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <div className="font-semibold text-white truncate">{fr.name}</div>
                      <div className="text-[10px] text-zinc-400 truncate mt-0.5">{fr.tagline}</div>
                    </button>
                  ))}
                </div>

                <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-white">Frame Controls</span>
                    <button
                      onClick={() =>
                        updateProject((p) => ({ ...p, frameConfig: { ...DEFAULT_FRAME_CONFIG } }))
                      }
                      className="text-[11px] text-cyan-300"
                    >
                      Reset
                    </button>
                  </div>
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>Frame Size</span>
                      <span>{project.frameConfig.size}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={project.frameConfig.size}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          frameConfig: { ...p.frameConfig, size: Number(e.target.value) },
                        }))
                      }
                      className="w-full h-1"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>Border Thickness</span>
                      <span>{project.frameConfig.thickness}px</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={50}
                      value={project.frameConfig.thickness}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          frameConfig: { ...p.frameConfig, thickness: Number(e.target.value) },
                        }))
                      }
                      className="w-full h-1"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>Frame Opacity</span>
                      <span>{Math.round(project.frameConfig.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={project.frameConfig.opacity}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          frameConfig: { ...p.frameConfig, opacity: parseFloat(e.target.value) },
                        }))
                      }
                      className="w-full h-1"
                    />
                  </label>
                  <div className="flex items-center justify-between">
                    <span>Frame Color</span>
                    <input
                      type="color"
                      value={project.frameConfig.color}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          frameConfig: { ...p.frameConfig, color: e.target.value },
                        }))
                      }
                      className="w-8 h-6 bg-transparent cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Position</span>
                    <div className="flex gap-1">
                      {(['outer', 'inset'] as const).map((pos) => (
                        <button
                          key={pos}
                          onClick={() =>
                            updateProject((p) => ({
                              ...p,
                              frameConfig: { ...p.frameConfig, position: pos },
                            }))
                          }
                          className={`px-2 py-0.5 rounded capitalize ${
                            project.frameConfig.position === pos ? 'bg-violet-600 text-white' : 'bg-white/5'
                          }`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-center justify-between">
                    <span>Retro Timestamp Overlay</span>
                    <input
                      type="checkbox"
                      checked={project.frameConfig.showTimestamp}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          frameConfig: { ...p.frameConfig, showTimestamp: e.target.checked },
                        }))
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between">
                    <span>Retro Camera Grid Overlay</span>
                    <input
                      type="checkbox"
                      checked={project.frameConfig.retroOverlay}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          frameConfig: { ...p.frameConfig, retroOverlay: e.target.checked },
                        }))
                      }
                    />
                  </label>
                </div>
              </div>
            )}

            {/* TEXT, SUBTITLES & STICKERS TAB */}
            {tab === 'text' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleAddOverlay('text', 'FaceFX Studio')}
                    className="p-2.5 rounded-xl bg-violet-500/20 border border-violet-400/30 text-white font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Text
                  </button>
                  <button
                    onClick={() => handleAddOverlay('subtitle', 'Live AI Subtitle')}
                    className="p-2.5 rounded-xl bg-blue-500/20 border border-blue-400/30 text-white font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Type className="w-3.5 h-3.5" /> Subtitle
                  </button>
                  <button
                    onClick={() => handleAddOverlay('watermark', '© FaceFX Creator')}
                    className="p-2 rounded-xl bg-white/5 border border-white/10 text-zinc-200"
                  >
                    + Watermark
                  </button>
                  <button
                    onClick={() => handleAddOverlay('timestamp', 'Date & Time')}
                    className="p-2 rounded-xl bg-white/5 border border-white/10 text-zinc-200"
                  >
                    + Date &amp; Time
                  </button>
                </div>

                <button
                  onClick={() => logoInputRef.current?.click()}
                  className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 font-medium"
                >
                  + Upload Custom Logo / GIF Sticker
                </button>

                <div className="space-y-1.5">
                  <div className="font-semibold text-zinc-300 flex items-center gap-1.5">
                    <Sticker className="w-3.5 h-3.5 text-amber-400" /> Emoji &amp; Animated Stickers
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {EMOJI_STICKERS.map((em) => (
                      <button
                        key={em}
                        onClick={() => handleAddOverlay('animated-sticker', em)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-lg text-center"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedOverlay && (
                  <div className="p-3 rounded-xl bg-white/5 border border-violet-500/30 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-violet-300 capitalize">
                        Edit {selectedOverlay.kind}
                      </span>
                      <button
                        onClick={() => {
                          updateProject(
                            (p) => ({
                              ...p,
                              overlays: p.overlays.filter((o) => o.id !== selectedOverlay.id),
                            }),
                            true
                          );
                          setSelectedOverlayId(null);
                        }}
                        className="text-red-400 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      value={selectedOverlay.content}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          overlays: p.overlays.map((o) =>
                            o.id === selectedOverlay.id ? { ...o, content: e.target.value } : o
                          ),
                        }))
                      }
                      className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={selectedOverlay.fontFamily}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            overlays: p.overlays.map((o) =>
                              o.id === selectedOverlay.id ? { ...o, fontFamily: e.target.value } : o
                            ),
                          }))
                        }
                        className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1 text-zinc-200"
                      >
                        {FONTS.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                      <select
                        value={selectedOverlay.animation}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            overlays: p.overlays.map((o) =>
                              o.id === selectedOverlay.id
                                ? { ...o, animation: e.target.value as TextAnimation }
                                : o
                            ),
                          }))
                        }
                        className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1 text-zinc-200"
                      >
                        {(['none', 'fade-in', 'pop', 'slide-up', 'pulse', 'bounce', 'typewriter'] as const).map(
                          (anim) => (
                            <option key={anim} value={anim}>{anim}</option>
                          )
                        )}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span>X ({selectedOverlay.x}%)</span>
                        <input
                          type="range"
                          min={5}
                          max={95}
                          value={selectedOverlay.x}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              overlays: p.overlays.map((o) =>
                                o.id === selectedOverlay.id ? { ...o, x: Number(e.target.value) } : o
                              ),
                            }))
                          }
                          className="w-full h-1"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Y ({selectedOverlay.y}%)</span>
                        <input
                          type="range"
                          min={5}
                          max={95}
                          value={selectedOverlay.y}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              overlays: p.overlays.map((o) =>
                                o.id === selectedOverlay.id ? { ...o, y: Number(e.target.value) } : o
                              ),
                            }))
                          }
                          className="w-full h-1"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Size ({selectedOverlay.fontSize}px)</span>
                        <input
                          type="range"
                          min={12}
                          max={72}
                          value={selectedOverlay.fontSize}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              overlays: p.overlays.map((o) =>
                                o.id === selectedOverlay.id
                                  ? { ...o, fontSize: Number(e.target.value) }
                                  : o
                              ),
                            }))
                          }
                          className="w-full h-1"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Rotate ({selectedOverlay.rotation}°)</span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={selectedOverlay.rotation}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              overlays: p.overlays.map((o) =>
                                o.id === selectedOverlay.id
                                  ? { ...o, rotation: Number(e.target.value) }
                                  : o
                              ),
                            }))
                          }
                          className="w-full h-1"
                        />
                      </label>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Text Color</span>
                      <input
                        type="color"
                        value={selectedOverlay.color}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            overlays: p.overlays.map((o) =>
                              o.id === selectedOverlay.id ? { ...o, color: e.target.value } : o
                            ),
                          }))
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TRANSITIONS & VISUAL EFFECTS TAB */}
            {tab === 'fx' && (
              <div className="space-y-4">
                {selectedClip && (
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                    <div className="font-semibold text-white">Clip Intro Transition</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {TRANSITIONS.map((t) => (
                        <button
                          key={t}
                          onClick={() => updateSelectedClip({ transitionIn: t })}
                          className={`py-1.5 px-2 rounded-lg capitalize border ${
                            selectedClip.transitionIn === t
                              ? 'bg-violet-600/30 border-violet-400 text-white'
                              : 'bg-white/5 border-white/10 text-zinc-400'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <label className="block space-y-1 pt-1">
                      <div className="flex justify-between text-zinc-400">
                        <span>Duration</span>
                        <span>{selectedClip.transitionDuration}s</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={2.0}
                        step={0.1}
                        value={selectedClip.transitionDuration}
                        onChange={(e) =>
                          updateSelectedClip({ transitionDuration: parseFloat(e.target.value) })
                        }
                        className="w-full h-1"
                      />
                    </label>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Visual Effects</span>
                    <button
                      onClick={() =>
                        updateProject((p) => ({
                          ...p,
                          visualEffects: JSON.parse(JSON.stringify(DEFAULT_VISUAL_EFFECTS)),
                        }))
                      }
                      className="text-[11px] text-violet-300"
                    >
                      Reset
                    </button>
                  </div>

                  {(
                    [
                      ['lightLeaks', 'Light Leaks'],
                      ['lensFlare', 'Lens Flare'],
                      ['filmGrain', 'Film Grain'],
                      ['glow', 'Studio Glow'],
                      ['particles', 'Floating Particles'],
                      ['vhsDistortion', 'VHS Distortion'],
                      ['retroFlicker', 'Retro Flicker'],
                      ['cameraShake', 'Camera Shake'],
                      ['motionBlur', 'Motion Blur'],
                    ] as [keyof VisualEffectsState, string][]
                  ).map(([key, label]) => {
                    const fx = project.visualEffects[key];
                    return (
                      <div key={key} className="space-y-1 pb-1 border-b border-white/5 last:border-0">
                        <div className="flex items-center justify-between">
                          <span className="text-zinc-200">{label}</span>
                          <button
                            onClick={() =>
                              updateProject((p) => ({
                                ...p,
                                visualEffects: {
                                  ...p.visualEffects,
                                  [key]: { ...fx, enabled: !fx.enabled },
                                },
                              }))
                            }
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              fx.enabled ? 'bg-cyan-500/25 text-cyan-200' : 'bg-white/5 text-zinc-500'
                            }`}
                          >
                            {fx.enabled ? 'ON' : 'OFF'}
                          </button>
                        </div>
                        {fx.enabled && (
                          <input
                            type="range"
                            min={5}
                            max={100}
                            value={fx.intensity}
                            onChange={(e) =>
                              updateProject((p) => ({
                                ...p,
                                visualEffects: {
                                  ...p.visualEffects,
                                  [key]: { ...fx, intensity: Number(e.target.value) },
                                },
                              }))
                            }
                            className="w-full h-1"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* BACKGROUND MUSIC TAB */}
            {tab === 'music' && (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 text-violet-400" /> Music Mix Level
                    </span>
                    <span className="font-mono text-cyan-300">{project.noiseRemoval.musicVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={project.noiseRemoval.musicVolume}
                    onChange={(e) =>
                      updateProject((p) => ({
                        ...p,
                        noiseRemoval: { ...p.noiseRemoval, musicVolume: Number(e.target.value) },
                      }))
                    }
                    className="w-full h-1.5"
                  />
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-zinc-400">Auto-Duck Music on Speech</span>
                    <button
                      onClick={() =>
                        updateProject((p) => ({
                          ...p,
                          noiseRemoval: {
                            ...p.noiseRemoval,
                            autoDuckMusic: p.noiseRemoval.autoDuckMusic === false,
                          },
                        }))
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        project.noiseRemoval.autoDuckMusic !== false
                          ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                          : 'bg-white/5 border-white/10 text-zinc-400'
                      }`}
                    >
                      {project.noiseRemoval.autoDuckMusic !== false ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                {project.audioTracks.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                      Active Audio Tracks ({project.audioTracks.length})
                    </div>
                    {project.audioTracks.map((trk) => (
                      <div
                        key={trk.id}
                        className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/25 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{trk.name}</div>
                            <div className="text-[10px] text-zinc-400 uppercase">
                              {trk.kind} • {trk.startTime.toFixed(1)}s sync
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            {trk.kind === 'music' && (
                              <button
                                onClick={() =>
                                  updateProject((p) => ({
                                    ...p,
                                    audioTracks: p.audioTracks.map((a) =>
                                      a.id === trk.id ? { ...a, loop: a.loop === false } : a
                                    ),
                                  }))
                                }
                                title="Loop music"
                                className={`p-1.5 rounded-lg border ${
                                  trk.loop !== false
                                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                                    : 'bg-white/5 border-white/10 text-zinc-400'
                                }`}
                              >
                                <Repeat className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              onClick={() =>
                                updateProject((p) => ({
                                  ...p,
                                  audioTracks: p.audioTracks.map((a) =>
                                    a.id === trk.id ? { ...a, muted: !a.muted } : a
                                  ),
                                }))
                              }
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10"
                            >
                              {trk.muted ? (
                                <VolumeX className="w-3.5 h-3.5 text-red-400" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                            </button>
                            <button
                              onClick={() =>
                                updateProject(
                                  (p) => ({
                                    ...p,
                                    audioTracks: p.audioTracks.filter((a) => a.id !== trk.id),
                                  }),
                                  true
                                )
                              }
                              className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[10px]">
                          <label className="space-y-0.5">
                            <span className="text-zinc-400">Sync Start ({trk.startTime.toFixed(1)}s)</span>
                            <input
                              type="range"
                              min={0}
                              max={30}
                              step={0.2}
                              value={trk.startTime}
                              onChange={(e) =>
                                updateProject((p) => ({
                                  ...p,
                                  audioTracks: p.audioTracks.map((a) =>
                                    a.id === trk.id ? { ...a, startTime: parseFloat(e.target.value) } : a
                                  ),
                                }))
                              }
                              className="w-full h-1"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-zinc-400">Trim End ({trk.trimEnd.toFixed(1)}s)</span>
                            <input
                              type="range"
                              min={Math.min(trk.duration, trk.trimStart + 1)}
                              max={trk.duration}
                              step={0.5}
                              value={trk.trimEnd}
                              onChange={(e) =>
                                updateProject((p) => ({
                                  ...p,
                                  audioTracks: p.audioTracks.map((a) =>
                                    a.id === trk.id ? { ...a, trimEnd: parseFloat(e.target.value) } : a
                                  ),
                                }))
                              }
                              className="w-full h-1"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <BackgroundMusicLibrary
                  compact
                  addedPresetNames={project.audioTracks.filter((a) => a.kind === 'music').map((a) => a.name)}
                  actionLabel="Add"
                  onSelectPreset={async (preset: BuiltInMusicPreset) => {
                    const gen = await generateBuiltInAudioTrack(preset.id);
                    const mediaKey = `audio_${Date.now()}_${preset.id}`;
                    await saveMediaBlob(mediaKey, gen.blob);
                    updateProject((p) => ({
                      ...p,
                      audioTracks: [
                        ...p.audioTracks,
                        {
                          id: `trk_${Date.now()}`,
                          name: preset.name,
                          kind: 'music',
                          mediaKey,
                          objectUrl: gen.url,
                          duration: gen.duration,
                          startTime: 0,
                          trimStart: 0,
                          trimEnd: gen.duration,
                          volume: 0.55,
                          muted: false,
                          fadeIn: 0.8,
                          fadeOut: 1.2,
                          loop: true,
                          licenseNote: HISTORICAL_COPYRIGHT_NOTICE,
                        },
                      ],
                    }), true);
                    showToast(`Added "${preset.name}" background music to timeline`);
                  }}
                  onUploadCustomMusic={async (file: File) => {
                    try {
                      const url = URL.createObjectURL(file);
                      const buf = await decodeAudioFromUrl(url);
                      const mediaKey = `music_${Date.now()}`;
                      await saveMediaBlob(mediaKey, file);
                      updateProject((p) => ({
                        ...p,
                        audioTracks: [
                          ...p.audioTracks,
                          {
                            id: `mus_${Date.now()}`,
                            name: file.name.replace(/\.[^.]+$/, ''),
                            kind: 'music',
                            mediaKey,
                            objectUrl: url,
                            duration: buf.duration,
                            startTime: 0,
                            trimStart: 0,
                            trimEnd: buf.duration,
                            volume: 0.55,
                            muted: false,
                            fadeIn: 0.8,
                            fadeOut: 1.2,
                          },
                        ],
                      }), true);
                      showToast(`Added "${file.name}" to timeline`);
                    } catch {
                      showToast('Could not decode audio file. Try MP3, WAV, or M4A.');
                    }
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Track Timeline at Bottom */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-semibold text-white">
            <Layers className="w-4 h-4 text-violet-400" />
            Multi-Track Timeline
          </div>
          <span className="font-mono text-zinc-400">
            Playhead: {playhead.toFixed(2)}s / {totalDuration.toFixed(2)}s
          </span>
        </div>

        {/* Video Clips Track */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-zinc-400 flex items-center gap-1">
              <Film className="w-3.5 h-3.5 text-blue-400" /> Video
            </span>
            <div className="flex-1 flex items-center gap-1.5 overflow-x-auto bg-white/5 rounded-xl p-1.5 min-h-[48px] border border-white/5">
              {project.clips.length === 0 ? (
                <span className="text-zinc-500 px-2">Empty video track — upload or record a clip</span>
              ) : (
                project.clips.map((c) => {
                  const dur = getClipEffectiveDuration(c);
                  const active = selectedClip?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setSelectedClipId(c.id)}
                      style={{ minWidth: `${Math.max(110, Math.round(dur * 24))}px` }}
                      className={`px-3 py-2 rounded-lg text-left transition border ${
                        active
                          ? 'bg-violet-600/35 border-violet-400 text-white'
                          : 'bg-blue-600/20 border-blue-400/25 text-zinc-200'
                      }`}
                    >
                      <div className="font-semibold truncate text-[11px]">{c.name}</div>
                      <div className="text-[10px] text-zinc-300 font-mono">
                        {dur.toFixed(1)}s • {c.speed}x
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Text & Stickers Track */}
          <div className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-zinc-400 flex items-center gap-1">
              <Type className="w-3.5 h-3.5 text-amber-400" /> Overlays
            </span>
            <div className="flex-1 flex items-center gap-1.5 overflow-x-auto bg-white/5 rounded-xl p-1.5 min-h-[40px] border border-white/5">
              {project.overlays.length === 0 ? (
                <span className="text-zinc-500 px-2">No text or sticker layers</span>
              ) : (
                project.overlays.map((ov) => (
                  <button
                    key={ov.id}
                    onClick={() => {
                      setSelectedOverlayId(ov.id);
                      setTab('text');
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] truncate max-w-[160px] ${
                      selectedOverlayId === ov.id
                        ? 'bg-amber-500/30 border-amber-400 text-white'
                        : 'bg-amber-500/15 border-amber-400/25 text-amber-100'
                    }`}
                  >
                    {ov.content} ({ov.startTime.toFixed(1)}s–{ov.endTime.toFixed(1)}s)
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Audio Track */}
          <div className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-zinc-400 flex items-center gap-1">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> Audio
            </span>
            <div className="flex-1 flex items-center gap-1.5 overflow-x-auto bg-white/5 rounded-xl p-1.5 min-h-[40px] border border-white/5">
              {project.noiseRemoval.enabled && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold">
                  AI Cleaned Voice ({project.noiseRemoval.strength}%)
                </span>
              )}
              {project.audioTracks.map((a) => (
                <span
                  key={a.id}
                  onClick={() => setTab('music')}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/30 text-cyan-100 text-[11px] cursor-pointer"
                >
                  {a.name}
                </span>
              ))}
              {!project.noiseRemoval.enabled && project.audioTracks.length === 0 && (
                <button
                  onClick={() => setTab('music')}
                  className="text-zinc-400 hover:text-cyan-300 px-2 text-left transition"
                >
                  Original clip audio • Click here to add Inspiring, Love &amp; Background Music
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

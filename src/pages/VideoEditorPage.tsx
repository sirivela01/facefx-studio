import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  Download,
  Eye,
  FlipHorizontal2,
  Frame,
  Merge,
  Palette,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Sliders,
  Sparkles,
  Square,
  Sticker,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import {
  AiCutoutConfig,
  AiCutoutPoint,
  AspectRatio,
  ColorAdjustments,
  DEFAULT_AI_CUTOUT_CONFIG,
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
  findClipAtTimelineTime,
  formatTimecode,
  getActiveMainClipAtTime,
  getCanvasDimensionsForAspect,
  getClipEffectiveDuration,
  getTotalTimelineDuration,
  mergeWithNextClip,
  parseTimecode,
  readVideoMetadata,
  resetClipsToOriginal,
  splitClipAtTimelineTime,
} from '@/video-editor/timelineUtils';
import { CHARACTER_CATALOG, getCharacterById } from '@/characters/characterCatalog';
import { ThreeCharacterStage } from '@/characters/threeCharacterStage';
import { faceLandmarkerService } from '@/face-tracking/faceLandmarkerService';
import { ExpressionSmoother, SmoothedExpressionState } from '@/animations/expressionSmoother';
import { CanvasFrameStabilizer } from '@/camera/frameBuffer';
import { aiCutoutEngine, CutoutMaskResult, preloadCutoutBgImage } from '@/cutout/aiCutoutEngine';
import { AiCutoutPanel } from '@/components/AiCutoutPanel';

type InspectorTab = 'clips' | 'cutout' | 'filters' | 'frames' | 'text' | 'fx';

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
    canUndo,
    canRedo,
    undo,
    redo,
    showToast,
  } = useStudio();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoElementsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const threeStageRef = useRef<ThreeCharacterStage | null>(null);
  const smootherRef = useRef<ExpressionSmoother>(new ExpressionSmoother());
  const clipStabilizersRef = useRef<Map<string, CanvasFrameStabilizer>>(new Map());
  const compositeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderPreviewRef = useRef<(overrideTime?: number) => void>(() => {});
  const isPlayingRef = useRef(false);
  const playheadRef = useRef(0);
  const activeSegKeyRef = useRef<string | null>(null);
  const seekPendingSegRef = useRef<string | null>(null);
  const lastFaceDetectAtRef = useRef(0);
  const lastDetectedFacesRef = useRef<SmoothedExpressionState[]>([]);
  const customBgVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastCutoutMaskRef = useRef<CutoutMaskResult | null>(null);
  const lastCutoutAtRef = useRef(0);
  const cutoutAnalyzeAbortRef = useRef<AbortController | null>(null);
  const activeBrushStrokeRef = useRef<{
    id: string;
    type: 'include' | 'exclude';
    radius: number;
    points: { x: number; y: number }[];
    refAnchorX: number;
    refAnchorY: number;
  } | null>(null);
  const bgPanDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startOffsetX: number;
    startOffsetY: number;
    moved: boolean;
  } | null>(null);

  const [tab, setTab] = useState<InspectorTab>(() => {
    try {
      if (sessionStorage.getItem('facefx_open_cutout') === '1') {
        sessionStorage.removeItem('facefx_open_cutout');
        return 'cutout';
      }
    } catch {
      // ignore storage errors
    }
    return 'clips';
  });
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const [cutoutProcessing, setCutoutProcessing] = useState<{
    active: boolean;
    progress: number;
    stage: string;
  }>({ active: false, progress: 0, stage: '' });
  const [filterCat, setFilterCat] = useState<FilterCategory | 'all'>('all');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id ?? null
  );
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  isPlayingRef.current = isPlaying;
  const [playhead, setPlayhead] = useState(0);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [trimStartInput, setTrimStartInput] = useState('00:00:00.00');
  const [trimEndInput, setTrimEndInput] = useState('00:00:00.00');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const totalDuration = Math.max(0.1, getTotalTimelineDuration(project.clips));
  const selectedClip =
    project.clips.find((c) => c.id === selectedClipId) ?? project.clips[0] ?? null;

  const projectRef = useRef(project);
  projectRef.current = project;
  const compareOriginalRef = useRef(compareOriginal);
  compareOriginalRef.current = compareOriginal;
  const totalDurationRef = useRef(totalDuration);
  totalDurationRef.current = totalDuration;

  const jumpPlayheadTo = useCallback((nextSec: number) => {
    const clamped = Math.max(0, Math.min(totalDurationRef.current, nextSec));
    playheadRef.current = clamped;
    activeSegKeyRef.current = null;
    seekPendingSegRef.current = null;
    setPlayhead(clamped);
  }, []);

  useEffect(() => {
    if (selectedClip) {
      setTrimStartInput(formatTimecode(selectedClip.trimStart));
      setTrimEndInput(formatTimecode(selectedClip.trimEnd));
    }
  }, [selectedClip?.id, selectedClip?.trimStart, selectedClip?.trimEnd]);

  useEffect(() => {
    if (!selectedClipId && project.clips[0]) {
      setSelectedClipId(project.clips[0].id);
    }
  }, [project.clips, selectedClipId]);

  useEffect(() => {
    threeStageRef.current = new ThreeCharacterStage();
    return () => {
      cutoutAnalyzeAbortRef.current?.abort();
      if (customBgVideoRef.current) {
        customBgVideoRef.current.pause();
        customBgVideoRef.current.removeAttribute('src');
        customBgVideoRef.current = null;
      }
      threeStageRef.current?.dispose();
    };
  }, []);

  // Warm up AI Cutout neural segmentation whenever enabled
  useEffect(() => {
    if (project.aiCutout?.enabled) {
      void aiCutoutEngine.ensureInitialized().then(() => renderPreviewRef.current());
    }
  }, [project.aiCutout?.enabled]);

  // Preload custom background image for AI Cutout and redraw immediately once decoded
  const cutoutBgImageUrl = project.aiCutout?.bgCustomImageUrl ?? null;
  useEffect(() => {
    if (!cutoutBgImageUrl) return;
    const loaded = preloadCutoutBgImage(cutoutBgImageUrl, () => renderPreviewRef.current());
    if (loaded) renderPreviewRef.current();
  }, [cutoutBgImageUrl]);

  // Manage looping/synced custom background video element for AI Cutout
  const cutoutBgVideoUrl = project.aiCutout?.bgCustomVideoUrl ?? null;
  useEffect(() => {
    if (!cutoutBgVideoUrl) {
      if (customBgVideoRef.current) {
        customBgVideoRef.current.pause();
        customBgVideoRef.current.removeAttribute('src');
        customBgVideoRef.current = null;
      }
      return;
    }
    const bv = document.createElement('video');
    bv.src = cutoutBgVideoUrl;
    bv.muted = true;
    bv.loop = true;
    bv.playsInline = true;
    bv.preload = 'auto';
    bv.onloadeddata = () => renderPreviewRef.current();
    customBgVideoRef.current = bv;
    return () => {
      bv.pause();
      bv.removeAttribute('src');
    };
  }, [cutoutBgVideoUrl]);

  // Preload hidden <video> elements for clips
  useEffect(() => {
    const map = videoElementsRef.current;
    const urls = new Set(project.clips.map((c) => c.objectUrl).filter(Boolean));
    const clipIds = new Set(project.clips.map((c) => c.id));
    for (const [u, el] of map.entries()) {
      if (!urls.has(u)) {
        el.pause();
        el.onloadeddata = null;
        el.onseeked = null;
        map.delete(u);
      }
    }
    for (const cid of clipStabilizersRef.current.keys()) {
      if (!clipIds.has(cid)) {
        clipStabilizersRef.current.delete(cid);
      }
    }
    for (const clip of project.clips) {
      if (clip.objectUrl && !map.has(clip.objectUrl)) {
        const v = document.createElement('video');
        v.src = clip.objectUrl;
        v.playsInline = true;
        v.preload = 'auto';
        v.muted = true; // Unmuted cleanly for active clip during playback when audio enabled
        v.onloadeddata = () => renderPreviewRef.current();
        const applyResolvedDur = (realDur: number) => {
          if (!Number.isFinite(realDur) || realDur <= 0.2) return;
          updateProject((p) => ({
            ...p,
            clips: p.clips.map((c) => {
              if (c.objectUrl !== clip.objectUrl) return c;
              if (Math.abs(c.sourceDuration - realDur) < 0.25) return c;
              const wasUntrimmed = Math.abs(c.trimEnd - c.sourceDuration) < 0.15;
              return {
                ...c,
                sourceDuration: realDur,
                trimEnd: wasUntrimmed ? realDur : Math.min(realDur, c.trimEnd),
              };
            }),
          }));
        };
        v.onloadedmetadata = () => {
          if (Number.isFinite(v.duration) && v.duration > 0.2) {
            applyResolvedDur(v.duration);
          } else {
            void readVideoMetadata(clip.objectUrl)
              .then((meta) => applyResolvedDur(meta.duration))
              .catch(() => {});
          }
        };
        v.ondurationchange = () => applyResolvedDur(v.duration);
        v.onseeked = () => {
          if (!isPlayingRef.current) renderPreviewRef.current();
        };
        map.set(clip.objectUrl, v);
      }
    }
  }, [project.clips, updateProject]);

  // Sync overlay/music audio tracks cleanly without stutter-seeking
  const syncAudioTracksAtTime = useCallback((atSec: number, playing: boolean) => {
    const aMap = audioElementsRef.current;
    const curProj = projectRef.current;
    if (!playing) {
      for (const a of aMap.values()) {
        if (!a.paused) a.pause();
      }
      return;
    }
    for (const trk of curProj.audioTracks) {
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
              ? trk.volume * (curProj.noiseRemoval.musicVolume / 100)
              : trk.volume
          );
      const trackSpan = Math.max(0.2, trk.trimEnd - trk.trimStart);
      const shouldLoop = trk.kind === 'music' && trk.loop !== false;
      if (shouldLoop && atSec >= trk.startTime) {
        a.loop = true;
        const wrappedLocal = trk.trimStart + ((atSec - trk.startTime) % trackSpan);
        if (!a.seeking && Math.abs(a.currentTime - wrappedLocal) > 0.65) {
          a.currentTime = wrappedLocal;
        }
        if (a.paused) a.play().catch(() => {});
      } else {
        a.loop = false;
        const trackLocal = atSec - trk.startTime + trk.trimStart;
        if (trackLocal >= trk.trimStart && trackLocal <= trk.trimEnd) {
          if (!a.seeking && Math.abs(a.currentTime - trackLocal) > 0.6) {
            a.currentTime = trackLocal;
          }
          if (a.paused) a.play().catch(() => {});
        } else if (!a.paused) {
          a.pause();
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!isPlaying) {
      syncAudioTracksAtTime(playheadRef.current, false);
    }
  }, [isPlaying, syncAudioTracksAtTime]);

  // Master-clock playback loop: uses active <video>.currentTime during forward playback
  // so audio never stutters or gets stuck in drift-seek loops.
  useEffect(() => {
    if (!isPlaying) {
      activeSegKeyRef.current = null;
      seekPendingSegRef.current = null;
      for (const el of videoElementsRef.current.values()) {
        el.muted = true;
        if (!el.paused) el.pause();
      }
      setPlayhead(playheadRef.current);
      return;
    }

    activeSegKeyRef.current = null;
    seekPendingSegRef.current = null;
    let last = performance.now();
    let lastUiSync = last;
    let stallWaitMs = 0;
    let raf = 0;

    const step = (now: number) => {
      if (!isPlayingRef.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      const curProj = projectRef.current;
      const curDur = totalDurationRef.current;
      let nextT = playheadRef.current;

      const active = getActiveMainClipAtTime(
        curProj.clips,
        Math.max(0, Math.min(nextT, Math.max(0, curDur - 0.002)))
      );
      const v = active ? videoElementsRef.current.get(active.clip.objectUrl) : undefined;

      for (const [url, el] of videoElementsRef.current.entries()) {
        if (!active || url !== active.clip.objectUrl) {
          el.muted = true;
          if (!el.paused) el.pause();
        }
      }

      if (active && v && !active.clip.reversed) {
        const speed = Math.max(0.25, Math.min(4, active.clip.speed || 1));
        if (Math.abs(v.playbackRate - speed) > 0.01) {
          v.playbackRate = speed;
        }
        const shouldMuteVoice = Boolean(curProj.muteOriginalVideoAudio || active.clip.muted);
        if (v.muted !== shouldMuteVoice) {
          v.muted = shouldMuteVoice;
        }
        if (!shouldMuteVoice) {
          const targetVol = Math.max(
            0,
            Math.min(1, active.clip.volume * (curProj.noiseRemoval.originalAudioVolume / 100))
          );
          if (Math.abs(v.volume - targetVol) > 0.01) {
            v.volume = targetVol;
          }
        }

        const segKey = `${active.clip.id}:${active.clip.trimStart}:${active.clip.trimEnd}`;
        if (activeSegKeyRef.current !== segKey) {
          activeSegKeyRef.current = segKey;
          seekPendingSegRef.current = segKey;
          stallWaitMs = 0;
          if (Math.abs(v.currentTime - active.localTime) > 0.08) {
            v.currentTime = active.localTime;
          }
          if (v.paused && v.readyState >= 2) {
            void v.play().catch(() => {
              v.muted = true;
              void v.play().catch(() => {});
            });
          }
        } else if (seekPendingSegRef.current === segKey) {
          stallWaitMs += dt * 1000;
          if (!v.seeking && v.readyState >= 2) {
            if (v.paused) {
              void v.play().catch(() => {
                v.muted = true;
                void v.play().catch(() => {});
              });
            }
            if (!v.paused || stallWaitMs > 900) {
              seekPendingSegRef.current = null;
            }
          } else if (stallWaitMs > 1800) {
            seekPendingSegRef.current = null;
          }
        } else {
          if (v.paused && !v.ended && v.readyState >= 2) {
            void v.play().catch(() => {
              v.muted = true;
              void v.play().catch(() => {});
            });
          } else if (!v.seeking) {
            const clipElapsed = Math.max(0, (v.currentTime - active.clip.trimStart) / speed);
            let masterTime = active.clipStartTimeline + clipElapsed;
            if (v.ended || v.currentTime >= active.clip.trimEnd - 0.025) {
              const nextSegStart = active.clipStartTimeline + getClipEffectiveDuration(active.clip);
              masterTime = nextSegStart >= curDur - 0.01 ? curDur : Math.min(curDur, nextSegStart + 0.002);
              activeSegKeyRef.current = null;
            }
            nextT = masterTime;
          }
        }
      } else {
        nextT = nextT + dt;
      }

      if (nextT >= curDur - 0.008 && curDur > 0.05) {
        playheadRef.current = 0;
        setPlayhead(0);
        setIsPlaying(false);
        return;
      }

      playheadRef.current = nextT;
      renderPreviewRef.current(nextT);
      syncAudioTracksAtTime(nextT, true);

      if (now - lastUiSync >= 55) {
        lastUiSync = now;
        setPlayhead(nextT);
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, syncAudioTracksAtTime]);

  // Render frame onto preview canvas without black seek-flicker
  const renderPreviewFrame = useCallback((overrideTime?: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const curProj = projectRef.current;
    const curDur = totalDurationRef.current;
    const curCompare = compareOriginalRef.current;
    const playing = isPlayingRef.current;
    const curTime = overrideTime ?? playheadRef.current;

    const dims = getCanvasDimensionsForAspect(curProj.aspectRatio, '720p');
    const { width, height } = dims;

    if (!compositeCanvasRef.current) {
      compositeCanvasRef.current = document.createElement('canvas');
    }
    const offCanvas = compositeCanvasRef.current;
    if (offCanvas.width !== width || offCanvas.height !== height) {
      offCanvas.width = width;
      offCanvas.height = height;
    }
    const ctx = offCanvas.getContext('2d');
    const displayCtx = canvas.getContext('2d');
    if (!ctx || !displayCtx) return;

    const blitToDisplay = () => {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      displayCtx.drawImage(offCanvas, 0, 0, width, height);
    };

    const active = getActiveMainClipAtTime(
      curProj.clips,
      Math.max(0, Math.min(curTime, Math.max(0, curDur - 0.002)))
    );
    if (!active) {
      for (const el of videoElementsRef.current.values()) {
        el.muted = true;
        if (!el.paused) el.pause();
      }
      if (curProj.clips.length > 0) {
        return;
      }
      ctx.fillStyle = '#05050a';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#52525b';
      ctx.font = '600 18px Outfit, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Upload or record a video clip to begin editing', width / 2, height / 2);
      blitToDisplay();
      return;
    }

    const v = videoElementsRef.current.get(active.clip.objectUrl);
    if (v && (!playing || active.clip.reversed)) {
      v.muted = true;
      if (!v.paused) v.pause();
      if (!v.seeking && Math.abs(v.currentTime - active.localTime) > 0.05) {
        v.currentTime = active.localTime;
      }
    }

    let stabilizer = clipStabilizersRef.current.get(active.clip.id);
    if (!stabilizer) {
      stabilizer = new CanvasFrameStabilizer();
      clipStabilizersRef.current.set(active.clip.id, stabilizer);
    }

    const frameW = v && v.videoWidth > 0 ? v.videoWidth : width;
    const frameH = v && v.videoHeight > 0 ? v.videoHeight : height;
    const frameSource = v ? stabilizer.captureVideoFrame(v, frameW, frameH) : null;

    // Wait cleanly without clearing preview to black if very first frame hasn't finished initial decode yet
    if (!frameSource) {
      return;
    }

    ctx.fillStyle = '#05050a';
    ctx.fillRect(0, 0, width, height);

    const preset = curCompare ? null : getFilterPresetById(curProj.activeFilterId);
    const effAdj = curCompare
      ? DEFAULT_COLOR_ADJUSTMENTS
      : mergeAdjustments(curProj.colorAdjustments, preset);
    const cssFilter = curCompare ? 'none' : buildFilterCssString(effAdj);

    const transDur = active.clip.transitionDuration;
    const transProgress =
      transDur > 0 && active.clipElapsed < transDur ? active.clipElapsed / transDur : 1;
    const tr = computeTransitionTransform(active.clip.transitionIn, transProgress, width, height);

    const charDef = getCharacterById(curProj.activeCharacterId);
    const hasActiveCharacter = Boolean(!curCompare && charDef && active.clip.appliedCharacterId === charDef.id && threeStageRef.current);
    const curCutout: AiCutoutConfig = curProj.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG;
    const cutoutEnabled = Boolean(!curCompare && curCutout.enabled);

    // Detect face landmarks if either 3D Character Head or Tracked AI Cutout needs face anchors
    if (hasActiveCharacter || (cutoutEnabled && curCutout.trackSubject)) {
      const nowMs = performance.now();
      const shouldDetect =
        !playing ||
        nowMs - lastFaceDetectAtRef.current >= 55 ||
        lastDetectedFacesRef.current.length === 0;
      if (shouldDetect) {
        lastFaceDetectAtRef.current = nowMs;
        const detected = faceLandmarkerService.detectVideoFrame(frameSource, curTime * 1000, {
          mouthThreshold: curProj.characterCustomization.mouthThreshold,
        });
        if (detected.length > 0) {
          lastDetectedFacesRef.current = detected.map((f) => smootherRef.current.update(f, curTime * 1000));
        } else if (!playing) {
          lastDetectedFacesRef.current = [];
        }
      }
    }

    if (cutoutEnabled) {
      const bgVid = customBgVideoRef.current;
      if (bgVid && curCutout.bgType === 'custom-video' && bgVid.readyState >= 2) {
        const bgDur = Number.isFinite(bgVid.duration) && bgVid.duration > 0.2 ? bgVid.duration : 0;
        if (playing) {
          if (bgVid.paused) void bgVid.play().catch(() => {});
        } else if (bgDur > 0) {
          if (!bgVid.paused) bgVid.pause();
          const targetBgT = active.localTime % bgDur;
          if (!bgVid.seeking && Math.abs(bgVid.currentTime - targetBgT) > 0.08) {
            bgVid.currentTime = targetBgT;
          }
        }
      }

      const nowMs = performance.now();
      if (!playing || nowMs - lastCutoutAtRef.current >= 22 || !lastCutoutMaskRef.current) {
        lastCutoutAtRef.current = nowMs;
        const computed = aiCutoutEngine.computeMaskForFrame(
          active.clip.id,
          frameSource,
          active.localTime,
          curCutout,
          lastDetectedFacesRef.current,
          !playing
        );
        if (computed) lastCutoutMaskRef.current = computed;
      }

      aiCutoutEngine.renderComposite(
        ctx,
        frameSource,
        width,
        height,
        curCutout,
        lastCutoutMaskRef.current,
        {
          drawCheckerboard: true,
          customBgVideo: bgVid,
          cssFilter,
          flipH: active.clip.flipH,
          clipRotateDeg: active.clip.rotate,
          clipCrop: active.clip.crop,
        }
      );
    } else {
      ctx.save();
      ctx.globalAlpha = active.clip.opacity * tr.alpha;
      ctx.filter = tr.blurPx > 0 ? `${cssFilter === 'none' ? '' : cssFilter + ' '}blur(${tr.blurPx}px)` : cssFilter;

      let shakeX = 0;
      let shakeY = 0;
      if (!curCompare && curProj.visualEffects.cameraShake.enabled) {
        const amp = (curProj.visualEffects.cameraShake.intensity / 100) * 12;
        shakeX = Math.sin(curTime * 33) * amp;
        shakeY = Math.cos(curTime * 29) * amp;
      }

      ctx.translate(width / 2 + tr.translateX + shakeX, height / 2 + tr.translateY + shakeY);
      ctx.rotate((active.clip.rotate * Math.PI) / 180 + tr.rotateRad);
      ctx.scale((active.clip.flipH ? -1 : 1) * tr.scale, tr.scale);

      const crop = active.clip.crop;
      const sx = crop.x * frameSource.width;
      const sy = crop.y * frameSource.height;
      const sw = Math.max(1, crop.width * frameSource.width);
      const sh = Math.max(1, crop.height * frameSource.height);

      const vidAspect = sw / sh;
      const outAspect = width / height;
      let drawW = width;
      let drawH = height;
      if (vidAspect > outAspect) drawW = height * vidAspect;
      else drawH = width / vidAspect;

      ctx.drawImage(frameSource, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      if (tr.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255,255,255,${tr.flashAlpha})`;
        ctx.fillRect(0, 0, width, height);
      }
    }

    // Apply Full 3D Character Head preview (follows cutout subject transform if AI Cutout moved/zoomed subject)
    if (hasActiveCharacter && charDef && threeStageRef.current && lastDetectedFacesRef.current.length > 0) {
      const mc = threeStageRef.current.renderCharacters(
        charDef,
        lastDetectedFacesRef.current,
        curProj.characterCustomization,
        width,
        height,
        false,
        curTime
      );
      if (mc) {
        if (cutoutEnabled) {
          ctx.save();
          const dx = (curCutout.subjectX / 100) * width;
          const dy = (curCutout.subjectY / 100) * height;
          const sc = Math.max(0.35, Math.min(2.5, curCutout.subjectScale));
          ctx.translate(width / 2 + dx, height / 2 + dy);
          ctx.scale(sc, sc);
          ctx.drawImage(mc, -width / 2, -height / 2, width, height);
          ctx.restore();
        } else {
          ctx.drawImage(mc, 0, 0, width, height);
        }
      }
    }

    if (!curCompare) {
      renderFilterOverlays(ctx, width, height, effAdj, preset?.specialEffect, curTime);
      renderVisualEffectsOnCanvas(ctx, width, height, curProj.visualEffects, curTime);
      renderFrameOnCanvas(ctx, width, height, curProj.frameConfig, curTime);
      renderOverlaysOnCanvas(ctx, width, height, curProj.overlays, curTime);
    }

    if (tabRef.current === 'cutout' && cutoutEnabled) {
      aiCutoutEngine.drawInteractiveOverlay(ctx, width, height, curCutout, active.clip.flipH);
    }

    blitToDisplay();
  }, []);

  renderPreviewRef.current = renderPreviewFrame;

  // Render static/scrubbed frame immediately when paused or project changes
  useEffect(() => {
    if (!isPlaying) {
      playheadRef.current = playhead;
      renderPreviewFrame(playhead);
    }
  }, [
    compareOriginal,
    isPlaying,
    playhead,
    project,
    renderPreviewFrame,
    totalDuration,
  ]);

  const updateSelectedClip = useCallback(
    (patch: Partial<NonNullable<typeof selectedClip>>) => {
      if (!selectedClip) return;
      updateProject(
        (p) => ({
          ...p,
          clips: p.clips.map((c) => (c.id === selectedClip.id ? { ...c, ...patch } : c)),
        }),
        true
      );
    },
    [selectedClip, updateProject]
  );

  const handleStopPlayback = useCallback(() => {
    setIsPlaying(false);
    jumpPlayheadTo(0);
  }, [jumpPlayheadTo]);

  const handleStepFrames = useCallback(
    (frames: number) => {
      setIsPlaying(false);
      const next = Math.max(0, Math.min(totalDurationRef.current, playheadRef.current + frames / 30));
      jumpPlayheadTo(Number(next.toFixed(3)));
    },
    [jumpPlayheadTo]
  );

  const handleSetTrimStartToPlayhead = useCallback(() => {
    if (!selectedClip) return;
    const active = getActiveMainClipAtTime(project.clips, playhead);
    const targetClip = active?.clip ?? selectedClip;
    const localT = active && active.clip.id === targetClip.id ? active.localTime : targetClip.trimStart;
    const nextStart = Math.max(0, Math.min(localT, targetClip.trimEnd - 0.2));
    updateProject(
      (p) => ({
        ...p,
        clips: p.clips.map((c) => (c.id === targetClip.id ? { ...c, trimStart: Number(nextStart.toFixed(2)) } : c)),
      }),
      true
    );
    setSelectedClipId(targetClip.id);
    showToast(`Trim Start set to ${formatTimecode(nextStart)}`);
  }, [playhead, project.clips, selectedClip, showToast, updateProject]);

  const handleSetTrimEndToPlayhead = useCallback(() => {
    if (!selectedClip) return;
    const active = getActiveMainClipAtTime(project.clips, playhead);
    const targetClip = active?.clip ?? selectedClip;
    const localT = active && active.clip.id === targetClip.id ? active.localTime : targetClip.trimEnd;
    const nextEnd = Math.min(targetClip.sourceDuration, Math.max(localT, targetClip.trimStart + 0.2));
    updateProject(
      (p) => ({
        ...p,
        clips: p.clips.map((c) => (c.id === targetClip.id ? { ...c, trimEnd: Number(nextEnd.toFixed(2)) } : c)),
      }),
      true
    );
    setSelectedClipId(targetClip.id);
    showToast(`Trim End set to ${formatTimecode(nextEnd)}`);
  }, [playhead, project.clips, selectedClip, showToast, updateProject]);

  const handleSplitAtPlayhead = useCallback(() => {
    const target = findClipAtTimelineTime(project.clips, playhead) ?? selectedClip;
    if (!target) return;
    const nextClips = splitClipAtTimelineTime(project.clips, target.id, playhead);
    if (nextClips.length === project.clips.length) {
      showToast('Move playhead inside the clip (away from edges) to split.');
      return;
    }
    updateProject((p) => ({ ...p, clips: nextClips }), true);
    showToast(`Clip split at ${formatTimecode(playhead)}`);
  }, [playhead, project.clips, selectedClip, showToast, updateProject]);

  const handleResetAllEdits = useCallback(() => {
    setIsPlaying(false);
    updateProject(
      (p) => ({
        ...p,
        clips: resetClipsToOriginal(p.clips),
      }),
      true
    );
    jumpPlayheadTo(0);
    setConfirmResetOpen(false);
    showToast('All trim & split edits reset to original clip(s)');
  }, [jumpPlayheadTo, showToast, updateProject]);

  // Keyboard shortcuts for precision frame navigation & trimming
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      switch (e.key) {
        case ' ':
          e.preventDefault();
          if (!isPlayingRef.current && playheadRef.current >= totalDurationRef.current - 0.05) {
            jumpPlayheadTo(0);
          }
          setIsPlaying((p) => !p);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          handleStepFrames(e.shiftKey ? -30 : -1);
          break;
        case 'ArrowRight':
          e.preventDefault();
          handleStepFrames(e.shiftKey ? 30 : 1);
          break;
        case 'i':
        case 'I':
          handleSetTrimStartToPlayhead();
          break;
        case 'o':
        case 'O':
          handleSetTrimEndToPlayhead();
          break;
        case 's':
        case 'S':
          handleSplitAtPlayhead();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleSetTrimEndToPlayhead,
    handleSetTrimStartToPlayhead,
    handleSplitAtPlayhead,
    handleStepFrames,
    jumpPlayheadTo,
    redo,
    undo,
  ]);

  const updateAiCutout = useCallback(
    (next: AiCutoutConfig, recordUndo = false) => {
      updateProject((p) => ({ ...p, aiCutout: next }), recordUndo);
    },
    [updateProject]
  );

  const mapPointerToSourceNorm = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const curCutout = projectRef.current.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG;
    const uDisp = (e.clientX - rect.left) / Math.max(1, rect.width);
    const vDisp = (e.clientY - rect.top) / Math.max(1, rect.height);

    // Invert subject position & zoom so manual clicks map directly onto source frame coordinates
    const sc = Math.max(0.35, Math.min(2.5, curCutout.subjectScale));
    const dxNorm = curCutout.subjectX / 100;
    const dyNorm = curCutout.subjectY / 100;
    let srcX = 0.5 + (uDisp - 0.5 - dxNorm) / sc;
    const srcY = 0.5 + (vDisp - 0.5 - dyNorm) / sc;
    if (selectedClip?.flipH) srcX = 1 - srcX;
    return {
      x: Math.max(0.01, Math.min(0.99, srcX)),
      y: Math.max(0.01, Math.min(0.99, srcY)),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const curCutout = projectRef.current.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG;
    if (tab !== 'cutout' || !curCutout.enabled || !selectedClip) return;

    // In Auto Mode with Custom Background Image, dragging on preview repositions background picture
    if (curCutout.mode === 'auto' && curCutout.bgType === 'custom-image' && curCutout.bgCustomImageUrl) {
      bgPanDragRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        startOffsetX: curCutout.bgOffsetX ?? 0,
        startOffsetY: curCutout.bgOffsetY ?? 0,
        moved: false,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // fallback handled cleanly via window listeners below
      }
      const onWinMove = (ev: PointerEvent) => {
        const bgDrag = bgPanDragRef.current;
        if (!bgDrag || !canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();
        const dxPct = ((ev.clientX - bgDrag.startClientX) / Math.max(1, rect.width)) * 100;
        const dyPct = ((ev.clientY - bgDrag.startClientY) / Math.max(1, rect.height)) * 100;
        const shouldRecordFirstUndo = !bgDrag.moved && (Math.abs(dxPct) > 0.25 || Math.abs(dyPct) > 0.25);
        if (shouldRecordFirstUndo) bgDrag.moved = true;
        const nextX = Math.max(-100, Math.min(100, Math.round(bgDrag.startOffsetX + dxPct)));
        const nextY = Math.max(-100, Math.min(100, Math.round(bgDrag.startOffsetY + dyPct)));
        updateProject(
          (p) => ({
            ...p,
            aiCutout: {
              ...(p.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG),
              bgOffsetX: nextX,
              bgOffsetY: nextY,
            },
          }),
          shouldRecordFirstUndo
        );
      };
      const onWinUp = () => {
        window.removeEventListener('pointermove', onWinMove);
        window.removeEventListener('pointerup', onWinUp);
        window.removeEventListener('pointercancel', onWinUp);
        bgPanDragRef.current = null;
      };
      window.addEventListener('pointermove', onWinMove);
      window.addEventListener('pointerup', onWinUp);
      window.addEventListener('pointercancel', onWinUp);
      return;
    }

    if (curCutout.mode !== 'manual') return;
    const pt = mapPointerToSourceNorm(e);
    if (!pt) return;
    const anchor = aiCutoutEngine.getLastAnchor();

    if (curCutout.manualTool === 'add-point' || curCutout.manualTool === 'remove-point') {
      const nextPt: AiCutoutPoint = {
        id: `cpt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        x: pt.x,
        y: pt.y,
        type: curCutout.manualTool === 'add-point' ? 'include' : 'exclude',
        refTimeSec: playheadRef.current,
        refAnchorX: anchor.x,
        refAnchorY: anchor.y,
      };
      updateAiCutout(
        { ...curCutout, points: [...curCutout.points, nextPt] },
        true
      );
      showToast(nextPt.type === 'include' ? 'Added subject selection point' : 'Excluded area point');
      return;
    }

    activeBrushStrokeRef.current = {
      id: `cst_${Date.now()}`,
      type: curCutout.manualTool === 'add-brush' ? 'include' : 'exclude',
      radius: curCutout.brushRadius,
      points: [pt],
      refAnchorX: anchor.x,
      refAnchorY: anchor.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (bgPanDragRef.current) return;

    const activeStroke = activeBrushStrokeRef.current;
    if (!activeStroke) return;
    const pt = mapPointerToSourceNorm(e);
    if (!pt) return;
    const prev = activeStroke.points[activeStroke.points.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.008) return;
    activeStroke.points.push(pt);
    const curCutout = projectRef.current.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG;
    aiCutoutEngine.clearCache();
    updateAiCutout(
      {
        ...curCutout,
        strokes: [
          ...curCutout.strokes.filter((s) => s.id !== activeStroke.id),
          { ...activeStroke, points: [...activeStroke.points] },
        ],
      },
      false
    );
  };

  const handleCanvasPointerUp = () => {
    if (bgPanDragRef.current) return;
    if (!activeBrushStrokeRef.current) return;
    const finished = {
      ...activeBrushStrokeRef.current,
      points: [...activeBrushStrokeRef.current.points],
    };
    activeBrushStrokeRef.current = null;
    const curCutout = projectRef.current.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG;
    updateAiCutout(
      {
        ...curCutout,
        strokes: [...curCutout.strokes.filter((s) => s.id !== finished.id), finished],
      },
      true
    );
    showToast('Applied manual brush refinement');
  };

  const handleAnalyzeFullVideoCutout = async () => {
    const clip = selectedClip;
    if (!clip) return;
    const v = videoElementsRef.current.get(clip.objectUrl);
    if (!v) return;

    setIsPlaying(false);
    cutoutAnalyzeAbortRef.current?.abort();
    const abortCtrl = new AbortController();
    cutoutAnalyzeAbortRef.current = abortCtrl;
    setCutoutProcessing({ active: true, progress: 2, stage: 'Initializing AI Cutout model...' });

    try {
      await Promise.all([aiCutoutEngine.ensureInitialized(), faceLandmarkerService.init()]);
      const curCutout = projectRef.current.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG;
      const startT = clip.trimStart;
      const endT = clip.trimEnd;
      const stepSec = 1 / 12; // 12 tracking keyframes/sec (fast + smooth!)
      const totalSteps = Math.max(1, Math.ceil((endT - startT) / stepSec));

      const probeCanvas = document.createElement('canvas');
      const pw = Math.max(2, v.videoWidth || 1280);
      const ph = Math.max(2, v.videoHeight || 720);
      probeCanvas.width = pw;
      probeCanvas.height = ph;
      const pCtx = probeCanvas.getContext('2d');
      if (!pCtx) throw new Error('Canvas unavailable for cutout analysis');

      for (let i = 0; i <= totalSteps; i++) {
        if (abortCtrl.signal.aborted) {
          showToast('Cutout tracking analysis stopped');
          return;
        }
        const t = Math.min(endT, startT + i * stepSec);
        await new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            v.removeEventListener('seeked', done);
            resolve();
          };
          if (Math.abs(v.currentTime - t) < 0.02 && v.readyState >= 2) {
            resolve();
            return;
          }
          v.addEventListener('seeked', done);
          v.currentTime = t;
          setTimeout(done, 220);
        });

        pCtx.drawImage(v, 0, 0, pw, ph);
        const faces = faceLandmarkerService.detectVideoFrame(probeCanvas, performance.now());
        aiCutoutEngine.computeMaskForFrame(clip.id, probeCanvas, t, curCutout, faces, false);

        const pct = Math.min(100, Math.round(((i + 1) / (totalSteps + 1)) * 100));
        setCutoutProcessing({
          active: true,
          progress: pct,
          stage: `Tracking subject (${t.toFixed(1)}s / ${endT.toFixed(1)}s)...`,
        });
        await new Promise((r) => setTimeout(r, 0));
      }

      setCutoutProcessing({ active: false, progress: 100, stage: 'Tracking complete' });
      renderPreviewRef.current();
      showToast('AI Cutout analyzed & tracked across the entire video!');
    } catch (err) {
      setCutoutProcessing({ active: false, progress: 0, stage: '' });
      showToast(err instanceof Error ? err.message : 'Cutout processing failed');
    } finally {
      cutoutAnalyzeAbortRef.current = null;
    }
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
      y: kind === 'watermark' ? 88 : 48,
      scale: 1,
      rotation: 0,
      fontFamily: 'Outfit',
      fontSize: kind === 'watermark' ? 16 : 34,
      color: '#ffffff',
      bgColor: 'transparent',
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

          {/* Clip & History Actions */}
          <button
            disabled={!selectedClip}
            onClick={handleSplitAtPlayhead}
            title="Split clip at current playhead (Shortcut: S)"
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs flex items-center gap-1"
          >
            <Scissors className="w-3.5 h-3.5 text-violet-300" /> Split at Playhead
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

          <div className="h-5 w-px bg-white/10 mx-1 hidden sm:block" />

          <button
            disabled={!canUndo}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs flex items-center gap-1"
          >
            <Undo2 className="w-3.5 h-3.5 text-zinc-200" /> Undo
          </button>
          <button
            disabled={!canRedo}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs flex items-center gap-1"
          >
            <Redo2 className="w-3.5 h-3.5 text-zinc-200" /> Redo
          </button>
          <button
            disabled={project.clips.length === 0}
            onClick={() => setConfirmResetOpen(true)}
            title="Reset all trims, splits & cut edits"
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-amber-300 text-xs flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Edits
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
            onClick={() => {
              setTab('cutout');
              if (!(project.aiCutout?.enabled)) {
                updateProject(
                  (p) => ({
                    ...p,
                    aiCutout: { ...(p.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG), enabled: true },
                  }),
                  true
                );
              }
            }}
            data-testid="toolbar-ai-cutout-btn"
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
              tab === 'cutout' || project.aiCutout?.enabled
                ? 'bg-cyan-500/25 border-cyan-400/60 text-white shadow-neon'
                : 'bg-white/5 hover:bg-white/10 border-white/15 text-cyan-200'
            }`}
          >
            <Scissors className="w-3.5 h-3.5 text-cyan-400" />
            AI Cutout
          </button>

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
            <canvas
              ref={canvasRef}
              data-testid="video-editor-preview-canvas"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className={`max-w-full max-h-[460px] object-contain ${
                tab === 'cutout' && project.aiCutout?.enabled && project.aiCutout?.mode === 'manual'
                  ? 'cursor-crosshair touch-none'
                  : tab === 'cutout' &&
                      project.aiCutout?.enabled &&
                      project.aiCutout?.mode === 'auto' &&
                      project.aiCutout?.bgType === 'custom-image' &&
                      project.aiCutout?.bgCustomImageUrl
                    ? 'cursor-grab active:cursor-grabbing touch-none'
                    : ''
              }`}
            />
          </div>

          {/* Playback & Precision Frame Controls */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  if (!isPlaying && playheadRef.current >= totalDuration - 0.05) {
                    jumpPlayheadTo(0);
                  }
                  setIsPlaying((p) => !p);
                }}
                title="Play / Pause (Space)"
                className="w-10 h-10 rounded-xl neon-gradient-btn text-white flex items-center justify-center shadow-neon"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button
                onClick={handleStopPlayback}
                title="Stop & Reset to Start"
                className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
              <button
                onClick={() => handleStepFrames(-1)}
                title="Previous Frame (Left Arrow)"
                className="px-2 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-[11px] font-mono flex items-center"
              >
                <ChevronLeft className="w-3.5 h-3.5" />1f
              </button>
              <button
                onClick={() => handleStepFrames(1)}
                title="Next Frame (Right Arrow)"
                className="px-2 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-[11px] font-mono flex items-center"
              >
                1f<ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="font-mono text-[11px] sm:text-xs text-cyan-300 shrink-0">
              {formatTimecode(playhead)} / {formatTimecode(totalDuration)}
            </span>

            <input
              type="range"
              min={0}
              max={totalDuration}
              step={0.03}
              value={playhead}
              onChange={(e) => {
                setIsPlaying(false);
                jumpPlayheadTo(parseFloat(e.target.value));
              }}
              className="flex-1 min-w-[120px] h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />

            <button
              onClick={() => setExportModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl neon-gradient-btn text-xs font-bold text-white shrink-0 shadow-neon"
            >
              <Download className="w-4 h-4" />
              Download Video
            </button>
          </div>
        </div>

        {/* Right Inspector Panel (Clip, AI Cutout, Filters, Frames, Text/FX, Trans) */}
        <div className="lg:col-span-5 xl:col-span-4 glass-panel rounded-2xl p-4 flex flex-col max-h-[580px]">
          <div className="grid grid-cols-6 gap-1 bg-white/5 p-1 rounded-xl border border-white/10 mb-3 shrink-0">
            {(
              [
                ['clips', 'Clip', Sliders],
                ['cutout', 'Cutout', Scissors],
                ['filters', 'Filters', Palette],
                ['frames', 'Frames', Frame],
                ['text', 'Text/FX', Type],
                ['fx', 'Trans', Wand2],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                data-testid={`inspector-tab-${id}`}
                onClick={() => setTab(id)}
                className={`py-1.5 px-1 rounded-lg text-[10px] sm:text-[11px] font-semibold flex flex-col items-center gap-0.5 transition ${
                  tab === id ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto pr-1 space-y-4 text-xs">
            {/* AI CUTOUT TAB */}
            {tab === 'cutout' && (
              <AiCutoutPanel
                value={project.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG}
                hasClip={Boolean(selectedClip)}
                processingState={cutoutProcessing}
                onChange={updateAiCutout}
                onRecalculateMask={() => {
                  aiCutoutEngine.clearCache();
                  lastCutoutMaskRef.current = null;
                  renderPreviewRef.current();
                  showToast('Cutout segmentation mask recalculated');
                }}
                onAnalyzeFullVideo={() => void handleAnalyzeFullVideoCutout()}
                onCancelAnalyze={() => cutoutAnalyzeAbortRef.current?.abort()}
                onOpenExport={() => setExportModalOpen(true)}
                onUndo={undo}
                onRedo={redo}
                canUndo={canUndo}
                canRedo={canRedo}
              />
            )}

            {/* CLIP PROPERTIES TAB */}
            {tab === 'clips' && (
              <>
                {!selectedClip ? (
                  <p className="text-zinc-400 p-4 text-center">Select or upload a clip to adjust trim, speed, crop, and mask.</p>
                ) : (
                  <div className="space-y-4">
                    <div className="font-semibold text-sm text-white truncate">{selectedClip.name}</div>

                    <div className="space-y-2.5 p-3 rounded-xl bg-white/5 border border-white/10">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-zinc-200">Basic Trim (Keep Selected Range)</span>
                        <span className="text-[11px] font-mono text-cyan-300">
                          {Math.max(0.2, selectedClip.trimEnd - selectedClip.trimStart).toFixed(1)}s / {selectedClip.sourceDuration.toFixed(1)}s
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-zinc-400">
                          <span>Start</span>
                          <input
                            type="text"
                            aria-label="Trim Start Timestamp"
                            value={trimStartInput}
                            onChange={(e) => setTrimStartInput(e.target.value)}
                            onBlur={() => {
                              const parsed = parseTimecode(trimStartInput);
                              if (parsed !== null) {
                                const clamped = Math.max(0, Math.min(parsed, selectedClip.trimEnd - 0.2));
                                updateSelectedClip({ trimStart: Number(clamped.toFixed(2)) });
                              } else {
                                setTrimStartInput(formatTimecode(selectedClip.trimStart));
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                            }}
                            className="w-28 px-2 py-0.5 rounded bg-black/40 border border-white/15 font-mono text-[11px] text-violet-300 text-right outline-none focus:border-violet-400"
                          />
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.2, selectedClip.sourceDuration)}
                          step={0.1}
                          value={selectedClip.trimStart}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            const clamped = Math.max(0, Math.min(val, selectedClip.trimEnd - 0.2));
                            updateSelectedClip({ trimStart: Number(clamped.toFixed(1)) });
                          }}
                          className="w-full"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-zinc-400">
                          <span>End</span>
                          <input
                            type="text"
                            aria-label="Trim End Timestamp"
                            value={trimEndInput}
                            onChange={(e) => setTrimEndInput(e.target.value)}
                            onBlur={() => {
                              const parsed = parseTimecode(trimEndInput);
                              if (parsed !== null) {
                                const clamped = Math.min(
                                  selectedClip.sourceDuration,
                                  Math.max(parsed, selectedClip.trimStart + 0.2)
                                );
                                updateSelectedClip({ trimEnd: Number(clamped.toFixed(2)) });
                              } else {
                                setTrimEndInput(formatTimecode(selectedClip.trimEnd));
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                            }}
                            className="w-28 px-2 py-0.5 rounded bg-black/40 border border-white/15 font-mono text-[11px] text-violet-300 text-right outline-none focus:border-violet-400"
                          />
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.2, selectedClip.sourceDuration)}
                          step={0.1}
                          value={selectedClip.trimEnd}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            const clamped = Math.min(
                              selectedClip.sourceDuration,
                              Math.max(val, selectedClip.trimStart + 0.2)
                            );
                            updateSelectedClip({ trimEnd: Number(clamped.toFixed(1)) });
                          }}
                          className="w-full"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-1 text-[11px]">
                        <button
                          onClick={handleSetTrimStartToPlayhead}
                          title="Set Trim Start to current playhead (Shortcut: I)"
                          className="py-1.5 px-2 rounded-lg bg-violet-600/20 hover:bg-violet-600/35 border border-violet-400/35 text-violet-100 font-medium"
                        >
                          Set Start
                        </button>
                        <button
                          onClick={handleSetTrimEndToPlayhead}
                          title="Set Trim End to current playhead (Shortcut: O)"
                          className="py-1.5 px-2 rounded-lg bg-violet-600/20 hover:bg-violet-600/35 border border-violet-400/35 text-violet-100 font-medium"
                        >
                          Set End
                        </button>
                        <button
                          onClick={() =>
                            updateSelectedClip({ trimStart: 0, trimEnd: selectedClip.sourceDuration })
                          }
                          title="Restore full untrimmed clip"
                          className="py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 font-medium"
                        >
                          Reset Trim
                        </button>
                      </div>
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

                    {/* Attach Full 3D Character Head onto uploaded/edited clip */}
                    <div className="space-y-2 p-3 rounded-xl bg-white/5 border border-white/10">
                      <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-violet-400" /> Full 3D Character Head on Clip
                      </div>
                      <select
                        value={selectedClip.appliedCharacterId || ''}
                        onChange={(e) => {
                          const charId = e.target.value || null;
                          updateSelectedClip({ appliedCharacterId: charId });
                          if (charId) updateProject((p) => ({ ...p, activeCharacterId: charId }));
                        }}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-2 text-zinc-200"
                      >
                        <option value="">None (Use Clip As-Is)</option>
                        {CHARACTER_CATALOG.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.category})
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

            {/* TEXT & STICKERS TAB */}
            {tab === 'text' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleAddOverlay('text', 'FaceFX Studio')}
                    className="col-span-2 p-2.5 rounded-xl bg-violet-500/20 border border-violet-400/30 text-white font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Text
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
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Reset All Edits */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl max-w-md w-full p-5 border border-white/15 space-y-4">
            <div className="flex items-center gap-2.5 text-amber-300 font-display font-bold text-base">
              <AlertTriangle className="w-5 h-5" />
              Reset All Trim &amp; Split Edits?
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              This restores original full clip bounds and merges split segments back to original. You can still Undo afterwards.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-200"
              >
                Cancel
              </button>
              <button
                onClick={handleResetAllEdits}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

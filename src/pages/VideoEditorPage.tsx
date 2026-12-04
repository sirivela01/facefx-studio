import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  Eye,
  Film,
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
  AspectRatio,
  ColorAdjustments,
  CutRange,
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
  applyCutRangesToClips,
  findClipAtTimelineTime,
  formatTimecode,
  getActiveMainClipAtTime,
  getCanvasDimensionsForAspect,
  getClipEffectiveDuration,
  getCutRemovedDuration,
  getMainTrackClips,
  getTotalTimelineDuration,
  mergeWithNextClip,
  normalizeCutRanges,
  parseTimecode,
  readVideoMetadata,
  reorderClipSegment,
  resetClipsToOriginal,
  splitClipAtTimelineTime,
  validateCutRange,
} from '@/video-editor/timelineUtils';
import { MASK_CATALOG, getMaskById } from '@/masks/maskCatalog';
import { ThreeMaskStage } from '@/rendering/threeMaskStage';
import { faceLandmarkerService } from '@/face-tracking/faceLandmarkerService';
import { ExpressionSmoother, SmoothedExpressionState } from '@/animations/expressionSmoother';
import { CanvasFrameStabilizer } from '@/camera/frameBuffer';
import { ProVideoTimeline } from '@/components/ProVideoTimeline';

type InspectorTab = 'clips' | 'filters' | 'frames' | 'text' | 'fx';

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
  const threeStageRef = useRef<ThreeMaskStage | null>(null);
  const smootherRef = useRef<ExpressionSmoother>(new ExpressionSmoother());
  const clipStabilizersRef = useRef<Map<string, CanvasFrameStabilizer>>(new Map());
  const compositeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderPreviewRef = useRef<(overrideTime?: number) => void>(() => {});
  const isPlayingRef = useRef(false);
  const segmentStopAtRef = useRef<number | null>(null);
  const playheadRef = useRef(0);
  const activeSegKeyRef = useRef<string | null>(null);
  const seekPendingSegRef = useRef<string | null>(null);
  const lastFaceDetectAtRef = useRef(0);
  const lastDetectedFacesRef = useRef<SmoothedExpressionState[]>([]);

  const [tab, setTab] = useState<InspectorTab>('clips');
  const [filterCat, setFilterCat] = useState<FilterCategory | 'all'>('all');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id ?? null
  );
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  isPlayingRef.current = isPlaying;
  const [playhead, setPlayhead] = useState(0);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [pendingCutStart, setPendingCutStart] = useState<number | null>(null);
  const [pendingCutEnd, setPendingCutEnd] = useState<number | null>(null);
  const [trimStartInput, setTrimStartInput] = useState('00:00:00.00');
  const [trimEndInput, setTrimEndInput] = useState('00:00:00.00');
  const [cutStartInput, setCutStartInput] = useState('');
  const [cutEndInput, setCutEndInput] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const totalDuration = Math.max(0.1, getTotalTimelineDuration(project.clips));
  const cutRanges = project.cutRanges ?? [];
  const normalizedCuts = normalizeCutRanges(cutRanges, totalDuration);
  const removedDuration = getCutRemovedDuration(normalizedCuts, totalDuration);
  const finalEditedDuration = Math.max(0, totalDuration - removedDuration);
  const selectedClip =
    project.clips.find((c) => c.id === selectedClipId) ?? project.clips[0] ?? null;

  const projectRef = useRef(project);
  projectRef.current = project;
  const compareOriginalRef = useRef(compareOriginal);
  compareOriginalRef.current = compareOriginal;
  const totalDurationRef = useRef(totalDuration);
  totalDurationRef.current = totalDuration;
  const normalizedCutsRef = useRef(normalizedCuts);
  normalizedCutsRef.current = normalizedCuts;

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
    setCutStartInput(pendingCutStart !== null ? formatTimecode(pendingCutStart) : '');
  }, [pendingCutStart]);

  useEffect(() => {
    setCutEndInput(pendingCutEnd !== null ? formatTimecode(pendingCutEnd) : '');
  }, [pendingCutEnd]);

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

    const skipCuts = (t: number, cuts: CutRange[]): { time: number; jumped: boolean } => {
      let next = t;
      let jumped = false;
      for (const cut of cuts) {
        if (next >= cut.start && next < cut.end) {
          next = cut.end;
          jumped = true;
        }
      }
      return { time: next, jumped };
    };

    const step = (now: number) => {
      if (!isPlayingRef.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      const curProj = projectRef.current;
      const curDur = totalDurationRef.current;
      const cuts = normalizedCutsRef.current;

      const initialSkip = skipCuts(playheadRef.current, cuts);
      let nextT = initialSkip.time;
      if (initialSkip.jumped) {
        activeSegKeyRef.current = null;
        seekPendingSegRef.current = null;
      }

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
            const afterCut = skipCuts(masterTime, cuts);
            if (afterCut.jumped) {
              activeSegKeyRef.current = null;
            }
            nextT = afterCut.time;
          }
        }
      } else {
        nextT = skipCuts(nextT + dt, cuts).time;
      }

      if (segmentStopAtRef.current !== null && nextT >= segmentStopAtRef.current) {
        const finalT = Math.min(curDur, nextT);
        segmentStopAtRef.current = null;
        playheadRef.current = finalT;
        setPlayhead(finalT);
        setIsPlaying(false);
        return;
      }

      if (nextT >= curDur - 0.008 && curDur > 0.05) {
        segmentStopAtRef.current = null;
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

    // Apply 3D Mask preview on video with adaptive detection stride during playback
    const mask = getMaskById(curProj.activeMaskId);
    if (!curCompare && mask && active.clip.appliedMaskId === mask.id && threeStageRef.current) {
      const nowMs = performance.now();
      const shouldDetect =
        !playing ||
        nowMs - lastFaceDetectAtRef.current >= 65 ||
        lastDetectedFacesRef.current.length === 0;
      if (shouldDetect) {
        lastFaceDetectAtRef.current = nowMs;
        const detected = faceLandmarkerService.detectVideoFrame(frameSource, curTime * 1000);
        if (detected.length > 0) {
          lastDetectedFacesRef.current = detected.map((f) => smootherRef.current.update(f, curTime * 1000));
        } else if (!playing) {
          lastDetectedFacesRef.current = [];
        }
      }
      if (lastDetectedFacesRef.current.length > 0) {
        const mc = threeStageRef.current.renderMasks(
          mask,
          lastDetectedFacesRef.current,
          curProj.maskCustomization,
          width,
          height,
          false,
          curTime
        );
        if (mc) ctx.drawImage(mc, 0, 0, width, height);
      }
    }

    if (!curCompare) {
      renderFilterOverlays(ctx, width, height, effAdj, preset?.specialEffect, curTime);
      renderVisualEffectsOnCanvas(ctx, width, height, curProj.visualEffects, curTime);
      renderFrameOnCanvas(ctx, width, height, curProj.frameConfig, curTime);
      renderOverlaysOnCanvas(ctx, width, height, curProj.overlays, curTime);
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
    segmentStopAtRef.current = null;
    setIsPlaying(false);
    jumpPlayheadTo(0);
  }, [jumpPlayheadTo]);

  const handleStepFrames = useCallback(
    (frames: number) => {
      segmentStopAtRef.current = null;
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

  const handleSetCutStart = useCallback(() => {
    const t = Number(playhead.toFixed(2));
    setPendingCutStart(t);
    if (pendingCutEnd !== null && pendingCutEnd <= t + 0.1) {
      setPendingCutEnd(null);
    }
    showToast(`Point A (Cut Start) set at ${formatTimecode(t)}`);
  }, [pendingCutEnd, playhead, showToast]);

  const handleSetCutEnd = useCallback(() => {
    const t = Number(playhead.toFixed(2));
    if (pendingCutStart !== null && t <= pendingCutStart + 0.1) {
      showToast('Point B (Cut End) must be after Point A.');
      return;
    }
    if (pendingCutStart === null) {
      setPendingCutStart(0);
    }
    setPendingCutEnd(t);
    showToast(`Point B (Cut End) set at ${formatTimecode(t)}`);
  }, [pendingCutStart, playhead, showToast]);

  const handleAddCutRange = useCallback(() => {
    if (pendingCutStart === null || pendingCutEnd === null) {
      showToast('Set both Cut Start (Point A) and Cut End (Point B) first.');
      return;
    }
    const check = validateCutRange(pendingCutStart, pendingCutEnd, totalDuration, cutRanges);
    if (!check.valid) {
      showToast(check.reason || 'Invalid cut range.');
      return;
    }
    const nextCut: CutRange = {
      id: `cut_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      start: check.start,
      end: check.end,
    };
    updateProject((p) => ({ ...p, cutRanges: [...(p.cutRanges ?? []), nextCut] }), true);
    setPendingCutStart(null);
    setPendingCutEnd(null);
    showToast(`Added Cut Range (${formatTimecode(check.start)} → ${formatTimecode(check.end)})`);
  }, [cutRanges, pendingCutEnd, pendingCutStart, showToast, totalDuration, updateProject]);

  const handleRemoveSelectedSection = useCallback(() => {
    let cutsToApply = [...cutRanges];
    if (pendingCutStart !== null && pendingCutEnd !== null) {
      const check = validateCutRange(pendingCutStart, pendingCutEnd, totalDuration, cutsToApply);
      if (!check.valid) {
        showToast(check.reason || 'Invalid cut selection.');
        return;
      }
      cutsToApply.push({
        id: `cut_${Date.now()}`,
        start: check.start,
        end: check.end,
      });
    }
    if (cutsToApply.length === 0) {
      showToast('Mark Point A (Set Cut Start) and Point B (Set Cut End) first.');
      return;
    }

    setIsPlaying(false);
    const joined = applyCutRangesToClips(project.clips, cutsToApply);
    const nextMain = getMainTrackClips(joined);
    if (nextMain.length === 0) {
      showToast('Cannot remove the entire video.');
      return;
    }
    const newTotal = getTotalTimelineDuration(joined);
    updateProject((p) => ({ ...p, clips: joined, cutRanges: [] }), true);
    setPendingCutStart(null);
    setPendingCutEnd(null);
    setSelectedClipId(nextMain[0]?.id ?? null);
    setPlayhead((cur) => {
      const next = Math.min(cur, Math.max(0, newTotal - 0.05));
      playheadRef.current = next;
      return next;
    });
    activeSegKeyRef.current = null;
    showToast(`Removed unwanted section & joined ${nextMain.length} segment(s)! Final: ${formatTimecode(newTotal)}`);
  }, [cutRanges, pendingCutEnd, pendingCutStart, project.clips, showToast, totalDuration, updateProject]);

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
    segmentStopAtRef.current = null;
    updateProject(
      (p) => ({
        ...p,
        clips: resetClipsToOriginal(p.clips),
        cutRanges: [],
      }),
      true
    );
    setPendingCutStart(null);
    setPendingCutEnd(null);
    jumpPlayheadTo(0);
    setConfirmResetOpen(false);
    showToast('All trim & cut edits reset to original clip(s)');
  }, [jumpPlayheadTo, showToast, updateProject]);

  // Keyboard shortcuts for precision frame navigation & cutting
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
        case 'a':
        case 'A':
          handleSetCutStart();
          break;
        case 'b':
        case 'B':
          handleSetCutEnd();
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
    handleSetCutEnd,
    handleSetCutStart,
    handleSetTrimEndToPlayhead,
    handleSetTrimStartToPlayhead,
    handleSplitAtPlayhead,
    handleStepFrames,
    redo,
    undo,
  ]);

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

          {/* Playback & Precision Frame Controls */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  segmentStopAtRef.current = null;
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
                segmentStopAtRef.current = null;
                setIsPlaying(false);
                jumpPlayheadTo(parseFloat(e.target.value));
              }}
              className="flex-1 min-w-[120px] h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />

            <button
              onClick={() => {
                segmentStopAtRef.current = null;
                jumpPlayheadTo(0);
                setIsPlaying(true);
              }}
              disabled={project.clips.length === 0}
              title="Preview complete edited video skipping all cut sections"
              className="px-3 py-2 rounded-xl bg-violet-600/25 hover:bg-violet-600/35 border border-violet-400/40 disabled:opacity-40 text-xs font-semibold text-violet-100 shrink-0"
            >
              Preview Edited
            </button>

            <button
              onClick={() => setExportModalOpen(true)}
              className="px-4 py-2 rounded-xl neon-gradient-btn text-xs font-bold text-white shrink-0 shadow-neon"
            >
              Export Video
            </button>
          </div>
        </div>

        {/* Right Inspector Panel (Filters, Frames, Text/Stickers, Transitions/FX, Clip Props) */}
        <div className="lg:col-span-5 xl:col-span-4 glass-panel rounded-2xl p-4 flex flex-col max-h-[580px]">
          <div className="grid grid-cols-5 gap-1 bg-white/5 p-1 rounded-xl border border-white/10 mb-3 shrink-0">
            {(
              [
                ['clips', 'Clip', Sliders],
                ['filters', 'Filters', Palette],
                ['frames', 'Frames', Frame],
                ['text', 'Text/FX', Type],
                ['fx', 'Trans', Wand2],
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
          </div>
        </div>
      </div>

      {/* Professional Timeline (Thumbnails, Zoom, Snap, Purple Trim Handles, Red Cut Overlays) */}
      <ProVideoTimeline
        clips={project.clips}
        cutRanges={normalizedCuts}
        pendingCutStart={pendingCutStart}
        pendingCutEnd={pendingCutEnd}
        overlays={project.overlays}
        audioTracks={project.audioTracks}
        noiseRemovalEnabled={project.noiseRemoval.enabled}
        noiseStrength={project.noiseRemoval.strength}
        selectedClipId={selectedClip?.id ?? null}
        selectedOverlayId={selectedOverlayId}
        playhead={playhead}
        onSeek={(t) => {
          segmentStopAtRef.current = null;
          setIsPlaying(false);
          jumpPlayheadTo(t);
        }}
        onSelectClip={(id) => {
          setSelectedClipId(id);
          setTab('clips');
        }}
        onPreviewSegment={(clip, startTimeline, endTimeline) => {
          setSelectedClipId(clip.id);
          segmentStopAtRef.current = endTimeline;
          jumpPlayheadTo(startTimeline);
          setIsPlaying(true);
        }}
        onTrimClipByHandles={(clipId, trimStart, trimEnd) => {
          updateProject((p) => ({
            ...p,
            clips: p.clips.map((c) => (c.id === clipId ? { ...c, trimStart, trimEnd } : c)),
          }));
        }}
        onReorderClip={(clipId, dir) => {
          updateProject((p) => ({ ...p, clips: reorderClipSegment(p.clips, clipId, dir) }), true);
          showToast('Segment order updated');
        }}
        onDeleteClip={(clipId) => {
          updateProject((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== clipId) }), true);
          if (selectedClipId === clipId) setSelectedClipId(null);
          showToast('Segment removed');
        }}
        onSelectOverlay={(ovId) => {
          setSelectedOverlayId(ovId);
          setTab('text');
        }}
        onOpenAudioStudio={() => setNav('audio')}
        onDeleteCutRange={(cutId) => {
          updateProject(
            (p) => ({ ...p, cutRanges: (p.cutRanges ?? []).filter((c) => c.id !== cutId) }),
            true
          );
          showToast('Cut marker removed');
        }}
        onJumpToCut={(t) => {
          setIsPlaying(false);
          jumpPlayheadTo(t);
        }}
      />

      {/* Dedicated Cut Middle / Multiple Cuts / Trim / Split / Undo / Export Control Deck */}
      <div className="glass-panel rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
              <Scissors className="w-4 h-4 text-rose-400" />
              Cut Middle / Remove Selected Section &amp; Multi-Cut Studio
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Move playhead to Point A → <strong>Set Cut Start</strong>, move to Point B → <strong>Set Cut End</strong>, then click <strong>Remove Selected Section</strong> (or <strong>Add Cut Range</strong> to queue multiple cuts).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300">
              Original: {formatTimecode(totalDuration)}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-semibold">
              Final: {formatTimecode(finalEditedDuration)}
            </span>
          </div>
        </div>

        {/* Point A / Point B Inputs & Action Buttons */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-center text-xs">
          <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-400/30 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-rose-200 font-semibold text-[11px]">Point A (Cut Start)</span>
                <button
                  onClick={handleSetCutStart}
                  title="Set Point A at Playhead (Shortcut: A)"
                  className="px-2 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-[11px] font-semibold"
                >
                  Set Cut Start
                </button>
              </div>
              <input
                type="text"
                placeholder="00:00:00.00"
                aria-label="Cut Start Timestamp"
                value={cutStartInput}
                onChange={(e) => setCutStartInput(e.target.value)}
                onBlur={() => {
                  const parsed = parseTimecode(cutStartInput);
                  if (parsed !== null) {
                    setPendingCutStart(Math.max(0, Math.min(totalDuration, Number(parsed.toFixed(2)))));
                  } else if (pendingCutStart !== null) {
                    setCutStartInput(formatTimecode(pendingCutStart));
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                }}
                className="w-full px-2.5 py-1 rounded-lg bg-black/40 border border-white/15 font-mono text-rose-200 outline-none focus:border-rose-400"
              />
            </div>

            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-400/30 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-rose-200 font-semibold text-[11px]">Point B (Cut End)</span>
                <button
                  onClick={handleSetCutEnd}
                  title="Set Point B at Playhead (Shortcut: B)"
                  className="px-2 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-[11px] font-semibold"
                >
                  Set Cut End
                </button>
              </div>
              <input
                type="text"
                placeholder="00:00:00.00"
                aria-label="Cut End Timestamp"
                value={cutEndInput}
                onChange={(e) => setCutEndInput(e.target.value)}
                onBlur={() => {
                  const parsed = parseTimecode(cutEndInput);
                  if (parsed !== null) {
                    setPendingCutEnd(Math.max(0, Math.min(totalDuration, Number(parsed.toFixed(2)))));
                  } else if (pendingCutEnd !== null) {
                    setCutEndInput(formatTimecode(pendingCutEnd));
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                }}
                className="w-full px-2.5 py-1 rounded-lg bg-black/40 border border-white/15 font-mono text-rose-200 outline-none focus:border-rose-400"
              />
            </div>
          </div>

          <div className="xl:col-span-7 flex flex-wrap items-center gap-2">
            <button
              onClick={handleSetTrimStartToPlayhead}
              disabled={!selectedClip}
              className="px-3 py-2 rounded-xl bg-violet-600/25 hover:bg-violet-600/35 border border-violet-400/40 disabled:opacity-40 text-violet-100 font-semibold"
            >
              Trim Start
            </button>
            <button
              onClick={handleSetTrimEndToPlayhead}
              disabled={!selectedClip}
              className="px-3 py-2 rounded-xl bg-violet-600/25 hover:bg-violet-600/35 border border-violet-400/40 disabled:opacity-40 text-violet-100 font-semibold"
            >
              Trim End
            </button>
            <button
              onClick={handleSplitAtPlayhead}
              disabled={!selectedClip}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 disabled:opacity-40 text-white font-semibold flex items-center gap-1.5"
            >
              <Scissors className="w-3.5 h-3.5 text-violet-300" /> Split at Playhead
            </button>
            <button
              onClick={handleAddCutRange}
              disabled={pendingCutStart === null || pendingCutEnd === null}
              className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 disabled:opacity-40 text-rose-200 font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Cut Range
            </button>
            <button
              onClick={handleRemoveSelectedSection}
              disabled={(pendingCutStart === null || pendingCutEnd === null) && normalizedCuts.length === 0}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 disabled:opacity-40 text-white font-bold flex items-center gap-1.5 shadow-lg"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove Selected Section
            </button>
            <button
              onClick={undo}
              disabled={!canUndo}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-zinc-200 font-medium flex items-center gap-1"
            >
              <Undo2 className="w-3.5 h-3.5" /> Undo
            </button>
            <button
              onClick={redo}
              disabled={!canRedo}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-zinc-200 font-medium flex items-center gap-1"
            >
              <Redo2 className="w-3.5 h-3.5" /> Redo
            </button>
            <button
              onClick={() => setExportModalOpen(true)}
              disabled={project.clips.length === 0}
              className="px-4 py-2 rounded-xl neon-gradient-btn disabled:opacity-40 text-white font-bold shadow-neon ml-auto"
            >
              Export Edited Video
            </button>
          </div>
        </div>

        {/* Staged Multiple Cut Ranges List */}
        {normalizedCuts.length > 0 && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-400/30 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-red-200">
                Queued Cut Ranges ({normalizedCuts.length}) — Marked Red on Timeline
              </span>
              <button
                onClick={handleRemoveSelectedSection}
                className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold"
              >
                Apply All Cuts &amp; Join Video
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {normalizedCuts.map((cut, idx) => (
                <div
                  key={cut.id}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-black/40 border border-red-400/35"
                >
                  <span className="text-red-300 font-bold">Cut #{idx + 1}</span>
                  <input
                    type="text"
                    defaultValue={formatTimecode(cut.start)}
                    onBlur={(e) => {
                      const p = parseTimecode(e.target.value);
                      if (p === null) return;
                      const chk = validateCutRange(p, cut.end, totalDuration, normalizedCuts, cut.id);
                      if (!chk.valid) {
                        showToast(chk.reason || 'Invalid cut range');
                        e.target.value = formatTimecode(cut.start);
                        return;
                      }
                      updateProject(
                        (pr) => ({
                          ...pr,
                          cutRanges: (pr.cutRanges ?? []).map((c) =>
                            c.id === cut.id ? { ...c, start: chk.start } : c
                          ),
                        }),
                        true
                      );
                    }}
                    className="w-24 px-1.5 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-white"
                  />
                  <span className="text-zinc-500">→</span>
                  <input
                    type="text"
                    defaultValue={formatTimecode(cut.end)}
                    onBlur={(e) => {
                      const p = parseTimecode(e.target.value);
                      if (p === null) return;
                      const chk = validateCutRange(cut.start, p, totalDuration, normalizedCuts, cut.id);
                      if (!chk.valid) {
                        showToast(chk.reason || 'Invalid cut range');
                        e.target.value = formatTimecode(cut.end);
                        return;
                      }
                      updateProject(
                        (pr) => ({
                          ...pr,
                          cutRanges: (pr.cutRanges ?? []).map((c) =>
                            c.id === cut.id ? { ...c, end: chk.end } : c
                          ),
                        }),
                        true
                      );
                    }}
                    className="w-24 px-1.5 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-white"
                  />
                  <span className="font-mono text-[10px] text-rose-300">
                    (-{(cut.end - cut.start).toFixed(1)}s)
                  </span>
                  <button
                    onClick={() => {
                      setIsPlaying(false);
                      jumpPlayheadTo(cut.start);
                    }}
                    className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] text-cyan-200"
                  >
                    Jump
                  </button>
                  <button
                    onClick={() =>
                      updateProject(
                        (pr) => ({
                          ...pr,
                          cutRanges: (pr.cutRanges ?? []).filter((c) => c.id !== cut.id),
                        }),
                        true
                      )
                    }
                    title="Delete cut range"
                    className="text-red-300 hover:text-white"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="text-[11px] text-zinc-500 flex flex-wrap gap-x-4 gap-y-1">
          <span>Shortcuts: <kbd className="px-1 py-0.5 rounded bg-white/10 text-zinc-300">Space</kbd> Play/Pause</span>
          <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-zinc-300">← / →</kbd> Frame Step</span>
          <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-zinc-300">I / O</kbd> Trim Start/End</span>
          <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-zinc-300">A / B</kbd> Cut Start/End</span>
          <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-zinc-300">S</kbd> Split</span>
          <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-zinc-300">Ctrl+Z / Ctrl+Y</kbd> Undo/Redo</span>
        </div>
      </div>

      {/* Confirmation Modal for Reset All Edits */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl max-w-md w-full p-5 border border-white/15 space-y-4">
            <div className="flex items-center gap-2.5 text-amber-300 font-display font-bold text-base">
              <AlertTriangle className="w-5 h-5" />
              Reset All Trim &amp; Cut Edits?
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              This restores original full clip bounds, merges split segments back to original, and clears all staged cut ranges. You can still Undo afterwards.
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

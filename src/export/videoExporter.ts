import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import {
  AiCutoutConfig,
  AspectRatio,
  AudioTrack,
  CameraEnhanceConfig,
  ColorAdjustments,
  CoverDesignConfig,
  DEFAULT_COLOR_ADJUSTMENTS,
  EditorOverlay,
  ExportSettings,
  FrameConfig,
  MaskCustomization,
  MicrophoneConfig,
  NoiseRemovalConfig,
  SubtitleConfig,
  SubtitleCue,
  VideoClip,
  VirtualBackgroundConfig,
  VisualEffectsState,
} from '@/types/studio';
import {
  buildFilterCssString,
  getFilterPresetById,
  mergeAdjustments,
  renderFilterOverlays,
} from '@/filters/filterPresets';
import { renderFrameOnCanvas } from '@/frames/frameRenderer';
import { renderOverlaysOnCanvas } from '@/stickers/overlayRenderer';
import { renderSubtitlesOnCanvas } from '@/subtitles/subtitleRenderer';
import { loadCoverImageAsync, renderCoverDesignToCanvas } from '@/cover/coverRenderer';
import { computeTransitionTransform, renderVisualEffectsOnCanvas } from '@/rendering/effectsRenderer';
import {
  getActiveMainClipAtTime,
  getCanvasDimensionsForAspect,
  getTotalTimelineDuration,
  getClipEffectiveDuration,
  getMainTrackClips,
} from '@/video-editor/timelineUtils';
import { getBestSupportedRecorderMimeType } from '@/recording/videoRecorder';
import { getMaskById } from '@/masks/maskCatalog';
import { ThreeMaskStage } from '@/rendering/threeMaskStage';
import { faceLandmarkerService } from '@/face-tracking/faceLandmarkerService';
import { ExpressionSmoother, SmoothedExpressionState } from '@/animations/expressionSmoother';
import { CameraQualityEnhancer } from '@/camera/cameraQualityEnhancer';
import { VirtualBackgroundCompositor } from '@/backgrounds/backgroundCompositor';
import { selfieSegmentationService, SegmentationMaskFrame } from '@/backgrounds/selfieSegmentationService';
import { drawMicrophoneOnCanvas } from '@/microphone/microphoneRenderer';
import { AiCutoutEngine, CutoutMaskResult, preloadCutoutBgImage } from '@/cutout/aiCutoutEngine';

export interface ExportJobInput {
  settings: ExportSettings;
  aspectRatio: AspectRatio;
  customWidth?: number;
  customHeight?: number;
  clips: VideoClip[];
  audioTracks: AudioTrack[];
  activeMaskId: string | null;
  maskCustomization: MaskCustomization;
  cameraEnhance?: CameraEnhanceConfig;
  backgroundConfig?: VirtualBackgroundConfig;
  aiCutout?: AiCutoutConfig;
  microphoneConfig?: MicrophoneConfig;
  mirrored?: boolean;
  zoom?: number;
  highPrecisionMaskTracking?: boolean;
  activeFilterId: string | null;
  colorAdjustments: ColorAdjustments;
  frameConfig: FrameConfig;
  visualEffects: VisualEffectsState;
  overlays: EditorOverlay[];
  subtitles?: SubtitleConfig;
  subtitleCues?: SubtitleCue[];
  coverDesign?: CoverDesignConfig;
  noiseRemoval: NoiseRemovalConfig;
  cleanedAudioUrl: string | null;
  muteOriginalVideoAudio: boolean;
  onProgress: (percent: number, stage: string) => void;
  abortSignal: AbortSignal;
}

interface ExportPipelineExtras {
  enhancer: CameraQualityEnhancer | null;
  bgCompositor: VirtualBackgroundCompositor | null;
  useSegmentation: boolean;
  lastSegMask: SegmentationMaskFrame | null;
  cutoutEngine: AiCutoutEngine | null;
  lastCutoutMask: CutoutMaskResult | null;
  cutoutBgVideo: HTMLVideoElement | null;
}

export interface ExportJobResult {
  blob: Blob;
  objectUrl: string;
  mimeType: string;
  actualFormat: 'mp4' | 'webm';
  width: number;
  height: number;
  durationSec: number;
  exportElapsedSec?: number;
  note?: string;
}

const QUALITY_BITRATE: Record<ExportSettings['quality'], number> = {
  low: 2_500_000,
  medium: 6_000_000,
  high: 10_000_000,
  ultra: 18_000_000,
};

let cachedFfmpegInstance: unknown | null = null;

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - timeSec) < 0.015 && video.readyState >= 2 && !video.seeking) {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', finish);
      video.removeEventListener('canplay', finish);
      resolve();
    };
    video.addEventListener('seeked', finish);
    video.addEventListener('canplay', finish);
    video.currentTime = Math.max(0, timeSec);
    setTimeout(finish, 400);
  });
}

/**
 * Stream-driven continuous clip capture for WebCodecs export:
 * Plays each forward clip continuously ONCE from trimStart to trimEnd using
 * requestVideoFrameCallback (no mid-clip seeks, no play/pause stalls, O(N) decode).
 */
async function exportForwardClipContinuous(
  video: HTMLVideoElement,
  clip: VideoClip,
  clipStartTimeline: number,
  clipEndTimeline: number,
  startFrameIdx: number,
  endFrameIdx: number,
  fps: number,
  totalDuration: number,
  playbackLeadRate: number,
  offCtx: CanvasRenderingContext2D,
  offscreen: HTMLCanvasElement,
  width: number,
  height: number,
  input: ExportJobInput,
  videoMap: Map<string, HTMLVideoElement>,
  clipFrameCache: Map<string, HTMLCanvasElement>,
  preset: ReturnType<typeof getFilterPresetById>,
  effectiveAdj: ColorAdjustments,
  cssFilter: string,
  activeMask: ReturnType<typeof getMaskById>,
  maskStage: ThreeMaskStage | null,
  smoother: ExpressionSmoother | null,
  lastSmoothedFaces: SmoothedExpressionState[],
  videoEncoder: VideoEncoder,
  getEncoderError: () => Error | null,
  abortSignal: AbortSignal,
  onProgress: (percent: number, stage: string) => void,
  introDur = 0,
  extras?: ExportPipelineExtras
): Promise<SmoothedExpressionState[]> {
  const frameDurationUs = Math.round(1_000_000 / fps);
  const clipDur = Math.max(0.1, clipEndTimeline - clipStartTimeline);
  let nextFrameIdx = startFrameIdx;
  let smoothedFaces = lastSmoothedFaces;
  let emptyFaceStreak = 0;

  // 1. Seek once to trimStart if needed
  await seekVideo(video, clip.trimStart);
  video.playbackRate = Math.max(1, Math.min(3.5, playbackLeadRate * clip.speed));

  const encodeCurrentComposite = (frameIdx: number) => {
    const vFrame = new VideoFrame(offscreen, {
      timestamp: frameIdx * frameDurationUs,
      duration: frameDurationUs,
    });
    videoEncoder.encode(vFrame, { keyFrame: frameIdx % (fps * 2) === 0 });
    vFrame.close();
  };

  const renderForTime = (timelineSec: number, frameIdx: number) => {
    const active = {
      clip,
      localTime: Math.min(
        clip.trimEnd,
        clip.trimStart + Math.max(0, timelineSec - clipStartTimeline) * clip.speed
      ),
      clipElapsed: Math.max(0, timelineSec - clipStartTimeline),
      clipStartTimeline,
    };

    // Smart adaptive detection stride: ~7.5Hz when face is present, or 1-2 frame high-precision when requested
    const hasFacePrev = smoothedFaces.length > 0;
    const stride = input.highPrecisionMaskTracking
      ? 1
      : emptyFaceStreak >= 2
        ? 10
        : hasFacePrev
          ? fps >= 48
            ? 6
            : 4
          : 4;
    const shouldDetect =
      Boolean((activeMask && maskStage && smoother) || extras?.useSegmentation) &&
      (frameIdx === startFrameIdx || frameIdx % stride === 0);

    smoothedFaces = renderTimelineFrameToCanvas(
      offCtx,
      width,
      height,
      timelineSec,
      frameIdx,
      fps,
      input,
      active,
      videoMap,
      clipFrameCache,
      preset,
      effectiveAdj,
      cssFilter,
      activeMask,
      maskStage,
      smoother,
      smoothedFaces,
      shouldDetect,
      introDur,
      extras
    );
    if (shouldDetect) {
      emptyFaceStreak = smoothedFaces.length === 0 ? emptyFaceStreak + 1 : 0;
    }
  };

  const rVfc = (
    video as HTMLVideoElement & {
      requestVideoFrameCallback?: (
        cb: (now: number, meta: { mediaTime: number }) => void
      ) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    }
  ).requestVideoFrameCallback;

  if (typeof rVfc !== 'function') {
    // Fallback for browsers without requestVideoFrameCallback
    await video.play().catch(() => {});
    for (let idx = startFrameIdx; idx <= endFrameIdx; idx++) {
      if (abortSignal.aborted) throw new Error('Export cancelled by user.');
      const err = getEncoderError();
      if (err) throw err;
      const timelineSec = Math.min(totalDuration, idx / fps);
      const targetLocal = Math.min(clip.trimEnd, clip.trimStart + (timelineSec - clipStartTimeline) * clip.speed);
      while (video.currentTime < targetLocal - 0.02 && !video.ended) {
        await new Promise((r) => setTimeout(r, 8));
      }
      renderForTime(timelineSec, idx);
      encodeCurrentComposite(idx);
      while (videoEncoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 4));
      }
    }
    video.pause();
    return smoothedFaces;
  }

  let lastProgressAt = performance.now();
  await video.play().catch(() => {});

  await new Promise<void>((resolve, reject) => {
    let finished = false;
    let cbId = 0;

    const cleanup = () => {
      video.pause();
      video.removeEventListener('ended', onEnded);
      clearTimeout(watchdog);
      const cancel = (
        video as HTMLVideoElement & { cancelVideoFrameCallback?: (id: number) => void }
      ).cancelVideoFrameCallback;
      if (cbId && typeof cancel === 'function') {
        try {
          cancel.call(video, cbId);
        } catch {
          // ignore
        }
      }
    };

    const finishClip = () => {
      if (finished) return;
      finished = true;
      cleanup();
      try {
        while (nextFrameIdx <= endFrameIdx) {
          const t = Math.min(totalDuration, nextFrameIdx / fps);
          renderForTime(t, nextFrameIdx);
          encodeCurrentComposite(nextFrameIdx);
          nextFrameIdx++;
        }
        resolve();
      } catch (err) {
        reject(err);
      }
    };

    const onEnded = () => finishClip();
    video.addEventListener('ended', onEnded);

    const watchdog = setTimeout(() => {
      finishClip();
    }, Math.max(6000, clipDur * 2500));

    const step = (_now: number, meta: { mediaTime: number }) => {
      if (finished) return;
      try {
        if (abortSignal.aborted) {
          finished = true;
          cleanup();
          reject(new Error('Export cancelled by user.'));
          return;
        }
        const encErr = getEncoderError();
        if (encErr) {
          finished = true;
          cleanup();
          reject(encErr);
          return;
        }

        const mediaT = Number.isFinite(meta?.mediaTime) ? meta.mediaTime : video.currentTime;
        const clipElapsedNow = Math.max(0, (mediaT - clip.trimStart) / Math.max(0.25, clip.speed));
        const reachedEnd = mediaT >= clip.trimEnd - 0.015 || video.ended;
        const targetIdx = reachedEnd
          ? endFrameIdx
          : Math.min(endFrameIdx, Math.floor((clipStartTimeline + clipElapsedNow) * fps));

        if (targetIdx >= nextFrameIdx) {
          const sampleTime = Math.min(totalDuration, targetIdx / fps);
          renderForTime(sampleTime, targetIdx);
          while (nextFrameIdx <= targetIdx) {
            encodeCurrentComposite(nextFrameIdx);
            nextFrameIdx++;
          }
        }

        if (performance.now() - lastProgressAt > 60) {
          lastProgressAt = performance.now();
          const curT = Math.min(totalDuration, nextFrameIdx / fps);
          const totalFramesApprox = Math.max(1, Math.ceil(totalDuration * fps));
          const pct = 12 + Math.round((nextFrameIdx / totalFramesApprox) * 84);
          onProgress(
            Math.min(96, pct),
            `Preparing video • ${curT.toFixed(1)}s / ${totalDuration.toFixed(1)}s`
          );
        }

        if (nextFrameIdx > endFrameIdx || reachedEnd) {
          finishClip();
          return;
        }

        cbId = rVfc.call(video, step);
      } catch (err) {
        finished = true;
        cleanup();
        reject(err);
      }
    };

    cbId = rVfc.call(video, step);
  });

  return smoothedFaces;
}

/**
 * Renders the full audio mix (original/cleaned voice, auto-ducked background music, SFX)
 * in a single fast OfflineAudioContext pass (~50-150ms regardless of clip duration).
 */
async function renderOfflineAudioMix(
  input: ExportJobInput,
  totalDuration: number,
  sampleRate = 48000,
  introOffsetSec = 0
): Promise<AudioBuffer | null> {
  const { settings, clips, audioTracks } = input;
  const wantAnyAudio =
    settings.includeOriginalAudio || settings.includeCleanedAudio || settings.includeBackgroundMusic;
  if (!wantAnyAudio) return null;

  const tempCtx = new AudioContext({ sampleRate });
  try {
    const decodeFromUrl = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        return await tempCtx.decodeAudioData(await res.arrayBuffer());
      } catch {
        return null;
      }
    };

    const mainClips = getMainTrackClips(clips);
    const needVoice =
      !input.muteOriginalVideoAudio &&
      (settings.includeCleanedAudio || settings.includeOriginalAudio);
    const useCleaned = settings.includeCleanedAudio && Boolean(input.cleanedAudioUrl);

    const unmutedMainClips =
      needVoice && !useCleaned
        ? mainClips.filter((c) => !c.muted && Boolean(c.objectUrl))
        : [];
    const uniqueClipUrls = Array.from(new Set(unmutedMainClips.map((c) => c.objectUrl)));

    const activeAudioTracks = settings.includeBackgroundMusic
      ? audioTracks.filter((t) => !t.muted && Boolean(t.objectUrl))
      : [];

    if ((!needVoice || (!useCleaned && uniqueClipUrls.length === 0)) && activeAudioTracks.length === 0) {
      return null;
    }

    // Parallel decode of voice / clip audio + music tracks
    const [cleanedBuf, clipAudioList, ...trackBufs] = await Promise.all([
      needVoice && useCleaned && input.cleanedAudioUrl
        ? decodeFromUrl(input.cleanedAudioUrl)
        : Promise.resolve(null),
      Promise.all(uniqueClipUrls.map((u) => decodeFromUrl(u))),
      ...activeAudioTracks.map((t) => decodeFromUrl(t.objectUrl)),
    ]);

    const clipAudioMap = new Map<string, AudioBuffer>();
    uniqueClipUrls.forEach((u, idx) => {
      const b = clipAudioList[idx];
      if (b) clipAudioMap.set(u, b);
    });

    const hasAnyVoiceBuf = Boolean(cleanedBuf) || clipAudioMap.size > 0;
    if (!hasAnyVoiceBuf && trackBufs.every((b) => !b)) {
      return null;
    }

    const totalSamples = Math.max(1, Math.ceil(totalDuration * sampleRate));
    const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

    let duckSteps: { timeSec: number; duckFactor: number }[] = [];
    const computeDuckFromBuffer = (buf: AudioBuffer, offsetSec: number, durSec: number, timelineStart: number) => {
      const ch = buf.getChannelData(0);
      const sr = buf.sampleRate;
      const winSamples = Math.max(1, Math.floor(sr * 0.12));
      const startSample = Math.max(0, Math.floor(offsetSec * sr));
      const endSample = Math.min(ch.length, Math.floor((offsetSec + durSec) * sr));
      for (let off = startSample; off < endSample; off += winSamples) {
        let sumSq = 0;
        const end = Math.min(endSample, off + winSamples);
        for (let i = off; i < end; i++) sumSq += ch[i] * ch[i];
        const rms = Math.sqrt(sumSq / Math.max(1, end - off));
        duckSteps.push({
          timeSec: timelineStart + (off - startSample) / sr,
          duckFactor: rms > 0.028 ? 0.36 : 1.0,
        });
      }
    };

    if (needVoice && useCleaned && cleanedBuf) {
      const src = offline.createBufferSource();
      src.buffer = cleanedBuf;
      const g = offline.createGain();
      g.gain.value =
        (input.noiseRemoval.voiceVolume / 100) * (input.noiseRemoval.originalAudioVolume / 100);
      src.connect(g).connect(offline.destination);
      src.start(introOffsetSec);
      if (input.noiseRemoval.autoDuckMusic !== false) {
        computeDuckFromBuffer(cleanedBuf, 0, totalDuration, introOffsetSec);
      }
    } else if (needVoice && !useCleaned && clipAudioMap.size > 0) {
      let cursor = introOffsetSec;
      for (const clip of mainClips) {
        const effDur = getClipEffectiveDuration(clip);
        if (!clip.muted) {
          const buf = clipAudioMap.get(clip.objectUrl);
          if (buf && clip.trimStart < buf.duration) {
            const srcOffset = Math.max(0, clip.trimStart);
            const srcDur = Math.max(
              0.05,
              Math.min(buf.duration - srcOffset, clip.trimEnd - clip.trimStart)
            );
            const src = offline.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = Math.max(0.25, Math.min(4, clip.speed || 1));
            const g = offline.createGain();
            g.gain.value = clip.volume * (input.noiseRemoval.originalAudioVolume / 100);
            src.connect(g).connect(offline.destination);
            src.start(cursor, srcOffset, srcDur);
            if (input.noiseRemoval.autoDuckMusic !== false) {
              computeDuckFromBuffer(buf, srcOffset, srcDur, cursor);
            }
          }
        }
        cursor += effDur;
      }
    }

    activeAudioTracks.forEach((track, idx) => {
      const buf = trackBufs[idx];
      if (!buf) return;
      const src = offline.createBufferSource();
      src.buffer = buf;
      const g = offline.createGain();
      const duckGain = offline.createGain();
      duckGain.gain.value = 1.0;

      const baseVol =
        track.kind === 'music'
          ? track.volume * (input.noiseRemoval.musicVolume / 100)
          : track.volume;
      const startAt = Math.max(0, track.startTime) + (track.kind === 'music' ? 0 : introOffsetSec);
      const clipTrimDur = Math.max(0.1, track.trimEnd - track.trimStart);
      const shouldLoop = track.kind === 'music' && track.loop !== false;
      const playDur = shouldLoop
        ? Math.max(0.2, totalDuration - startAt)
        : clipTrimDur;

      if (shouldLoop) {
        src.loop = true;
        src.loopStart = Math.max(0, track.trimStart);
        src.loopEnd = Math.min(buf.duration, Math.max(track.trimStart + 0.1, track.trimEnd));
      }

      g.gain.setValueAtTime(0.0001, startAt);
      if (track.fadeIn > 0) {
        g.gain.linearRampToValueAtTime(baseVol, startAt + Math.min(track.fadeIn, playDur * 0.5));
      } else {
        g.gain.setValueAtTime(baseVol, startAt);
      }
      if (track.fadeOut > 0) {
        g.gain.setValueAtTime(baseVol, startAt + Math.max(0, playDur - track.fadeOut));
        g.gain.linearRampToValueAtTime(0.0001, startAt + playDur);
      }

      if (track.kind === 'music' && duckSteps.length > 0) {
        let lastFactor = 1.0;
        for (const step of duckSteps) {
          if (step.timeSec < startAt || step.timeSec > startAt + playDur) continue;
          if (step.duckFactor !== lastFactor) {
            duckGain.gain.linearRampToValueAtTime(step.duckFactor, step.timeSec);
            lastFactor = step.duckFactor;
          }
        }
      }

      src.connect(g).connect(duckGain).connect(offline.destination);
      src.start(startAt, track.trimStart, playDur);
    });

    return await offline.startRendering();
  } finally {
    await tempCtx.close().catch(() => {});
  }
}

async function resolveSupportedVideoEncoderConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }
  const codecs = ['avc1.640028', 'avc1.4d002a', 'avc1.42001E'];
  const accelModes: HardwareAcceleration[] = ['prefer-hardware', 'no-preference'];

  for (const hardwareAcceleration of accelModes) {
    for (const codec of codecs) {
      const cfg: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: 'avc' },
      };
      try {
        const res = await VideoEncoder.isConfigSupported(cfg);
        if (res.supported) return res.config ?? cfg;
      } catch {
        // try next profile
      }
    }
  }
  return null;
}

async function resolveSupportedAudioEncoderConfig(
  sampleRate: number,
  numberOfChannels: number
): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
    return null;
  }
  const cfg: AudioEncoderConfig = {
    codec: 'mp4a.40.2',
    sampleRate,
    numberOfChannels,
    bitrate: 192_000,
  };
  try {
    const res = await AudioEncoder.isConfigSupported(cfg);
    return res.supported ? (res.config ?? cfg) : null;
  } catch {
    return null;
  }
}

async function transcodeWebmToMp4(
  webmBlob: Blob,
  onProgress: (pct: number, msg: string) => void
): Promise<Blob | null> {
  try {
    onProgress(86, 'Loading fast MP4 packager...');
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const { fetchFile, toBlobURL } = await import('@ffmpeg/util');

    let ffmpeg = cachedFfmpegInstance as InstanceType<typeof FFmpeg> | null;
    if (!ffmpeg) {
      ffmpeg = new FFmpeg();
      const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      cachedFfmpegInstance = ffmpeg;
    }

    ffmpeg.on('progress', ({ progress }) => {
      const pct = 88 + Math.min(11, Math.round(progress * 11));
      onProgress(pct, 'Encoding MP4 container...');
    });

    await ffmpeg.writeFile('input.webm', await fetchFile(webmBlob));
    await ffmpeg.exec([
      '-i',
      'input.webm',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-tune',
      'zerolatency',
      '-crf',
      '23',
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      '-movflags',
      '+faststart',
      'output.mp4',
    ]);
    const data = await ffmpeg.readFile('output.mp4');
    return new Blob([new Uint8Array(data as Uint8Array)], { type: 'video/mp4' });
  } catch {
    return null;
  }
}

/**
 * Draws a single timeline frame cleanly onto `offCtx` while preserving per-clip
 * last valid decoded frames and applying adaptive face-tracking stride.
 */
function renderTimelineFrameToCanvas(
  offCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timelineSec: number,
  frameIndex: number,
  fps: number,
  input: ExportJobInput,
  active: ReturnType<typeof getActiveMainClipAtTime>,
  videoMap: Map<string, HTMLVideoElement>,
  clipFrameCache: Map<string, HTMLCanvasElement>,
  preset: ReturnType<typeof getFilterPresetById>,
  effectiveAdj: ColorAdjustments,
  cssFilter: string,
  activeMask: ReturnType<typeof getMaskById>,
  maskStage: ThreeMaskStage | null,
  smoother: ExpressionSmoother | null,
  lastSmoothedFaces: SmoothedExpressionState[],
  allowDetect = true,
  introDur = 0,
  extras?: ExportPipelineExtras
): SmoothedExpressionState[] {
  const { settings } = input;
  let nextFaces = lastSmoothedFaces;

  if (introDur > 0 && timelineSec < introDur && input.coverDesign) {
    renderCoverDesignToCanvas(offCtx, width, height, input.coverDesign, false);
    return nextFaces;
  }
  const contentTimeSec = Math.max(0, timelineSec - introDur);
  const mirrorFrame = Boolean(input.mirrored || active?.clip.flipH);
  const frameZoom = Math.max(1, input.zoom ?? 1);

  offCtx.save();
  offCtx.fillStyle = '#000000';
  offCtx.fillRect(0, 0, width, height);

  if (active) {
    const video = videoMap.get(active.clip.objectUrl);
    if (video) {
      let cachedFrame = clipFrameCache.get(active.clip.objectUrl);
      if (video.readyState >= 2 && !video.seeking && video.videoWidth > 0 && video.videoHeight > 0) {
        if (!cachedFrame) {
          cachedFrame = document.createElement('canvas');
          clipFrameCache.set(active.clip.objectUrl, cachedFrame);
        }
        if (cachedFrame.width !== video.videoWidth || cachedFrame.height !== video.videoHeight) {
          cachedFrame.width = video.videoWidth;
          cachedFrame.height = video.videoHeight;
        }
        const cCtx = cachedFrame.getContext('2d');
        if (cCtx) {
          cCtx.imageSmoothingEnabled = true;
          cCtx.imageSmoothingQuality = 'high';
          cCtx.drawImage(video, 0, 0, cachedFrame.width, cachedFrame.height);
        }
      }

      if (cachedFrame && cachedFrame.width > 0 && cachedFrame.height > 0) {
        let workSource: HTMLCanvasElement = cachedFrame;
        if (input.cameraEnhance?.enabled && extras?.enhancer) {
          workSource = extras.enhancer.enhanceFrame(
            cachedFrame,
            cachedFrame.width,
            cachedFrame.height,
            input.cameraEnhance,
            timelineSec * 1000
          );
        }

        const crop = active.clip.crop;
        const sx = crop.x * workSource.width;
        const sy = crop.y * workSource.height;
        const sw = Math.max(1, crop.width * workSource.width);
        const sh = Math.max(1, crop.height * workSource.height);

        const vidAspect = sw / sh;
        const outAspect = width / height;
        let drawW = width;
        let drawH = height;
        if (vidAspect > outAspect) {
          drawW = height * vidAspect;
        } else {
          drawH = width / vidAspect;
        }

        const useAiCutout = Boolean(input.aiCutout?.enabled && extras?.cutoutEngine);
        const useVirtualBg = Boolean(
          !useAiCutout &&
            extras?.useSegmentation &&
            extras.bgCompositor &&
            input.backgroundConfig?.enabled &&
            input.backgroundConfig.mode !== 'none'
        );

        // Adaptive AI detection runs on the prepared source frame (aligned with live camera coords when cover-cropped)
        if ((activeMask && maskStage && smoother) || useVirtualBg || useAiCutout) {
          const stride = input.highPrecisionMaskTracking ? 1 : fps >= 48 ? 6 : 4;
          if (allowDetect && (frameIndex % stride === 0 || nextFaces.length === 0)) {
            const detected = faceLandmarkerService.detectVideoFrame(workSource, timelineSec * 1000, {
              mouthThreshold: input.maskCustomization.mouthThreshold,
            });
            if (detected.length > 0) {
              nextFaces = detected.map((f) => smoother!.update(f, timelineSec * 1000));
            } else {
              const held = smoother!.getWithOcclusionHold(0, timelineSec * 1000);
              nextFaces = held ? [held] : [];
            }
          }
          if (useAiCutout && extras?.cutoutEngine && input.aiCutout) {
            if (allowDetect || !extras.lastCutoutMask || frameIndex % 2 === 0) {
              const cm = extras.cutoutEngine.computeMaskForFrame(
                active.clip.id,
                workSource,
                active.localTime,
                input.aiCutout,
                nextFaces,
                false
              );
              if (cm) extras.lastCutoutMask = cm;
            }
          } else if (useVirtualBg && extras?.bgCompositor) {
            if (allowDetect || !extras.lastSegMask) {
              extras.lastSegMask = selfieSegmentationService.segmentFrame(
                workSource,
                timelineSec * 1000,
                input.backgroundConfig!.edgeFeather,
                nextFaces
              );
            }
          }
        }

        let drewViaVirtualBg = false;
        if (useAiCutout && extras?.cutoutEngine && input.aiCutout) {
          const bgVid = extras.cutoutBgVideo;
          if (bgVid && input.aiCutout.bgType === 'custom-video' && bgVid.readyState >= 2) {
            const bgDur = Number.isFinite(bgVid.duration) && bgVid.duration > 0.2 ? bgVid.duration : 0;
            if (bgDur > 0) {
              const targetBgT = active.localTime % bgDur;
              if (!bgVid.seeking && Math.abs(bgVid.currentTime - targetBgT) > 0.08) {
                bgVid.currentTime = targetBgT;
              }
            }
          }
          extras.cutoutEngine.renderComposite(
            offCtx,
            workSource,
            width,
            height,
            { ...input.aiCutout, showBeforeAfter: false },
            extras.lastCutoutMask,
            {
              drawCheckerboard: false,
              alphaOpaqueBase: settings.format === 'mp4',
              customBgVideo: bgVid,
              cssFilter,
              flipH: mirrorFrame,
              clipRotateDeg: active.clip.rotate,
              clipCrop: active.clip.crop,
            }
          );
          drewViaVirtualBg = true;
        } else if (useVirtualBg && extras?.bgCompositor && input.backgroundConfig) {
          drewViaVirtualBg = extras.bgCompositor.render(
            offCtx,
            workSource,
            width,
            height,
            input.backgroundConfig,
            extras.lastSegMask,
            cssFilter,
            mirrorFrame,
            frameZoom
          );
        }

        if (!drewViaVirtualBg) {
          const transDur = settings.includeTransitions ? active.clip.transitionDuration : 0;
          const transProgress =
            transDur > 0 && active.clipElapsed < transDur ? active.clipElapsed / transDur : 1;
          const tr = computeTransitionTransform(active.clip.transitionIn, transProgress, width, height);

          offCtx.save();
          offCtx.imageSmoothingEnabled = true;
          offCtx.imageSmoothingQuality = 'high';
          offCtx.globalAlpha = active.clip.opacity * tr.alpha;
          offCtx.filter =
            tr.blurPx > 0 ? `${cssFilter === 'none' ? '' : cssFilter + ' '}blur(${tr.blurPx}px)` : cssFilter;

          let shakeX = 0;
          let shakeY = 0;
          if (settings.includeFilters && input.visualEffects.cameraShake.enabled) {
            const amp = (input.visualEffects.cameraShake.intensity / 100) * 14;
            shakeX = Math.sin(timelineSec * 33) * amp;
            shakeY = Math.cos(timelineSec * 29) * amp;
          }

          offCtx.translate(width / 2 + tr.translateX + shakeX, height / 2 + tr.translateY + shakeY);
          offCtx.rotate(((active.clip.rotate * Math.PI) / 180) + tr.rotateRad);
          offCtx.scale((mirrorFrame ? -1 : 1) * tr.scale * frameZoom, tr.scale * frameZoom);

          offCtx.drawImage(workSource, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
          offCtx.restore();

          if (tr.flashAlpha > 0.01) {
            offCtx.fillStyle = `rgba(255,255,255,${tr.flashAlpha})`;
            offCtx.fillRect(0, 0, width, height);
          }
        }

        if (activeMask && maskStage && nextFaces.length > 0) {
          const maskFaces =
            frameZoom !== 1
              ? nextFaces.map((f) => ({
                  ...f,
                  centerX: 0.5 + (f.centerX - 0.5) * frameZoom,
                  centerY: 0.5 + (f.centerY - 0.5) * frameZoom,
                  eyeMidX: 0.5 + (f.eyeMidX - 0.5) * frameZoom,
                  eyeMidY: 0.5 + (f.eyeMidY - 0.5) * frameZoom,
                  eyeSpanX: f.eyeSpanX * frameZoom,
                  eyeSpanY: f.eyeSpanY * frameZoom,
                  faceScale: f.faceScale * frameZoom,
                  faceWidth: f.faceWidth ? f.faceWidth * frameZoom : undefined,
                  faceHeight: f.faceHeight ? f.faceHeight * frameZoom : undefined,
                  eyeToMouthDist: f.eyeToMouthDist ? f.eyeToMouthDist * frameZoom : undefined,
                  eyeToNoseDist: f.eyeToNoseDist ? f.eyeToNoseDist * frameZoom : undefined,
                }))
              : nextFaces;
          const maskCanvas = maskStage.renderMasks(
            activeMask,
            maskFaces,
            input.maskCustomization,
            width,
            height,
            mirrorFrame,
            timelineSec
          );
          if (maskCanvas) {
            if (useAiCutout && input.aiCutout) {
              offCtx.save();
              const dx = (input.aiCutout.subjectX / 100) * width;
              const dy = (input.aiCutout.subjectY / 100) * height;
              const sc = Math.max(0.35, Math.min(2.5, input.aiCutout.subjectScale));
              offCtx.translate(width / 2 + dx, height / 2 + dy);
              offCtx.scale(sc, sc);
              offCtx.drawImage(maskCanvas, -width / 2, -height / 2, width, height);
              offCtx.restore();
            } else {
              offCtx.drawImage(maskCanvas, 0, 0, width, height);
            }
          }
        }

        if (input.microphoneConfig?.enabled) {
          drawMicrophoneOnCanvas(
            offCtx,
            input.microphoneConfig,
            width,
            height,
            timelineSec,
            nextFaces[0] ?? null,
            mirrorFrame,
            0.12,
            false
          );
        }
      }
    }
  }

  if (settings.includeFilters) {
    renderFilterOverlays(offCtx, width, height, effectiveAdj, preset?.specialEffect, timelineSec);
    renderVisualEffectsOnCanvas(offCtx, width, height, input.visualEffects, timelineSec);
  }

  if (settings.includeFrames) {
    renderFrameOnCanvas(offCtx, width, height, input.frameConfig, timelineSec);
  }

  const filteredOverlays = input.overlays.filter((ov) => {
    const isTextKind =
      ov.kind === 'text' || ov.kind === 'subtitle' || ov.kind === 'timestamp' || ov.kind === 'watermark';
    return isTextKind ? settings.includeText : settings.includeStickers;
  });
  renderOverlaysOnCanvas(offCtx, width, height, filteredOverlays, contentTimeSec);
  if (settings.includeSubtitles !== false) {
    renderSubtitlesOnCanvas(offCtx, width, height, input.subtitleCues, input.subtitles, contentTimeSec);
  }

  offCtx.restore();
  return nextFaces;
}

export async function exportEditedVideo(input: ExportJobInput): Promise<ExportJobResult> {
  const exportStartedAt = performance.now();
  const { settings, clips, abortSignal, onProgress } = input;
  if (clips.length === 0) {
    throw new Error('Add at least one video clip to the timeline before exporting.');
  }

  const dims =
    input.customWidth && input.customHeight
      ? { width: input.customWidth, height: input.customHeight }
      : getCanvasDimensionsForAspect(input.aspectRatio, settings.resolution);
  const width = dims.width % 2 === 0 ? dims.width : dims.width + 1;
  const height = dims.height % 2 === 0 ? dims.height : dims.height + 1;
  const introDur =
    settings.includeCoverIntro && input.coverDesign?.openingCardEnabled
      ? Math.max(0.5, Math.min(5, input.coverDesign.openingCardDurationSec || 2.0))
      : 0;
  const baseDuration = Math.max(0.2, getTotalTimelineDuration(clips));
  const totalDuration = baseDuration + introDur;
  const fps = settings.fps;

  onProgress(4, 'Preparing hardware decoders, fonts & offline audio mix...');
  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready.catch(() => {});
  }
  if (introDur > 0 && input.coverDesign) {
    await Promise.all([
      loadCoverImageAsync(input.coverDesign.customBgDataUrl),
      loadCoverImageAsync(input.coverDesign.subjectFrameDataUrl),
    ]);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D export canvas.');

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext('2d') ?? ctx;

  // Load source HTMLVideoElements in parallel
  const videoMap = new Map<string, HTMLVideoElement>();
  const uniqueUrls = Array.from(new Set(clips.map((c) => c.objectUrl).filter(Boolean)));
  await Promise.all(
    uniqueUrls.map(async (url) => {
      const v = document.createElement('video');
      v.src = url;
      v.muted = true;
      v.playsInline = true;
      v.preload = 'auto';
      await new Promise<void>((resolve, reject) => {
        if (v.readyState >= 2) {
          resolve();
          return;
        }
        v.onloadeddata = () => resolve();
        v.onerror = () => reject(new Error(`Unable to decode clip: ${url}`));
      });
      videoMap.set(url, v);
    })
  );

  // Optional 3D Face Mask Stage, Pro HD Enhancer, AI Cutout / Virtual BG Segmentation & offline audio mix prepared in parallel
  const activeMask = settings.includeMasks ? getMaskById(input.activeMaskId) : null;
  const useCutout = Boolean(input.aiCutout?.enabled);
  const useSeg = Boolean(
    !useCutout && input.backgroundConfig?.enabled && input.backgroundConfig.mode !== 'none'
  );
  if (useCutout && input.aiCutout?.bgType === 'custom-image' && input.aiCutout.bgCustomImageUrl) {
    preloadCutoutBgImage(input.aiCutout.bgCustomImageUrl);
  }

  let cutoutBgVideo: HTMLVideoElement | null = null;
  if (useCutout && input.aiCutout?.bgType === 'custom-video' && input.aiCutout.bgCustomVideoUrl) {
    const bv = document.createElement('video');
    bv.src = input.aiCutout.bgCustomVideoUrl;
    bv.muted = true;
    bv.playsInline = true;
    bv.preload = 'auto';
    await new Promise<void>((resolve) => {
      if (bv.readyState >= 2) {
        resolve();
        return;
      }
      bv.onloadeddata = () => resolve();
      bv.onerror = () => resolve();
      setTimeout(resolve, 2500);
    });
    cutoutBgVideo = bv;
  }

  const extras: ExportPipelineExtras = {
    enhancer: input.cameraEnhance?.enabled ? new CameraQualityEnhancer() : null,
    bgCompositor: useSeg ? new VirtualBackgroundCompositor() : null,
    useSegmentation: useSeg,
    lastSegMask: null,
    cutoutEngine: useCutout ? new AiCutoutEngine() : null,
    lastCutoutMask: null,
    cutoutBgVideo,
  };

  const [mixedAudioBuffer, maskResources] = await Promise.all([
    renderOfflineAudioMix(input, totalDuration, 48000, introDur),
    activeMask || useSeg || useCutout
      ? (async (): Promise<{ maskStage: ThreeMaskStage | null; smoother: ExpressionSmoother | null }> => {
          try {
            await Promise.all([
              faceLandmarkerService.init(),
              useSeg || useCutout ? selfieSegmentationService.init() : Promise.resolve(null),
            ]);
            return {
              maskStage: activeMask ? new ThreeMaskStage() : null,
              smoother: new ExpressionSmoother(),
            };
          } catch {
            return { maskStage: null, smoother: null };
          }
        })()
      : Promise.resolve<{ maskStage: ThreeMaskStage | null; smoother: ExpressionSmoother | null }>({
          maskStage: null,
          smoother: null,
        }),
  ]);
  const { maskStage, smoother } = maskResources;
  selfieSegmentationService.resetSmoothing();

  const preset = settings.includeFilters ? getFilterPresetById(input.activeFilterId) : null;
  const effectiveAdj = settings.includeFilters
    ? mergeAdjustments(input.colorAdjustments, preset)
    : DEFAULT_COLOR_ADJUSTMENTS;
  const cssFilter = settings.includeFilters ? buildFilterCssString(effectiveAdj) : 'none';
  const clipFrameCache = new Map<string, HTMLCanvasElement>();

  // ===================== FAST HARDWARE WEBCODECS MP4 PIPELINE =====================
  const videoEncoderCfg =
    settings.format === 'mp4'
      ? await resolveSupportedVideoEncoderConfig(width, height, fps, QUALITY_BITRATE[settings.quality])
      : null;

  if (videoEncoderCfg) {
    const audioEncoderCfg = mixedAudioBuffer
      ? await resolveSupportedAudioEncoderConfig(mixedAudioBuffer.sampleRate, mixedAudioBuffer.numberOfChannels)
      : null;

    if (!mixedAudioBuffer || audioEncoderCfg) {
      onProgress(12, 'Encoding video via GPU Hardware WebCodecs...');
      const muxerTarget = new ArrayBufferTarget();
      const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));

      const muxer = new Muxer({
        target: muxerTarget,
        video: {
          codec: 'avc',
          width,
          height,
          frameRate: fps,
        },
        ...(mixedAudioBuffer && audioEncoderCfg
          ? {
              audio: {
                codec: 'aac',
                numberOfChannels: mixedAudioBuffer.numberOfChannels,
                sampleRate: mixedAudioBuffer.sampleRate,
              },
            }
          : {}),
        fastStart: 'in-memory',
      });

      let encoderError: Error | null = null;
      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (err) => {
          encoderError = err instanceof Error ? err : new Error(String(err));
        },
      });
      videoEncoder.configure(videoEncoderCfg);

      let audioEncoder: AudioEncoder | null = null;
      if (mixedAudioBuffer && audioEncoderCfg) {
        audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (err) => {
            encoderError = err instanceof Error ? err : new Error(String(err));
          },
        });
        audioEncoder.configure(audioEncoderCfg);
      }

      let lastSmoothedFaces: SmoothedExpressionState[] = [];
      let lastYieldAt = performance.now();

      try {
        // Encode offline-mixed audio in fast chunks (~50ms total)
        if (audioEncoder && mixedAudioBuffer) {
          const chCount = mixedAudioBuffer.numberOfChannels;
          const sr = mixedAudioBuffer.sampleRate;
          const totalSamples = mixedAudioBuffer.length;
          const chunkFrames = 2048;
          const left = mixedAudioBuffer.getChannelData(0);
          const right = chCount > 1 ? mixedAudioBuffer.getChannelData(1) : left;

          for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
            if (abortSignal.aborted) throw new Error('Export cancelled by user.');
            const count = Math.min(chunkFrames, totalSamples - offset);
            const planar = new Float32Array(count * chCount);
            planar.set(left.subarray(offset, offset + count), 0);
            if (chCount > 1) {
              planar.set(right.subarray(offset, offset + count), count);
            }
            const audioData = new AudioData({
              format: 'f32-planar',
              sampleRate: sr,
              numberOfChannels: chCount,
              numberOfFrames: count,
              timestamp: Math.round((offset / sr) * 1_000_000),
              data: planar,
            });
            audioEncoder.encode(audioData);
            audioData.close();
            if (audioEncoder.encodeQueueSize > 16) {
              await new Promise((r) => setTimeout(r, 2));
            }
          }
          await audioEncoder.flush();
        }

        const frameDurationUs = Math.round(1_000_000 / fps);
        const targetPlaybackLeadRate = fps <= 30 ? 2.5 : 1.5;
        const mainClips = getMainTrackClips(clips);
        let cursorSec = introDur;
        let nextFrameIdx = 0;

        // Prepend optional AI Cover Opening Title Card frames if user explicitly opted in
        const introFrames = introDur > 0 ? Math.round(introDur * fps) : 0;
        if (introFrames > 0 && input.coverDesign) {
          renderCoverDesignToCanvas(offCtx, width, height, input.coverDesign, false);
          for (let iIdx = 0; iIdx < introFrames; iIdx++) {
            if (abortSignal.aborted) throw new Error('Export cancelled by user.');
            const vFrame = new VideoFrame(offscreen, {
              timestamp: nextFrameIdx * frameDurationUs,
              duration: frameDurationUs,
            });
            videoEncoder.encode(vFrame, { keyFrame: nextFrameIdx % (fps * 2) === 0 });
            vFrame.close();
            nextFrameIdx++;
          }
        }

        for (let ci = 0; ci < mainClips.length; ci++) {
          const clip = mainClips[ci];
          if (abortSignal.aborted) throw new Error('Export cancelled by user.');
          if (encoderError) throw encoderError;

          const clipDur = getClipEffectiveDuration(clip);
          const clipStart = cursorSec;
          const clipEnd = Math.min(totalDuration, clipStart + clipDur);
          cursorSec += clipDur;

          const isLastClip = ci === mainClips.length - 1;
          const endFrameIdx = isLastClip
            ? totalFrames - 1
            : Math.max(nextFrameIdx, Math.min(totalFrames - 1, Math.round(clipEnd * fps) - 1));
          if (endFrameIdx < nextFrameIdx) continue;

          const video = videoMap.get(clip.objectUrl);
          if (video && !clip.reversed) {
            lastSmoothedFaces = await exportForwardClipContinuous(
              video,
              clip,
              clipStart,
              clipEnd,
              nextFrameIdx,
              endFrameIdx,
              fps,
              totalDuration,
              targetPlaybackLeadRate,
              offCtx,
              offscreen,
              width,
              height,
              input,
              videoMap,
              clipFrameCache,
              preset,
              effectiveAdj,
              cssFilter,
              activeMask,
              maskStage,
              smoother,
              lastSmoothedFaces,
              videoEncoder,
              () => encoderError,
              abortSignal,
              onProgress,
              introDur,
              extras
            );
            nextFrameIdx = endFrameIdx + 1;
          } else {
            for (let frameIdx = nextFrameIdx; frameIdx <= endFrameIdx; frameIdx++) {
              if (abortSignal.aborted) throw new Error('Export cancelled by user.');
              if (encoderError) throw encoderError;

              const timelineSec = Math.min(totalDuration, frameIdx / fps);
              const active = getActiveMainClipAtTime(clips, Math.max(0, timelineSec - introDur));
              if (active && video) {
                await seekVideo(video, active.localTime);
              }
              lastSmoothedFaces = renderTimelineFrameToCanvas(
                offCtx,
                width,
                height,
                timelineSec,
                frameIdx,
                fps,
                input,
                active,
                videoMap,
                clipFrameCache,
                preset,
                effectiveAdj,
                cssFilter,
                activeMask,
                maskStage,
                smoother,
                lastSmoothedFaces,
                true,
                introDur,
                extras
              );
              const vFrame = new VideoFrame(offscreen, {
                timestamp: frameIdx * frameDurationUs,
                duration: frameDurationUs,
              });
              videoEncoder.encode(vFrame, { keyFrame: frameIdx % (fps * 2) === 0 });
              vFrame.close();

              while (videoEncoder.encodeQueueSize > 8) {
                await new Promise((r) => setTimeout(r, 6));
              }
              if (performance.now() - lastYieldAt > 18) {
                lastYieldAt = performance.now();
                const pct = 12 + Math.round((frameIdx / totalFrames) * 84);
                onProgress(Math.min(96, pct), `Preparing video • ${timelineSec.toFixed(1)}s / ${totalDuration.toFixed(1)}s`);
                await new Promise((r) => setTimeout(r, 0));
              }
            }
            nextFrameIdx = endFrameIdx + 1;
          }
        }

        // Fill any remaining trailing overlay/gap frames up to totalFrames
        while (nextFrameIdx < totalFrames) {
          if (abortSignal.aborted) throw new Error('Export cancelled by user.');
          const timelineSec = Math.min(totalDuration, nextFrameIdx / fps);
          const active = getActiveMainClipAtTime(clips, Math.max(0, timelineSec - introDur));
          lastSmoothedFaces = renderTimelineFrameToCanvas(
            offCtx,
            width,
            height,
            timelineSec,
            nextFrameIdx,
            fps,
            input,
            active,
            videoMap,
            clipFrameCache,
            preset,
            effectiveAdj,
            cssFilter,
            activeMask,
            maskStage,
            smoother,
            lastSmoothedFaces,
            false,
            introDur
          );
          const vFrame = new VideoFrame(offscreen, {
            timestamp: nextFrameIdx * frameDurationUs,
            duration: frameDurationUs,
          });
          videoEncoder.encode(vFrame, { keyFrame: nextFrameIdx % (fps * 2) === 0 });
          vFrame.close();
          nextFrameIdx++;
        }

        onProgress(98, 'Finalizing MP4 container...');
        await videoEncoder.flush();
        if (encoderError) throw encoderError;
        muxer.finalize();

        const mp4Blob = new Blob([muxerTarget.buffer], { type: 'video/mp4' });
        const exportElapsedSec = (performance.now() - exportStartedAt) / 1000;
        onProgress(100, `Video ready in ${exportElapsedSec.toFixed(1)}s!`);

        return {
          blob: mp4Blob,
          objectUrl: URL.createObjectURL(mp4Blob),
          mimeType: 'video/mp4',
          actualFormat: 'mp4',
          width,
          height,
          durationSec: totalDuration,
          exportElapsedSec,
        };
      } finally {
        for (const v of videoMap.values()) v.pause();
        try {
          if (videoEncoder.state !== 'closed') videoEncoder.close();
        } catch {
          // ignore
        }
        try {
          if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
        } catch {
          // ignore
        }
        maskStage?.dispose();
        extras.enhancer?.dispose();
        extras.cutoutEngine?.dispose();
        if (extras.cutoutBgVideo) {
          extras.cutoutBgVideo.pause();
          extras.cutoutBgVideo.removeAttribute('src');
        }
      }
    }
  }

  // ===================== FALLBACK PIPELINE (MediaRecorder + O(N) Sequential Decode) =====================
  onProgress(12, 'Preparing stream encoder & audio playback...');
  const audioCtx = new AudioContext({ sampleRate: 48000 });
  const destNode = audioCtx.createMediaStreamDestination();
  let audioSource: AudioBufferSourceNode | null = null;
  if (mixedAudioBuffer) {
    audioSource = audioCtx.createBufferSource();
    audioSource.buffer = mixedAudioBuffer;
    audioSource.connect(destNode);
  }

  const canvasStream = canvas.captureStream(fps);
  const streamTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  if (mixedAudioBuffer) {
    streamTracks.push(...destNode.stream.getAudioTracks());
  }
  const combinedStream = new MediaStream(streamTracks);

  const nativeMime = getBestSupportedRecorderMimeType(settings.format === 'mp4', Boolean(mixedAudioBuffer));
  const recorder = new MediaRecorder(combinedStream, {
    ...(nativeMime ? { mimeType: nativeMime } : {}),
    videoBitsPerSecond: QUALITY_BITRATE[settings.quality],
    audioBitsPerSecond: 192_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || nativeMime || 'video/webm' }));
    recorder.onerror = () => reject(new Error('MediaRecorder encoding failed during export.'));
  });

  await audioCtx.resume();
  audioSource?.start(audioCtx.currentTime);

  recorder.start(200);
  onProgress(14, 'Rendering video frames cleanly...');

  const frameIntervalMs = 1000 / fps;
  const startWall = performance.now();
  let lastSmoothedFaces: SmoothedExpressionState[] = [];
  let frameIndex = 0;
  let timelineSec = 0;
  let lastFallbackClipId: string | null = null;

  try {
    while (timelineSec < totalDuration) {
      if (abortSignal.aborted) {
        recorder.stop();
        throw new Error('Export cancelled by user.');
      }

      const contentSec = Math.max(0, timelineSec - introDur);
      const active = introDur > 0 && timelineSec < introDur ? null : getActiveMainClipAtTime(clips, contentSec);
      if (active) {
        const video = videoMap.get(active.clip.objectUrl);
        if (video) {
          if (active.clip.reversed) {
            if (!video.paused) video.pause();
            await seekVideo(video, active.localTime);
          } else {
            if (lastFallbackClipId !== active.clip.id || Math.abs(video.currentTime - active.localTime) > 0.35) {
              await seekVideo(video, active.localTime);
            }
            video.playbackRate = Math.max(0.25, Math.min(4, active.clip.speed || 1));
            if (video.paused && !video.ended) {
              void video.play().catch(() => {});
            }
          }
          lastFallbackClipId = active.clip.id;
        }
      }

      lastSmoothedFaces = renderTimelineFrameToCanvas(
        offCtx,
        width,
        height,
        timelineSec,
        frameIndex,
        fps,
        input,
        active,
        videoMap,
        clipFrameCache,
        preset,
        effectiveAdj,
        cssFilter,
        activeMask,
        maskStage,
        smoother,
        lastSmoothedFaces,
        true,
        introDur,
        extras
      );

      if (offscreen !== canvas) {
        ctx.drawImage(offscreen, 0, 0, width, height);
      }

      const pct = 14 + Math.round((timelineSec / totalDuration) * 70);
      onProgress(Math.min(84, pct), `Rendering frame at ${timelineSec.toFixed(1)}s / ${totalDuration.toFixed(1)}s`);

      frameIndex += 1;
      timelineSec += 1 / fps;
      const targetWall = startWall + timelineSec * 1000;
      const waitMs = Math.max(2, targetWall - performance.now());
      await new Promise((r) => setTimeout(r, Math.min(waitMs, frameIntervalMs + 16)));
    }
  } finally {
    for (const v of videoMap.values()) v.pause();
    if (recorder.state !== 'inactive') recorder.stop();
    try {
      audioSource?.stop();
    } catch {
      // ignore
    }
    canvasStream.getTracks().forEach((t) => t.stop());
    await audioCtx.close().catch(() => {});
    maskStage?.dispose();
    extras.enhancer?.dispose();
    extras.cutoutEngine?.dispose();
    if (extras.cutoutBgVideo) {
      extras.cutoutBgVideo.pause();
      extras.cutoutBgVideo.removeAttribute('src');
    }
  }

  let rawBlob = await stoppedPromise;
  let finalMime = rawBlob.type || 'video/webm';
  let actualFormat: 'mp4' | 'webm' = finalMime.includes('mp4') ? 'mp4' : 'webm';
  let note: string | undefined;

  if (settings.format === 'mp4' && actualFormat !== 'mp4') {
    const mp4Blob = await transcodeWebmToMp4(rawBlob, onProgress);
    if (mp4Blob) {
      rawBlob = mp4Blob;
      finalMime = 'video/mp4';
      actualFormat = 'mp4';
    } else {
      note =
        'Browser recorded WebM directly; FFmpeg MP4 transcode was unavailable offline, so high-quality WebM was exported.';
    }
  }

  const exportElapsedSec = (performance.now() - exportStartedAt) / 1000;
  onProgress(100, `Video ready in ${exportElapsedSec.toFixed(1)}s!`);

  return {
    blob: rawBlob,
    objectUrl: URL.createObjectURL(rawBlob),
    mimeType: finalMime,
    actualFormat,
    width,
    height,
    durationSec: totalDuration,
    exportElapsedSec,
    note,
  };
}

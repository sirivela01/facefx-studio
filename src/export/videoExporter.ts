import {
  AspectRatio,
  AudioTrack,
  ColorAdjustments,
  DEFAULT_COLOR_ADJUSTMENTS,
  EditorOverlay,
  ExportSettings,
  FrameConfig,
  MaskCustomization,
  NoiseRemovalConfig,
  VideoClip,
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
import { computeTransitionTransform, renderVisualEffectsOnCanvas } from '@/rendering/effectsRenderer';
import {
  getActiveMainClipAtTime,
  getCanvasDimensionsForAspect,
  getTotalTimelineDuration,
} from '@/video-editor/timelineUtils';
import { getBestSupportedRecorderMimeType } from '@/recording/videoRecorder';
import { getMaskById } from '@/masks/maskCatalog';
import { ThreeMaskStage } from '@/rendering/threeMaskStage';
import { faceLandmarkerService } from '@/face-tracking/faceLandmarkerService';
import { ExpressionSmoother } from '@/animations/expressionSmoother';
import { CanvasFrameStabilizer } from '@/camera/frameBuffer';

export interface ExportJobInput {
  settings: ExportSettings;
  aspectRatio: AspectRatio;
  clips: VideoClip[];
  audioTracks: AudioTrack[];
  activeMaskId: string | null;
  maskCustomization: MaskCustomization;
  activeFilterId: string | null;
  colorAdjustments: ColorAdjustments;
  frameConfig: FrameConfig;
  visualEffects: VisualEffectsState;
  overlays: EditorOverlay[];
  noiseRemoval: NoiseRemovalConfig;
  cleanedAudioUrl: string | null;
  muteOriginalVideoAudio: boolean;
  onProgress: (percent: number, stage: string) => void;
  abortSignal: AbortSignal;
}

export interface ExportJobResult {
  blob: Blob;
  objectUrl: string;
  mimeType: string;
  actualFormat: 'mp4' | 'webm';
  width: number;
  height: number;
  durationSec: number;
  note?: string;
}

const QUALITY_BITRATE: Record<ExportSettings['quality'], number> = {
  low: 2_500_000,
  medium: 6_000_000,
  high: 12_000_000,
  ultra: 22_000_000,
};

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
    setTimeout(finish, 450);
  });
}

async function transcodeWebmToMp4(
  webmBlob: Blob,
  onProgress: (pct: number, msg: string) => void
): Promise<Blob | null> {
  try {
    onProgress(86, 'Loading MP4 encoder (FFmpeg.wasm)...');
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const { fetchFile, toBlobURL } = await import('@ffmpeg/util');
    const ffmpeg = new FFmpeg();
    ffmpeg.on('progress', ({ progress }) => {
      const pct = 88 + Math.min(11, Math.round(progress * 11));
      onProgress(pct, 'Encoding MP4 container...');
    });

    const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
    });

    await ffmpeg.writeFile('input.webm', await fetchFile(webmBlob));
    await ffmpeg.exec([
      '-i',
      'input.webm',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '22',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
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

export async function exportEditedVideo(input: ExportJobInput): Promise<ExportJobResult> {
  const { settings, clips, audioTracks, abortSignal, onProgress } = input;
  if (clips.length === 0) {
    throw new Error('Add at least one video clip to the timeline before exporting.');
  }

  const { width, height } = getCanvasDimensionsForAspect(input.aspectRatio, settings.resolution);
  const totalDuration = Math.max(0.2, getTotalTimelineDuration(clips));
  const fps = settings.fps;

  onProgress(3, 'Preparing export canvas & media decoders...');

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D export canvas.');

  // Load HTMLVideoElement per unique clip source
  const videoMap = new Map<string, HTMLVideoElement>();
  for (const clip of clips) {
    if (!videoMap.has(clip.objectUrl)) {
      const v = document.createElement('video');
      v.src = clip.objectUrl;
      v.muted = true;
      v.playsInline = true;
      v.preload = 'auto';
      await new Promise<void>((resolve, reject) => {
        v.onloadeddata = () => resolve();
        v.onerror = () => reject(new Error(`Unable to decode clip: ${clip.name}`));
      });
      videoMap.set(clip.objectUrl, v);
    }
  }

  // Optional 3D Face Mask Stage if activeMaskId is selected and includeMasks is checked
  const activeMask = settings.includeMasks ? getMaskById(input.activeMaskId) : null;
  let maskStage: ThreeMaskStage | null = null;
  let smoother: ExpressionSmoother | null = null;
  if (activeMask) {
    try {
      onProgress(6, 'Initializing AI face tracking for mask compositing...');
      await faceLandmarkerService.init();
      maskStage = new ThreeMaskStage();
      smoother = new ExpressionSmoother();
    } catch {
      // Proceed without mask tracking if landmarker unavailable
    }
  }

  // Prepare synchronized AudioContext mix
  onProgress(10, 'Synchronizing audio tracks & cleaned voice...');
  const audioCtx = new AudioContext();
  const destNode = audioCtx.createMediaStreamDestination();
  const scheduledSources: AudioBufferSourceNode[] = [];

  const wantAnyAudio =
    settings.includeOriginalAudio || settings.includeCleanedAudio || settings.includeBackgroundMusic;

  if (wantAnyAudio) {
    let voiceBufferForDucking: AudioBuffer | null = null;
    // Original or AI-Cleaned Voice Audio
    if (!input.muteOriginalVideoAudio && (settings.includeCleanedAudio || settings.includeOriginalAudio)) {
      const useCleaned = settings.includeCleanedAudio && Boolean(input.cleanedAudioUrl);
      if (useCleaned && input.cleanedAudioUrl) {
        try {
          const res = await fetch(input.cleanedAudioUrl);
          const buf = await audioCtx.decodeAudioData(await res.arrayBuffer());
          voiceBufferForDucking = buf;
          const src = audioCtx.createBufferSource();
          src.buffer = buf;
          const g = audioCtx.createGain();
          g.gain.value = (input.noiseRemoval.voiceVolume / 100) * (input.noiseRemoval.originalAudioVolume / 100);
          src.connect(g).connect(destNode);
          scheduledSources.push(src);
        } catch {
          // ignore
        }
      } else if (settings.includeOriginalAudio) {
        // Decode first main clip audio
        const firstMain = clips.find((c) => c.layer === 0);
        if (firstMain && !firstMain.muted) {
          try {
            const res = await fetch(firstMain.objectUrl);
            const buf = await audioCtx.decodeAudioData(await res.arrayBuffer());
            voiceBufferForDucking = buf;
            const src = audioCtx.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = firstMain.speed;
            const g = audioCtx.createGain();
            g.gain.value = firstMain.volume * (input.noiseRemoval.originalAudioVolume / 100);
            src.connect(g).connect(destNode);
            scheduledSources.push(src);
          } catch {
            // Video clip might not have an audio track
          }
        }
      }
    }

    // Build automatic music ducking envelope from voice track when speech is present
    const shouldDuckMusic =
      input.noiseRemoval.autoDuckMusic !== false && voiceBufferForDucking !== null;
    const duckSteps: { timeSec: number; duckFactor: number }[] = [];
    if (shouldDuckMusic && voiceBufferForDucking) {
      const ch = voiceBufferForDucking.getChannelData(0);
      const sr = voiceBufferForDucking.sampleRate;
      const winSamples = Math.max(1, Math.floor(sr * 0.12));
      for (let off = 0; off < ch.length; off += winSamples) {
        let sumSq = 0;
        const end = Math.min(ch.length, off + winSamples);
        for (let i = off; i < end; i++) sumSq += ch[i] * ch[i];
        const rms = Math.sqrt(sumSq / Math.max(1, end - off));
        duckSteps.push({
          timeSec: off / sr,
          duckFactor: rms > 0.028 ? 0.36 : 1.0,
        });
      }
    }

    // Background Music / Voiceover / SFX tracks
    if (settings.includeBackgroundMusic) {
      for (const track of audioTracks) {
        if (track.muted) continue;
        try {
          const res = await fetch(track.objectUrl);
          const buf = await audioCtx.decodeAudioData(await res.arrayBuffer());
          const src = audioCtx.createBufferSource();
          src.buffer = buf;
          const g = audioCtx.createGain();
          const duckGain = audioCtx.createGain();
          duckGain.gain.value = 1.0;

          const baseVol =
            track.kind === 'music'
              ? track.volume * (input.noiseRemoval.musicVolume / 100)
              : track.volume;
          const startAt = audioCtx.currentTime + track.startTime;
          const clipTrimDur = Math.max(0.1, track.trimEnd - track.trimStart);
          const shouldLoop = track.kind === 'music' && track.loop !== false;
          const playDur = shouldLoop
            ? Math.max(0.2, totalDuration - track.startTime)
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
              if (step.timeSec < track.startTime || step.timeSec > track.startTime + playDur) continue;
              if (step.duckFactor !== lastFactor) {
                duckGain.gain.linearRampToValueAtTime(step.duckFactor, audioCtx.currentTime + step.timeSec);
                lastFactor = step.duckFactor;
              }
            }
          }

          src.connect(g).connect(duckGain).connect(destNode);
          src.start(startAt, track.trimStart, playDur);
          scheduledSources.push(src);
        } catch {
          // skip unreadable track
        }
      }
    }
  }

  // Start MediaRecorder on canvas stream + mixed audio stream
  const canvasStream = canvas.captureStream(fps);
  const streamTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  if (wantAnyAudio) {
    streamTracks.push(...destNode.stream.getAudioTracks());
  }
  const combinedStream = new MediaStream(streamTracks);

  const nativeMime = getBestSupportedRecorderMimeType(settings.format === 'mp4');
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
  // Start un-started direct buffers (like cleaned audio or original clip audio)
  for (const s of scheduledSources) {
    try {
      // Only start if not already scheduled with startTime
      s.start(audioCtx.currentTime);
    } catch {
      // already started
    }
  }

  recorder.start(200);
  onProgress(14, 'Rendering video frames, masks & effects...');

  const preset = settings.includeFilters ? getFilterPresetById(input.activeFilterId) : null;
  const effectiveAdj = settings.includeFilters
    ? mergeAdjustments(input.colorAdjustments, preset)
    : DEFAULT_COLOR_ADJUSTMENTS;
  const cssFilter = settings.includeFilters ? buildFilterCssString(effectiveAdj) : 'none';

  const frameIntervalMs = 1000 / fps;
  const startWall = performance.now();
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext('2d') ?? ctx;
  const clipStabilizers = new Map<string, CanvasFrameStabilizer>();

  // Real-time paced frame rendering ensures accurate MediaRecorder timestamps & audio sync
  let timelineSec = 0;
  try {
    while (timelineSec < totalDuration) {
      if (abortSignal.aborted) {
        recorder.stop();
        throw new Error('Export cancelled by user.');
      }

      const active = getActiveMainClipAtTime(clips, timelineSec);
      offCtx.save();
      offCtx.fillStyle = '#000000';
      offCtx.fillRect(0, 0, width, height);

      if (active) {
        const video = videoMap.get(active.clip.objectUrl);
        if (video) {
          await seekVideo(video, active.localTime);

          let stabilizer = clipStabilizers.get(active.clip.objectUrl);
          if (!stabilizer) {
            stabilizer = new CanvasFrameStabilizer();
            clipStabilizers.set(active.clip.objectUrl, stabilizer);
          }
          const vw = video.videoWidth || width;
          const vh = video.videoHeight || height;
          const validFrame = stabilizer.captureVideoFrame(video, vw, vh);

          if (validFrame) {
            // Transition transform
            const transDur = settings.includeTransitions ? active.clip.transitionDuration : 0;
            const transProgress =
              transDur > 0 && active.clipElapsed < transDur ? active.clipElapsed / transDur : 1;
            const tr = computeTransitionTransform(active.clip.transitionIn, transProgress, width, height);

            offCtx.save();
            offCtx.globalAlpha = active.clip.opacity * tr.alpha;
            offCtx.filter = tr.blurPx > 0 ? `${cssFilter === 'none' ? '' : cssFilter + ' '}blur(${tr.blurPx}px)` : cssFilter;

            // Camera shake effect
            let shakeX = 0;
            let shakeY = 0;
            if (settings.includeFilters && input.visualEffects.cameraShake.enabled) {
              const amp = (input.visualEffects.cameraShake.intensity / 100) * 14;
              shakeX = Math.sin(timelineSec * 33) * amp;
              shakeY = Math.cos(timelineSec * 29) * amp;
            }

            offCtx.translate(width / 2 + tr.translateX + shakeX, height / 2 + tr.translateY + shakeY);
            offCtx.rotate(((active.clip.rotate * Math.PI) / 180) + tr.rotateRad);
            offCtx.scale((active.clip.flipH ? -1 : 1) * tr.scale, tr.scale);

            const crop = active.clip.crop;
            const sx = crop.x * validFrame.width;
            const sy = crop.y * validFrame.height;
            const sw = Math.max(1, crop.width * validFrame.width);
            const sh = Math.max(1, crop.height * validFrame.height);

            const vidAspect = sw / sh;
            const outAspect = width / height;
            let drawW = width;
            let drawH = height;
            if (vidAspect > outAspect) {
              drawW = height * vidAspect;
            } else {
              drawH = width / vidAspect;
            }

            offCtx.drawImage(validFrame, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
            offCtx.restore();

            if (tr.flashAlpha > 0.01) {
              offCtx.fillStyle = `rgba(255,255,255,${tr.flashAlpha})`;
              offCtx.fillRect(0, 0, width, height);
            }

            // Optional live 3D Face Mask compositing onto exported video frames
            if (activeMask && maskStage && smoother) {
              const detected = faceLandmarkerService.detectVideoFrame(validFrame, timelineSec * 1000);
              const smoothed = detected.map((f) => smoother!.update(f, timelineSec * 1000));
              const maskCanvas = maskStage.renderMasks(
                activeMask,
                smoothed,
                input.maskCustomization,
                width,
                height,
                false,
                timelineSec
              );
              if (maskCanvas) {
                offCtx.drawImage(maskCanvas, 0, 0, width, height);
              }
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

      // Text & Stickers
      const filteredOverlays = input.overlays.filter((ov) => {
        const isTextKind = ov.kind === 'text' || ov.kind === 'subtitle' || ov.kind === 'timestamp' || ov.kind === 'watermark';
        return isTextKind ? settings.includeText : settings.includeStickers;
      });
      renderOverlaysOnCanvas(offCtx, width, height, filteredOverlays, timelineSec);

      offCtx.restore();

      if (offscreen !== canvas) {
        ctx.drawImage(offscreen, 0, 0, width, height);
      }

      const pct = 14 + Math.round((timelineSec / totalDuration) * 70);
      onProgress(Math.min(84, pct), `Rendering frame at ${timelineSec.toFixed(1)}s / ${totalDuration.toFixed(1)}s`);

      timelineSec += 1 / fps;
      const targetWall = startWall + timelineSec * 1000;
      const waitMs = Math.max(4, targetWall - performance.now());
      await new Promise((r) => setTimeout(r, Math.min(waitMs, frameIntervalMs + 25)));
    }
  } finally {
    if (recorder.state !== 'inactive') recorder.stop();
    scheduledSources.forEach((s) => {
      try {
        s.stop();
      } catch {
        // ignore
      }
    });
    canvasStream.getTracks().forEach((t) => t.stop());
    await audioCtx.close().catch(() => {});
    maskStage?.dispose();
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

  onProgress(100, 'Export complete!');
  const objectUrl = URL.createObjectURL(rawBlob);

  return {
    blob: rawBlob,
    objectUrl,
    mimeType: finalMime,
    actualFormat,
    width,
    height,
    durationSec: totalDuration,
    note,
  };
}

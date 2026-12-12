import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Download,
  Film,
  FlipHorizontal2,
  Image as ImageIcon,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  SwitchCamera,
  Trash2,
  Video,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import {
  DEFAULT_CAMERA_ENHANCE_CONFIG,
  DEFAULT_MICROPHONE_CONFIG,
  DEFAULT_VIRTUAL_BACKGROUND,
  VirtualBackgroundConfig,
} from '@/types/studio';
import { BackgroundStudioPanel } from '@/components/BackgroundStudioPanel';
import { drawMicrophoneOnCanvas } from '@/microphone/microphoneRenderer';
import {
  startCameraStream,
  stopMediaStream,
  captureCanvasPhoto,
} from '@/camera/cameraManager';
import { CanvasFrameStabilizer, isStreamVideoLive } from '@/camera/frameBuffer';
import { CameraQualityEnhancer } from '@/camera/cameraQualityEnhancer';
import { faceLandmarkerService } from '@/face-tracking/faceLandmarkerService';
import { ExpressionSmoother, SmoothedExpressionState } from '@/animations/expressionSmoother';
import { ThreeCharacterStage } from '@/characters/threeCharacterStage';
import { getCharacterById } from '@/characters/characterCatalog';
import {
  selfieSegmentationService,
  SegmentationMaskFrame,
} from '@/backgrounds/selfieSegmentationService';
import { VirtualBackgroundCompositor } from '@/backgrounds/backgroundCompositor';
import { CompositedVideoRecorder, RecordingResult, triggerBlobDownload } from '@/recording/videoRecorder';
import {
  buildFilterCssString,
  getFilterPresetById,
  mergeAdjustments,
  renderFilterOverlays,
} from '@/filters/filterPresets';
import { renderFrameOnCanvas } from '@/frames/frameRenderer';
import { cleanupClipResources } from '@/storage/indexedDb';

export const BackgroundStudioPage: React.FC = () => {
  const { project, updateProject, addRecordedClip, setNav, settings, showToast } = useStudio();

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const threeStageRef = useRef<ThreeCharacterStage | null>(null);
  const bgCompositorRef = useRef<VirtualBackgroundCompositor>(new VirtualBackgroundCompositor());
  const frameStabilizerRef = useRef<CanvasFrameStabilizer>(new CanvasFrameStabilizer());
  const cameraEnhancerRef = useRef<CameraQualityEnhancer>(new CameraQualityEnhancer());
  const smootherRef = useRef<ExpressionSmoother>(new ExpressionSmoother());
  const recorderRef = useRef<CompositedVideoRecorder>(new CompositedVideoRecorder());
  const rafRef = useRef<number>(0);
  const loopTokenRef = useRef<number>(0);
  const cameraStartingRef = useRef<boolean>(false);
  const cleanupTrackListenersRef = useRef<(() => void) | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraStreamState, setCameraStreamState] = useState<'inactive' | 'starting' | 'active' | 'interrupted'>('inactive');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [segStatus, setSegStatus] = useState('Idle');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mirrored, setMirrored] = useState(settings.mirrorCameraDefault);

  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsed, setRecElapsed] = useState(0);
  const [lastRecording, setLastRecording] = useState<RecordingResult | null>(null);
  const [lastRecordedClipId, setLastRecordedClipId] = useState<string | null>(null);
  const [savedToProject, setSavedToProject] = useState(false);

  const bgConfig: VirtualBackgroundConfig = project.backgroundConfig ?? DEFAULT_VIRTUAL_BACKGROUND;

  const projectRef = useRef(project);
  projectRef.current = project;
  const mirroredRef = useRef(mirrored);
  mirroredRef.current = mirrored;
  const recStateRef = useRef(recState);
  recStateRef.current = recState;

  const setBgConfig = (next: VirtualBackgroundConfig) => {
    updateProject((p) => ({ ...p, backgroundConfig: next }));
  };

  useEffect(() => {
    threeStageRef.current = new ThreeCharacterStage();
    return () => {
      loopTokenRef.current += 1;
      cancelAnimationFrame(rafRef.current);
      cleanupTrackListenersRef.current?.();
      cleanupTrackListenersRef.current = null;
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      frameStabilizerRef.current.reset();
      cameraEnhancerRef.current.dispose();
      threeStageRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (recState === 'idle') return;
    const id = setInterval(() => {
      setRecElapsed(recorderRef.current.getElapsedSeconds());
    }, 100);
    return () => clearInterval(id);
  }, [recState]);

  const stopCamera = useCallback(() => {
    loopTokenRef.current += 1;
    cancelAnimationFrame(rafRef.current);
    cleanupTrackListenersRef.current?.();
    cleanupTrackListenersRef.current = null;
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    frameStabilizerRef.current.reset();
    selfieSegmentationService.resetSmoothing();
    setCameraActive(false);
    setCameraStreamState('inactive');
    setSegStatus('Stopped');
  }, []);

  const startLoop = useCallback(() => {
    const myToken = ++loopTokenRef.current;
    cancelAnimationFrame(rafRef.current);
    let lastAiMs = 0;
    let cachedFaces: SmoothedExpressionState[] = [];
    let cachedSeg: SegmentationMaskFrame | null = null;
    let resumeAttemptAt = 0;

    const tick = (now: number) => {
      if (loopTokenRef.current !== myToken) return;
      try {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const stage = threeStageRef.current;
        const streamLive = isStreamVideoLive(streamRef.current);

        if (video && canvas && stage && streamLive) {
          if (video.paused && !video.ended && now - resumeAttemptAt > 500) {
            resumeAttemptAt = now;
            void video.play().catch(() => {});
          }

          const rawW = video.videoWidth;
          const rawH = video.videoHeight;
          if (rawW > 0 && rawH > 0) {
            const isRecording = recStateRef.current !== 'idle';
            const w = isRecording && canvas.width > 0 ? canvas.width : rawW;
            const h = isRecording && canvas.height > 0 ? canvas.height : rawH;

            const rawCaptured = frameStabilizerRef.current.captureVideoFrame(video, w, h);
            const curProj = projectRef.current;
            const curEnhance = curProj.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG;
            const stabilizedVideo = rawCaptured
              ? cameraEnhancerRef.current.enhanceFrame(rawCaptured, w, h, curEnhance, now)
              : null;
            const surface = stabilizedVideo
              ? frameStabilizerRef.current.getCompositeSurface(w, h)
              : null;

            if (stabilizedVideo && surface) {
              const { ctx } = surface;
              const curBg = curProj.backgroundConfig ?? DEFAULT_VIRTUAL_BACKGROUND;
              const isMirrored = mirroredRef.current;
              const timeSec = now / 1000;

              // Synchronized AI processing: detect face anchor first, then segment active frame cleanly
              const needSeg = curBg.enabled && curBg.mode !== 'none';
              const needFace = Boolean(curProj.activeCharacterId) || needSeg;
              if (needFace && now - lastAiMs >= (curProj.activeCharacterId ? 20 : 45)) {
                lastAiMs = now;
                const rawFaces = faceLandmarkerService.detectVideoFrame(stabilizedVideo, now);
                if (rawFaces.length > 0) {
                  cachedFaces = rawFaces.map((f) => smootherRef.current.update(f, now));
                } else {
                  cachedFaces = smootherRef.current.getAllWithOcclusionHold(now);
                }
              } else if (!needFace) {
                cachedFaces = [];
              }
              if (needSeg) {
                cachedSeg = selfieSegmentationService.segmentFrame(
                  stabilizedVideo,
                  now,
                  curBg.edgeFeather,
                  cachedFaces
                );
              } else {
                cachedSeg = null;
              }

              const preset = getFilterPresetById(curProj.activeFilterId);
              const effAdj = mergeAdjustments(curProj.colorAdjustments, preset);
              const cssFilter = buildFilterCssString(effAdj);

              const renderedBg = bgCompositorRef.current.render(
                ctx,
                stabilizedVideo,
                w,
                h,
                curBg,
                cachedSeg,
                cssFilter,
                isMirrored,
                1
              );

              if (!renderedBg) {
                ctx.save();
                ctx.filter = cssFilter;
                ctx.translate(w / 2, h / 2);
                ctx.scale(isMirrored ? -1 : 1, 1);
                ctx.drawImage(stabilizedVideo, -w / 2, -h / 2, w, h);
                ctx.restore();
              }

              const activeChar = getCharacterById(curProj.activeCharacterId);
              if (activeChar && cachedFaces.length > 0) {
                const charCanvas = stage.renderCharacters(
                  activeChar,
                  cachedFaces,
                  curProj.characterCustomization,
                  w,
                  h,
                  isMirrored,
                  timeSec
                );
                if (charCanvas) ctx.drawImage(charCanvas, 0, 0, w, h);
              }

              const curMic = curProj.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
              if (curMic.enabled) {
                drawMicrophoneOnCanvas(ctx, curMic, w, h, timeSec, cachedFaces[0] ?? null, isMirrored, 0.12, false);
              }

              renderFilterOverlays(ctx, w, h, effAdj, preset?.specialEffect, timeSec);
              renderFrameOnCanvas(ctx, w, h, curProj.frameConfig, timeSec);

              frameStabilizerRef.current.commitToDisplayCanvas(canvas, isRecording);
            }
          }
        }
      } catch (err) {
        console.warn('BG render warning:', err);
      }
      if (loopTokenRef.current === myToken) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const handleStartCamera = async (overrideFacing?: 'user' | 'environment') => {
    if (cameraStartingRef.current) return;
    cameraStartingRef.current = true;
    setCameraError(null);
    setCameraLoading(true);
    setCameraStreamState('starting');
    try {
      const stream = await startCameraStream({
        facingMode: overrideFacing ?? facingMode,
        width: 1920,
        height: 1080,
        fps: 30,
        withAudio: true,
      });

      cleanupTrackListenersRef.current?.();
      cleanupTrackListenersRef.current = null;
      const oldStream = streamRef.current;
      streamRef.current = stream;
      if (oldStream && oldStream !== stream) {
        stopMediaStream(oldStream);
      }

      const vTrack = stream.getVideoTracks()[0];
      const onEnded = () => {
        setCameraStreamState('interrupted');
        setSegStatus('Camera Signal Lost');
      };
      const onMute = () => setCameraStreamState('interrupted');
      const onUnmute = () => {
        setCameraStreamState('active');
        if (videoRef.current?.paused) void videoRef.current.play().catch(() => {});
      };
      if (vTrack) {
        vTrack.addEventListener('ended', onEnded);
        vTrack.addEventListener('mute', onMute);
        vTrack.addEventListener('unmute', onUnmute);
        cleanupTrackListenersRef.current = () => {
          vTrack.removeEventListener('ended', onEnded);
          vTrack.removeEventListener('mute', onMute);
          vTrack.removeEventListener('unmute', onUnmute);
        };
      }

      frameStabilizerRef.current.reset();
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setCameraStreamState(isStreamVideoLive(stream) ? 'active' : 'interrupted');
      smootherRef.current.reset();
      selfieSegmentationService.resetSmoothing();
      startLoop();

      setSegStatus('Loading AI Segmentation...');
      await Promise.all([
        selfieSegmentationService.init((m) => setSegStatus(m)),
        faceLandmarkerService.init(),
      ]);
      setSegStatus('AI Segmentation Active');
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Camera access denied or unavailable.'
      );
      if (!isStreamVideoLive(streamRef.current)) {
        setCameraActive(false);
        setCameraStreamState('inactive');
      } else {
        setCameraStreamState('active');
      }
    } finally {
      cameraStartingRef.current = false;
      setCameraLoading(false);
    }
  };

  const handleStartRecording = () => {
    if (!canvasRef.current || !cameraActive) return;
    setLastRecording(null);
    setLastRecordedClipId(null);
    setSavedToProject(false);
    try {
      recorderRef.current.start(canvasRef.current, streamRef.current, 30, 15_000_000, true);
      setRecState('recording');
      setRecElapsed(0);
      showToast('Recording started with AI Virtual Background');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to start recording');
    }
  };

  const handleDiscardActiveRecording = () => {
    recorderRef.current.cancel();
    setRecState('idle');
    setRecElapsed(0);
    setLastRecording(null);
    setLastRecordedClipId(null);
    setSavedToProject(false);
    showToast('Recording deleted');
  };

  const handleStopRecording = async () => {
    try {
      const res = await recorderRef.current.stop();
      setRecState('idle');
      setLastRecording(res);
      try {
        const clip = await addRecordedClip(res.blob, res.durationSec, project.activeCharacterId, false);
        setLastRecordedClipId(clip.id);
        setSavedToProject(true);
        showToast('Recording saved to project! Ready to edit or download.');
      } catch {
        showToast('Recording complete! Click Download to save to your device.');
      }
    } catch (err) {
      setRecState('idle');
      showToast(err instanceof Error ? err.message : 'Recording failed');
    }
  };

  const handleDeleteRecordedVideo = async () => {
    const targetId = lastRecordedClipId ?? project.clips[project.clips.length - 1]?.id ?? null;
    const targetClip = targetId ? project.clips.find((c) => c.id === targetId) : null;

    await cleanupClipResources(
      targetClip?.mediaKey,
      lastRecording?.objectUrl,
      targetClip?.objectUrl
    );
    if (targetClip) {
      updateProject((p) => ({
        ...p,
        clips: p.clips.filter((c) => c.id !== targetClip.id),
      }));
    }

    setLastRecording(null);
    setLastRecordedClipId(null);
    setSavedToProject(false);
    showToast('Video deleted');
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = Math.floor(sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <ImageIcon className="w-6 h-6 text-cyan-400" />
            AI Virtual Background Studio
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Real-time MediaPipe Selfie Segmentation • Switch curated Space, Royal Palace, Neon, Forest, Studio &amp; custom backgrounds before or during recording.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!cameraActive ? (
            <button
              onClick={() => handleStartCamera()}
              disabled={cameraLoading}
              className="px-5 py-2.5 rounded-xl neon-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shadow-neon"
            >
              <Camera className="w-4 h-4" />
              {cameraLoading ? 'Starting...' : 'Start Camera'}
            </button>
          ) : (
            <button
              onClick={stopCamera}
              className="px-4 py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-200 text-sm font-semibold flex items-center gap-2"
            >
              <CameraOff className="w-4 h-4" />
              Stop Camera
            </button>
          )}

          <button
            onClick={() => {
              const next = facingMode === 'user' ? 'environment' : 'user';
              setFacingMode(next);
              setMirrored(next === 'user');
              if (cameraActive) handleStartCamera(next);
            }}
            className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium flex items-center gap-1.5"
          >
            <SwitchCamera className="w-4 h-4 text-cyan-400" />
            {facingMode === 'user' ? 'Front' : 'Rear'}
          </button>

          <button
            onClick={() => setMirrored((m) => !m)}
            className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
              mirrored ? 'bg-violet-500/20 border-violet-400/40 text-violet-200' : 'bg-white/5 border-white/10 text-zinc-300'
            }`}
          >
            <FlipHorizontal2 className="w-4 h-4" /> Mirror
          </button>
        </div>
      </div>

      {/* Large Live Preview + Optional Recording Output */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={`${lastRecording ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-3`}>
          <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-[#05050a] aspect-video flex items-center justify-center shadow-2xl">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              style={{ opacity: cameraActive ? 0.02 : 0, zIndex: 0 }}
            />
            <canvas
              ref={canvasRef}
              className={`relative z-10 w-full h-full object-contain ${cameraActive ? 'block' : 'hidden'}`}
            />

            {!cameraActive && (
              <div className="relative z-20 text-center p-8 max-w-md space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-zinc-300">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      cameraStreamState === 'starting' ? 'bg-amber-400' : 'bg-zinc-500'
                    }`}
                  />
                  <span>
                    {cameraStreamState === 'starting' ? 'Camera Starting...' : 'Camera Inactive'}
                  </span>
                </div>
                <div className="w-16 h-16 rounded-2xl neon-gradient-btn mx-auto flex items-center justify-center shadow-neon">
                  <ImageIcon className="w-8 h-8 text-white" />
                </div>
                <h2 className="font-display text-xl font-bold text-white">
                  Instant AI Background Replacement
                </h2>
                <p className="text-sm text-zinc-400">
                  Start your camera and choose any studio, nature, cinematic, solid, or custom uploaded background below.
                </p>
                {cameraError && (
                  <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200">
                    {cameraError}
                  </div>
                )}
                <button
                  onClick={() => handleStartCamera()}
                  className="px-6 py-3 rounded-2xl neon-gradient-btn text-white font-semibold text-sm shadow-neon inline-flex items-center gap-2"
                >
                  <Camera className="w-4 h-4" /> Start Camera
                </button>
              </div>
            )}

            {cameraActive && (
              <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    data-testid="bg-camera-status-indicator"
                    className="px-3 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-xs flex items-center gap-2"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        cameraStreamState === 'active'
                          ? 'bg-emerald-400'
                          : cameraStreamState === 'interrupted'
                            ? 'bg-red-400'
                            : 'bg-amber-400'
                      }`}
                    />
                    <span className="text-white font-semibold">
                      {cameraStreamState === 'active' ? 'Camera Active' : 'Camera Signal Interrupted'}
                    </span>
                  </div>
                  <div className="px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/10 text-xs flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-cyan-400" />
                    <span className="text-zinc-200 font-medium">{segStatus}</span>
                  </div>
                </div>
                {recState !== 'idle' && (
                  <div className="px-3.5 py-1.5 rounded-full bg-red-600/85 text-white text-xs font-mono font-bold flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-white" />
                    {recState === 'paused' ? 'PAUSED' : 'REC'} {formatTimer(recElapsed)}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Recording Controls */}
          <div className="glass-panel rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-zinc-400">
              {bgConfig.enabled && bgConfig.mode !== 'none'
                ? 'Active background will be embedded directly into your recording.'
                : 'Select a background below to replace your surroundings in real time.'}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (canvasRef.current && cameraActive) {
                    captureCanvasPhoto(canvasRef.current, `facefx-bg-${Date.now()}.png`);
                    showToast('Photo captured with background!');
                  }
                }}
                disabled={!cameraActive}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Camera className="w-4 h-4 text-cyan-400" /> Photo
              </button>

              {recState === 'idle' ? (
                <>
                  <button
                    onClick={handleStartRecording}
                    disabled={!cameraActive}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg"
                  >
                    <Video className="w-4 h-4" /> Start Recording
                  </button>
                  {(lastRecording || project.clips.length > 0) && (
                    <button
                      onClick={() => void handleDeleteRecordedVideo()}
                      className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Video
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    onClick={() => {
                      if (recState === 'recording') {
                        recorderRef.current.pause();
                        setRecState('paused');
                      } else {
                        recorderRef.current.resume();
                        setRecState('recording');
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    {recState === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    {recState === 'paused' ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    onClick={handleStopRecording}
                    className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" /> Stop ({formatTimer(recElapsed)})
                  </button>
                  <button
                    onClick={handleDiscardActiveRecording}
                    className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Video
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {lastRecording && (
          <div className="lg:col-span-4 glass-panel rounded-2xl p-4 space-y-3 border border-emerald-500/30">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm text-emerald-300 flex items-center gap-1.5">
                <Film className="w-4 h-4" /> Recorded ({lastRecording.durationSec.toFixed(1)}s)
              </span>
              <button
                onClick={() => setLastRecording(null)}
                className="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retake
              </button>
            </div>
            <video src={lastRecording.objectUrl} controls playsInline className="w-full rounded-xl bg-black aspect-video" />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={async () => {
                  if (!savedToProject) {
                    await addRecordedClip(lastRecording.blob, lastRecording.durationSec, project.activeCharacterId, true);
                    setSavedToProject(true);
                  } else {
                    setNav('editor');
                  }
                }}
                className="py-2.5 rounded-xl neon-gradient-btn text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" /> Edit in Studio
              </button>
              <button
                onClick={() => {
                  const ext = lastRecording.mimeType.includes('mp4') ? 'mp4' : 'webm';
                  triggerBlobDownload(lastRecording.blob, `facefx-bg-${Date.now()}.${ext}`);
                  showToast('Saving recorded video to Downloads...');
                }}
                className="py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" /> Download
              </button>
              <button
                onClick={() => void handleDeleteRecordedVideo()}
                className="col-span-2 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Video
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Background Library & Advanced Controls */}
      <BackgroundStudioPanel config={bgConfig} onChange={setBgConfig} />
    </div>
  );
};

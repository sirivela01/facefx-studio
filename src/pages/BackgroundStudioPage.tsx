import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Download,
  Film,
  FlipHorizontal2,
  Image as ImageIcon,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  SwitchCamera,
  Video,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import { DEFAULT_VIRTUAL_BACKGROUND, VirtualBackgroundConfig } from '@/types/studio';
import { BackgroundStudioPanel } from '@/components/BackgroundStudioPanel';
import {
  startCameraStream,
  stopMediaStream,
  captureCanvasPhoto,
} from '@/camera/cameraManager';
import { faceLandmarkerService } from '@/face-tracking/faceLandmarkerService';
import { ExpressionSmoother, SmoothedExpressionState } from '@/animations/expressionSmoother';
import { ThreeMaskStage } from '@/rendering/threeMaskStage';
import { getMaskById } from '@/masks/maskCatalog';
import {
  selfieSegmentationService,
  SegmentationMaskFrame,
} from '@/backgrounds/selfieSegmentationService';
import { VirtualBackgroundCompositor } from '@/backgrounds/backgroundCompositor';
import { CompositedVideoRecorder, RecordingResult, triggerBlobDownload } from '@/recording/videoRecorder';
import { LiveMusicMixer, generateBuiltInAudioTrack } from '@/audio/audioStudioEngine';
import { LiveMusicDrawer, SelectedLiveMusic } from '@/components/LiveMusicDrawer';
import {
  buildFilterCssString,
  getFilterPresetById,
  mergeAdjustments,
  renderFilterOverlays,
} from '@/filters/filterPresets';
import { renderFrameOnCanvas } from '@/frames/frameRenderer';

export const BackgroundStudioPage: React.FC = () => {
  const { project, updateProject, addRecordedClip, setNav, settings, showToast } = useStudio();

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const threeStageRef = useRef<ThreeMaskStage | null>(null);
  const bgCompositorRef = useRef<VirtualBackgroundCompositor>(new VirtualBackgroundCompositor());
  const smootherRef = useRef<ExpressionSmoother>(new ExpressionSmoother());
  const recorderRef = useRef<CompositedVideoRecorder>(new CompositedVideoRecorder());
  const liveMusicMixerRef = useRef<LiveMusicMixer>(new LiveMusicMixer());
  const rafRef = useRef<number>(0);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [segStatus, setSegStatus] = useState('Idle');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mirrored, setMirrored] = useState(settings.mirrorCameraDefault);

  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsed, setRecElapsed] = useState(0);
  const [lastRecording, setLastRecording] = useState<RecordingResult | null>(null);
  const [savedToProject, setSavedToProject] = useState(false);
  const [showMusicDrawer, setShowMusicDrawer] = useState(false);
  const [selectedLiveMusic, setSelectedLiveMusic] = useState<SelectedLiveMusic | null>(null);
  const [liveMusicVolume, setLiveMusicVolume] = useState(0.35);
  const [liveMicVolume, setLiveMicVolume] = useState(1.0);
  const [liveAutoDuck, setLiveAutoDuck] = useState(true);
  const [liveMusicMonitor, setLiveMusicMonitor] = useState(false);

  const bgConfig: VirtualBackgroundConfig = project.backgroundConfig ?? DEFAULT_VIRTUAL_BACKGROUND;

  const projectRef = useRef(project);
  projectRef.current = project;
  const mirroredRef = useRef(mirrored);
  mirroredRef.current = mirrored;

  const setBgConfig = (next: VirtualBackgroundConfig) => {
    updateProject((p) => ({ ...p, backgroundConfig: next }));
  };

  useEffect(() => {
    threeStageRef.current = new ThreeMaskStage();
    return () => {
      cancelAnimationFrame(rafRef.current);
      liveMusicMixerRef.current.stop();
      stopMediaStream(streamRef.current);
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
    cancelAnimationFrame(rafRef.current);
    liveMusicMixerRef.current.stop();
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    selfieSegmentationService.resetSmoothing();
    setCameraActive(false);
    setSegStatus('Stopped');
  }, []);

  const startLoop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    let lastAiMs = 0;
    let cachedFaces: SmoothedExpressionState[] = [];
    let cachedSeg: SegmentationMaskFrame | null = null;

    const tick = (now: number) => {
      try {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const stage = threeStageRef.current;
        if (video && canvas && stage && video.readyState >= 2 && video.videoWidth > 0) {
          const w = video.videoWidth;
          const h = video.videoHeight;
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const curProj = projectRef.current;
            const curBg = curProj.backgroundConfig ?? DEFAULT_VIRTUAL_BACKGROUND;
            const isMirrored = mirroredRef.current;
            const timeSec = now / 1000;

            // Interleaved AI scheduler: never block one frame with both segmentation & face landmarker
            const needSeg = curBg.enabled && curBg.mode !== 'none';
            const needFace = Boolean(curProj.activeMaskId);
            if (now - lastAiMs >= 20) {
              lastAiMs = now;
              const runSegThisTick = needSeg && (!needFace || ((Math.floor(now / 20) & 1) === 0));
              if (runSegThisTick) {
                cachedSeg = selfieSegmentationService.segmentFrame(video, now, curBg.edgeFeather);
              } else if (!needSeg) {
                cachedSeg = null;
              }

              if (!runSegThisTick && needFace) {
                const rawFaces = faceLandmarkerService.detectVideoFrame(video, now);
                if (rawFaces.length > 0) {
                  cachedFaces = rawFaces.map((f) => smootherRef.current.update(f, now));
                } else {
                  const held = smootherRef.current.getWithOcclusionHold(0, now);
                  cachedFaces = held ? [held] : [];
                }
              } else if (!needFace) {
                cachedFaces = [];
              }
            }

            const preset = getFilterPresetById(curProj.activeFilterId);
            const effAdj = mergeAdjustments(curProj.colorAdjustments, preset);
            const cssFilter = buildFilterCssString(effAdj);

            const renderedBg = bgCompositorRef.current.render(
              ctx,
              video,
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
              ctx.drawImage(video, -w / 2, -h / 2, w, h);
              ctx.restore();
            }

            const activeMask = getMaskById(curProj.activeMaskId);
            if (activeMask && cachedFaces.length > 0) {
              const maskCanvas = stage.renderMasks(
                activeMask,
                cachedFaces,
                curProj.maskCustomization,
                w,
                h,
                isMirrored,
                timeSec
              );
              if (maskCanvas) ctx.drawImage(maskCanvas, 0, 0, w, h);
            }

            renderFilterOverlays(ctx, w, h, effAdj, preset?.specialEffect, timeSec);
            renderFrameOnCanvas(ctx, w, h, curProj.frameConfig, timeSec);
          }
        }
      } catch (err) {
        console.warn('BG render warning:', err);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const handleStartCamera = async (overrideFacing?: 'user' | 'environment') => {
    setCameraError(null);
    setCameraLoading(true);
    try {
      stopMediaStream(streamRef.current);
      const stream = await startCameraStream({
        facingMode: overrideFacing ?? facingMode,
        width: 1280,
        height: 720,
        fps: 30,
        withAudio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      smootherRef.current.reset();
      selfieSegmentationService.resetSmoothing();
      startLoop();

      setSegStatus('Loading AI Segmentation...');
      await Promise.all([
        selfieSegmentationService.init((m) => setSegStatus(m)),
        project.activeMaskId ? faceLandmarkerService.init() : Promise.resolve(null),
      ]);
      setSegStatus('AI Segmentation Active');
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Camera access denied or unavailable.'
      );
      setCameraActive(false);
    } finally {
      setCameraLoading(false);
    }
  };

  const handleStartRecording = async () => {
    if (!canvasRef.current || !cameraActive) return;
    setLastRecording(null);
    setSavedToProject(false);
    try {
      let audioStreamForRecorder: MediaStream | null = streamRef.current;
      if (selectedLiveMusic) {
        const musicUrl =
          selectedLiveMusic.customUrl ?? (await generateBuiltInAudioTrack(selectedLiveMusic.id)).url;
        audioStreamForRecorder = await liveMusicMixerRef.current.createMixedStream(
          streamRef.current,
          musicUrl,
          liveMusicVolume,
          liveMusicMonitor,
          liveMicVolume,
          liveAutoDuck
        );
      }
      recorderRef.current.start(canvasRef.current, audioStreamForRecorder, 30, 10_000_000);
      setRecState('recording');
      setRecElapsed(0);
      showToast(
        selectedLiveMusic
          ? `Recording started with "${selectedLiveMusic.name}" music`
          : 'Recording started with AI Virtual Background'
      );
    } catch (err) {
      liveMusicMixerRef.current.stop();
      showToast(err instanceof Error ? err.message : 'Failed to start recording');
    }
  };

  const handleStopRecording = async () => {
    try {
      const res = await recorderRef.current.stop();
      liveMusicMixerRef.current.stop();
      setRecState('idle');
      setLastRecording(res);
      try {
        await addRecordedClip(res.blob, res.durationSec, project.activeMaskId, false);
        setSavedToProject(true);
        showToast('Recording saved to project! Ready to edit or download.');
      } catch {
        showToast('Recording complete! Click Download to save to your device.');
      }
    } catch (err) {
      liveMusicMixerRef.current.stop();
      setRecState('idle');
      showToast(err instanceof Error ? err.message : 'Recording failed');
    }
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
            Real-time MediaPipe Selfie Segmentation • Switch 50+ studios, cinematic, nature &amp; custom backgrounds before or during recording.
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

          <button
            onClick={() => setShowMusicDrawer(true)}
            className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
              selectedLiveMusic
                ? 'bg-pink-500/20 border-pink-400/40 text-pink-200'
                : 'bg-white/5 border-white/10 text-zinc-300'
            }`}
          >
            <Music className="w-4 h-4" />
            {selectedLiveMusic ? selectedLiveMusic.name : 'Add Music'}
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
              style={{ position: 'absolute', width: 2, height: 2, opacity: 0.001, pointerEvents: 'none' }}
            />
            <canvas
              ref={canvasRef}
              className={`w-full h-full object-contain ${cameraActive ? 'block' : 'hidden'}`}
            />

            {!cameraActive && (
              <div className="text-center p-8 max-w-md space-y-4">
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
              <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between pointer-events-none">
                <div className="px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/10 text-xs flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                  <span className="text-zinc-200 font-medium">{segStatus}</span>
                </div>
                {recState !== 'idle' && (
                  <div className="px-3.5 py-1.5 rounded-full bg-red-600/85 text-white text-xs font-mono font-bold flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full bg-white ${recState === 'recording' ? 'animate-ping' : ''}`} />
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
                <button
                  onClick={handleStartRecording}
                  disabled={!cameraActive}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg"
                >
                  <Video className="w-4 h-4" /> Start Recording
                </button>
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
                    await addRecordedClip(lastRecording.blob, lastRecording.durationSec, project.activeMaskId, true);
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
            </div>
          </div>
        )}
      </div>

      {/* Background Library & Advanced Controls */}
      <BackgroundStudioPanel config={bgConfig} onChange={setBgConfig} />

      <LiveMusicDrawer
        open={showMusicDrawer}
        onClose={() => setShowMusicDrawer(false)}
        selectedMusic={selectedLiveMusic}
        onSelectMusic={setSelectedLiveMusic}
        volume={liveMusicVolume}
        onVolumeChange={(v) => {
          setLiveMusicVolume(v);
          liveMusicMixerRef.current.setVolume(v);
        }}
        micVolume={liveMicVolume}
        onMicVolumeChange={(v) => {
          setLiveMicVolume(v);
          liveMusicMixerRef.current.setMicVolume(v);
        }}
        autoDuck={liveAutoDuck}
        onToggleAutoDuck={() => {
          setLiveAutoDuck((prev) => {
            const next = !prev;
            liveMusicMixerRef.current.setAutoDuck(next);
            return next;
          });
        }}
        monitorSpeakers={liveMusicMonitor}
        onToggleMonitor={() => {
          setLiveMusicMonitor((prev) => {
            const next = !prev;
            liveMusicMixerRef.current.setMonitor(next);
            return next;
          });
        }}
      />
    </div>
  );
};

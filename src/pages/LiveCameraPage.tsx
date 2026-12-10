import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  Film,
  FlipHorizontal2,
  Image as ImageIcon,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  SwitchCamera,
  Trash2,
  Video,
  X,
  ZoomIn,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import { MASK_CATALOG, getMaskById } from '@/masks/maskCatalog';
import { MaskThumbnailImage } from '@/components/MaskThumbnailImage';
import {
  AspectRatio,
  CameraEnhanceConfig,
  ColorAdjustments,
  DEFAULT_CAMERA_ENHANCE_CONFIG,
  DEFAULT_COLOR_ADJUSTMENTS,
  DEFAULT_COVER_DESIGN_CONFIG,
  DEFAULT_MICROPHONE_CONFIG,
  DEFAULT_VIRTUAL_BACKGROUND,
} from '@/types/studio';
import { MaskCustomizationPanel } from '@/components/MaskCustomizationPanel';
import { BackgroundStudioPanel } from '@/components/BackgroundStudioPanel';
import { MicrophoneStudioPanel } from '@/components/MicrophoneStudioPanel';
import { MicrophoneAudioEngine } from '@/microphone/microphoneAudioEngine';
import {
  applyArticulatedMicDrag,
  drawMicrophoneOnCanvas,
  hitTestMicrophoneGizmo,
  MicGizmoHit,
  resolveMicrophoneTransform,
} from '@/microphone/microphoneRenderer';
import {
  selfieSegmentationService,
  SegmentationMaskFrame,
} from '@/backgrounds/selfieSegmentationService';
import { VirtualBackgroundCompositor } from '@/backgrounds/backgroundCompositor';
import {
  applyHardwareZoomIfSupported,
  CameraTrackDiagnostics,
  captureCanvasPhoto,
  enumerateMediaDevices,
  getCameraTrackDiagnostics,
  MediaDeviceLists,
  optimizeCameraVideoTrack,
  startCameraStream,
  stopMediaStream,
} from '@/camera/cameraManager';
import { CanvasFrameStabilizer, isStreamVideoLive } from '@/camera/frameBuffer';
import { CameraQualityEnhancer } from '@/camera/cameraQualityEnhancer';
import { faceLandmarkerService, MouthCalibrationStatus } from '@/face-tracking/faceLandmarkerService';
import { ExpressionSmoother, SmoothedExpressionState } from '@/animations/expressionSmoother';
import { ThreeMaskStage } from '@/rendering/threeMaskStage';
import { drawTrackingDebugOverlay } from '@/rendering/trackingDebugOverlay';
import { CompositedVideoRecorder, RecordingResult, triggerBlobDownload } from '@/recording/videoRecorder';
import {
  FILTER_PRESETS,
  buildFilterCssString,
  getFilterPresetById,
  mergeAdjustments,
  renderFilterOverlays,
} from '@/filters/filterPresets';
import { renderFrameOnCanvas } from '@/frames/frameRenderer';
import { getCanvasDimensionsForAspect } from '@/video-editor/timelineUtils';
import { cleanupClipResources } from '@/storage/indexedDb';
import { NavSection } from '@/types/studio';

const RESOLUTION_MAP = {
  '480p': { width: 854, height: 480 },
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  '4k': { width: 3840, height: 2160 },
};

const REC_ASPECT_RATIOS: { id: AspectRatio; label: string }[] = [
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16 Reels' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
];

const REC_BITRATE_MAP: Record<'480p' | '720p' | '1080p' | '4k', number> = {
  '480p': 5_000_000,
  '720p': 10_000_000,
  '1080p': 15_000_000,
  '4k': 26_000_000,
};

interface LiveCameraPageProps {
  isActiveView?: boolean;
  currentNav?: NavSection;
}

export const LiveCameraPage: React.FC<LiveCameraPageProps> = ({
  isActiveView = true,
  currentNav = 'camera',
}) => {
  const { project, updateProject, addRecordedClip, setNav, settings, showToast } = useStudio();

  const [hasActivatedCameraTab, setHasActivatedCameraTab] = useState(isActiveView);
  const [pipCollapsed, setPipCollapsed] = useState(false);

  useEffect(() => {
    if (isActiveView) {
      setHasActivatedCameraTab(true);
    }
  }, [isActiveView]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const threeStageRef = useRef<ThreeMaskStage | null>(null);
  const bgCompositorRef = useRef<VirtualBackgroundCompositor>(new VirtualBackgroundCompositor());
  const frameStabilizerRef = useRef<CanvasFrameStabilizer>(new CanvasFrameStabilizer());
  const cameraEnhancerRef = useRef<CameraQualityEnhancer>(new CameraQualityEnhancer());
  const segInitTriggeredRef = useRef(false);
  const smootherRef = useRef<ExpressionSmoother>(new ExpressionSmoother());
  const recorderRef = useRef<CompositedVideoRecorder>(new CompositedVideoRecorder());
  const micAudioEngineRef = useRef<MicrophoneAudioEngine>(new MicrophoneAudioEngine());
  const micDragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const micDragModeRef = useRef<MicGizmoHit>(null);
  const draggingMicRef = useRef(false);
  const rafRef = useRef<number>(0);
  const loopTokenRef = useRef<number>(0);
  const cameraStartingRef = useRef<boolean>(false);
  const cleanupTrackListenersRef = useRef<(() => void) | null>(null);
  const debugMockRafRef = useRef<number>(0);
  const debugMockObjectUrlRef = useRef<string | null>(null);
  const debugPoseRef = useRef<{ rollDeg: number; scale: number; shiftX: number; shiftY: number }>({
    rollDeg: 0,
    scale: 1,
    shiftX: 0,
    shiftY: 0,
  });

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraStreamState, setCameraStreamState] = useState<'inactive' | 'starting' | 'active' | 'interrupted'>('inactive');
  const [streamResolution, setStreamResolution] = useState<{ width: number; height: number } | null>(null);
  const [cameraDiag, setCameraDiag] = useState<CameraTrackDiagnostics | null>(null);
  const [trackerStatus, setTrackerStatus] = useState<string>('Idle');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [devices, setDevices] = useState<MediaDeviceLists>({ cameras: [], microphones: [] });
  const [selectedCameraId, setSelectedCameraId] = useState<string>(settings.preferredCameraId);
  const [selectedMicId, setSelectedMicId] = useState<string>(settings.preferredMicId);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mirrored, setMirrored] = useState<boolean>(settings.mirrorCameraDefault);
  const [zoom, setZoom] = useState<number>(1);

  const [recResolution, setRecResolution] = useState<'480p' | '720p' | '1080p' | '4k'>(settings.defaultResolution);
  const [recFps, setRecFps] = useState<24 | 30 | 60>(settings.defaultFps);
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsed, setRecElapsed] = useState<number>(0);
  const [lastRecording, setLastRecording] = useState<RecordingResult | null>(null);
  const [lastRecordedClipId, setLastRecordedClipId] = useState<string | null>(null);
  const [savedToProject, setSavedToProject] = useState(false);

  const [showCustomize, setShowCustomize] = useState(false);
  const [showBgStudio, setShowBgStudio] = useState(false);
  const [showMicStudio, setShowMicStudio] = useState(false);
  const [showEffects, setShowEffects] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(true);
  const [showTrackingDebug, setShowTrackingDebug] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micTesting, setMicTesting] = useState(false);
  const [micMonitoring, setMicMonitoring] = useState(false);
  const [draggingMic, setDraggingMic] = useState(false);
  draggingMicRef.current = draggingMic;
  const [telemetry, setTelemetry] = useState<{
    faces: number;
    faceState: SmoothedExpressionState | null;
    mouthCalib: MouthCalibrationStatus;
  }>({
    faces: 0,
    faceState: null,
    mouthCalib: { active: false, progress: 0, total: 15, calibrated: false },
  });
  const wasCalibratingRef = useRef(false);

  // Keep latest state in refs for smooth 60fps animation loop without restarting loop
  const projectRef = useRef(project);
  projectRef.current = project;
  const mirroredRef = useRef(mirrored);
  mirroredRef.current = mirrored;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const recStateRef = useRef(recState);
  recStateRef.current = recState;
  const recResolutionRef = useRef(recResolution);
  recResolutionRef.current = recResolution;
  const showTrackingDebugRef = useRef(showTrackingDebug);
  showTrackingDebugRef.current = showTrackingDebug;
  const showMicStudioRef = useRef(showMicStudio);
  showMicStudioRef.current = showMicStudio;

  const stopCamera = useCallback(() => {
    loopTokenRef.current += 1;
    cancelAnimationFrame(rafRef.current);
    cancelAnimationFrame(debugMockRafRef.current);
    if (debugMockObjectUrlRef.current) {
      URL.revokeObjectURL(debugMockObjectUrlRef.current);
      debugMockObjectUrlRef.current = null;
    }
    cleanupTrackListenersRef.current?.();
    cleanupTrackListenersRef.current = null;
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    micAudioEngineRef.current.stop();
    setMicTesting(false);
    setMicMonitoring(false);
    setMicLevel(0);
    if (videoRef.current) videoRef.current.srcObject = null;
    frameStabilizerRef.current.reset();
    setCameraActive(false);
    setCameraStreamState('inactive');
    setStreamResolution(null);
    setTrackerStatus('Stopped');
    setTelemetry({
      faces: 0,
      faceState: null,
      mouthCalib: faceLandmarkerService.getCalibrationStatus(),
    });
  }, []);

  useEffect(() => {
    threeStageRef.current = new ThreeMaskStage();
    return () => {
      loopTokenRef.current += 1;
      cancelAnimationFrame(rafRef.current);
      cancelAnimationFrame(debugMockRafRef.current);
      if (debugMockObjectUrlRef.current) {
        URL.revokeObjectURL(debugMockObjectUrlRef.current);
        debugMockObjectUrlRef.current = null;
      }
      cleanupTrackListenersRef.current?.();
      cleanupTrackListenersRef.current = null;
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      frameStabilizerRef.current.reset();
      cameraEnhancerRef.current.dispose();
      threeStageRef.current?.dispose();
      micAudioEngineRef.current.dispose();
    };
  }, []);

  // Keep MicrophoneAudioEngine volume/mute/DSP constraints synced live
  const activeMicConfig = project.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
  useEffect(() => {
    micAudioEngineRef.current.setVolumeAndMute(activeMicConfig.volume, activeMicConfig.audioMuted);
  }, [activeMicConfig.volume, activeMicConfig.audioMuted]);

  useEffect(() => {
    void micAudioEngineRef.current.applyConstraintsToCurrentTrack({
      deviceId: selectedMicId || undefined,
      noiseSuppression: activeMicConfig.noiseSuppression,
      echoCancellation: activeMicConfig.echoCancellation,
      autoGainControl: activeMicConfig.autoGainControl,
    });
  }, [
    selectedMicId,
    activeMicConfig.noiseSuppression,
    activeMicConfig.echoCancellation,
    activeMicConfig.autoGainControl,
  ]);

  // Poll mic level even when camera is off during standalone Mic Test
  useEffect(() => {
    if (!micTesting || cameraActive) return;
    const id = setInterval(() => {
      setMicLevel(micAudioEngineRef.current.getLevel());
    }, 65);
    return () => clearInterval(id);
  }, [micTesting, cameraActive]);

  // Recording timer poll
  useEffect(() => {
    if (recState === 'idle') return;
    const id = setInterval(() => {
      setRecElapsed(recorderRef.current.getElapsedSeconds());
    }, 100);
    return () => clearInterval(id);
  }, [recState]);

  const startRenderLoop = useCallback(() => {
    const myToken = ++loopTokenRef.current;
    cancelAnimationFrame(rafRef.current);
    let lastTelemetryPush = 0;
    let lastDetectMs = 0;
    let cachedFaces: SmoothedExpressionState[] = [];
    let cachedSegMask: SegmentationMaskFrame | null = null;
    let lastRawCount = 0;
    let lastReportedResKey = '';
    let resumeAttemptAt = 0;
    let prevTickMs = performance.now();
    let smoothFps = 30;

    const tick = (now: number) => {
      if (loopTokenRef.current !== myToken) return;
      const dtMs = Math.max(1, now - prevTickMs);
      prevTickMs = now;
      smoothFps = smoothFps * 0.9 + Math.min(120, 1000 / dtMs) * 0.1;

      try {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const stage = threeStageRef.current;
        const streamLive = isStreamVideoLive(streamRef.current);

        if (video && canvas && stage && streamLive) {
          // Recover silently if browser paused live stream video element
          if (video.paused && !video.ended && now - resumeAttemptAt > 500) {
            resumeAttemptAt = now;
            void video.play().catch(() => {});
          }

          const rawW = video.videoWidth;
          const rawH = video.videoHeight;
          if (rawW > 0 && rawH > 0) {
            const curProj = projectRef.current;
            const targetDims = getCanvasDimensionsForAspect(curProj.aspectRatio, recResolutionRef.current);
            // Lock canvas resolution during recording so captureStream never resets frames
            const isRecording = recStateRef.current !== 'idle';
            const w = isRecording && canvas.width > 0 ? canvas.width : targetDims.width;
            const h = isRecording && canvas.height > 0 ? canvas.height : targetDims.height;

            const resKey = `${w}x${h}`;
            if (resKey !== lastReportedResKey) {
              lastReportedResKey = resKey;
              setStreamResolution({ width: w, height: h });
            }

            // Capture cover-cropped frame matching output aspect (16:9, 9:16, 1:1, 4:5)
            const rawCaptured = frameStabilizerRef.current.captureVideoFrame(video, w, h);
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
              const curZoom = zoomRef.current;
              const timeSec = now / 1000;

              // Lazy-load MediaPipe Selfie Segmentation the moment virtual background is enabled
              if (curBg.enabled && curBg.mode !== 'none' && !segInitTriggeredRef.current) {
                segInitTriggeredRef.current = true;
                void selfieSegmentationService.init();
              }

              // 1. Synchronized AI Pipeline: detect face first so segmentation anchors onto real person
              const needSeg = curBg.enabled && curBg.mode !== 'none';
              const needFace = Boolean(curProj.activeMaskId) || needSeg;
              if (needFace && now - lastDetectMs >= (curProj.activeMaskId ? 20 : 45)) {
                lastDetectMs = now;
                const rawFaces = faceLandmarkerService.detectVideoFrame(stabilizedVideo, now, {
                  mouthThreshold: curProj.maskCustomization.mouthThreshold,
                });
                if (rawFaces.length > 0) {
                  cachedFaces = rawFaces.map((f) => smootherRef.current.update(f, now));
                  lastRawCount = rawFaces.length;
                } else {
                  const held = smootherRef.current.getAllWithOcclusionHold(now);
                  cachedFaces = held;
                  lastRawCount = held.length;
                }
              } else if (!needFace) {
                cachedFaces = [];
                lastRawCount = 0;
              }
              if (needSeg) {
                cachedSegMask = selfieSegmentationService.segmentFrame(
                  stabilizedVideo,
                  now,
                  curBg.edgeFeather,
                  cachedFaces
                );
              } else {
                cachedSegMask = null;
              }

              // 2. Apply active filter CSS + Virtual Background Segmentation or stabilized Camera draw
              const preset = getFilterPresetById(curProj.activeFilterId);
              const effAdj = mergeAdjustments(curProj.colorAdjustments, preset);
              const cssFilter = buildFilterCssString(effAdj);

              const renderedBg = bgCompositorRef.current.render(
                ctx,
                stabilizedVideo,
                w,
                h,
                curBg,
                cachedSegMask,
                cssFilter,
                isMirrored,
                curZoom
              );

              if (!renderedBg) {
                ctx.save();
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.filter = cssFilter;
                ctx.translate(w / 2, h / 2);
                ctx.scale(isMirrored ? -curZoom : curZoom, curZoom);
                ctx.drawImage(stabilizedVideo, -w / 2, -h / 2, w, h);
                ctx.restore();
              }

              // 3. Render 3D AI Face Mask with independent eye sync & customization
              const activeMask = getMaskById(curProj.activeMaskId);
              const zoomedFaces =
                cachedFaces.length > 0
                  ? cachedFaces.map((f) => ({
                      ...f,
                      centerX: 0.5 + (f.centerX - 0.5) * curZoom,
                      centerY: 0.5 + (f.centerY - 0.5) * curZoom,
                      eyeMidX: 0.5 + (f.eyeMidX - 0.5) * curZoom,
                      eyeMidY: 0.5 + (f.eyeMidY - 0.5) * curZoom,
                      eyeSpanX: f.eyeSpanX * curZoom,
                      eyeSpanY: f.eyeSpanY * curZoom,
                      faceScale: f.faceScale * curZoom,
                      faceWidth: f.faceWidth ? f.faceWidth * curZoom : undefined,
                      faceHeight: f.faceHeight ? f.faceHeight * curZoom : undefined,
                      eyeToMouthDist: f.eyeToMouthDist ? f.eyeToMouthDist * curZoom : undefined,
                      eyeToNoseDist: f.eyeToNoseDist ? f.eyeToNoseDist * curZoom : undefined,
                    }))
                  : [];
              if (activeMask && zoomedFaces.length > 0) {
                const maskCanvas = stage.renderMasks(
                  activeMask,
                  zoomedFaces,
                  curProj.maskCustomization,
                  w,
                  h,
                  isMirrored,
                  timeSec
                );
                if (maskCanvas) {
                  ctx.drawImage(maskCanvas, 0, 0, w, h);
                }
              }

              // 3b. Render On-Camera Broadcast Microphone (composited directly into live & recorded video!)
              const curMicLevel = micAudioEngineRef.current.getLevel();
              const curMic = curProj.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
              if (curMic.enabled) {
                drawMicrophoneOnCanvas(
                  ctx,
                  curMic,
                  w,
                  h,
                  timeSec,
                  zoomedFaces[0] ?? null,
                  isMirrored,
                  curMicLevel,
                  (showMicStudioRef.current || draggingMicRef.current) && !isRecording && !curMic.locked
                );
              }

              if (showTrackingDebugRef.current) {
                drawTrackingDebugOverlay(
                  ctx,
                  cachedFaces,
                  w,
                  h,
                  isMirrored,
                  curZoom,
                  smoothFps,
                  activeMask,
                  curProj.maskCustomization
                );
              }

              // 4. Filter overlays & Frame borders
              renderFilterOverlays(ctx, w, h, effAdj, preset?.specialEffect, timeSec);
              renderFrameOnCanvas(ctx, w, h, curProj.frameConfig, timeSec);

              // 5. Atomically present complete composite buffer onto display canvas
              frameStabilizerRef.current.commitToDisplayCanvas(canvas, isRecording);

              if (now - lastTelemetryPush > 90) {
                lastTelemetryPush = now;
                const calib = faceLandmarkerService.getCalibrationStatus();
                if (wasCalibratingRef.current && !calib.active && calib.calibrated) {
                  wasCalibratingRef.current = false;
                  showToast('Neutral mouth baseline calibrated!');
                }
                setMicLevel(curMicLevel);
                setTelemetry({
                  faces: lastRawCount,
                  faceState: cachedFaces[0] ?? null,
                  mouthCalib: calib,
                });
              }
            }
          }
        }
      } catch (err) {
        console.warn('Render frame warning:', err);
      }

      if (loopTokenRef.current === myToken) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const handleStartCamera = async (
    overrideFacing?: 'user' | 'environment',
    overrideDeviceId?: string,
    overrideResolution?: '480p' | '720p' | '1080p' | '4k'
  ) => {
    if (cameraStartingRef.current) return;
    cameraStartingRef.current = true;
    setCameraError(null);
    setCameraLoading(true);
    setCameraStreamState('starting');
    try {
      const res = RESOLUTION_MAP[overrideResolution ?? recResolution];
      const curMicCfg = projectRef.current.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
      const curEnhance = projectRef.current.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG;
      const stream = await startCameraStream({
        facingMode: overrideFacing ?? facingMode,
        deviceId: overrideDeviceId ?? (selectedCameraId || undefined),
        micDeviceId: selectedMicId || undefined,
        width: res.width,
        height: res.height,
        fps: recFps,
        exposureBias: curEnhance.exposureBias,
        withAudio: true,
        noiseSuppression: curMicCfg.noiseSuppression,
        echoCancellation: curMicCfg.echoCancellation,
        autoGainControl: curMicCfg.autoGainControl,
      });

      // Only stop previous stream AFTER the new stream is successfully acquired
      cleanupTrackListenersRef.current?.();
      cleanupTrackListenersRef.current = null;
      const oldStream = streamRef.current;
      streamRef.current = stream;
      if (oldStream && oldStream !== stream) {
        stopMediaStream(oldStream);
      }

      const vTrack = stream.getVideoTracks()[0];
      const handleTrackEnded = () => {
        setCameraStreamState('interrupted');
        setTrackerStatus('Camera Signal Lost');
      };
      const handleTrackMute = () => {
        setCameraStreamState('interrupted');
      };
      const handleTrackUnmute = () => {
        setCameraStreamState('active');
        if (videoRef.current?.paused) {
          void videoRef.current.play().catch(() => {});
        }
      };
      if (vTrack) {
        vTrack.addEventListener('ended', handleTrackEnded);
        vTrack.addEventListener('mute', handleTrackMute);
        vTrack.addEventListener('unmute', handleTrackUnmute);
        cleanupTrackListenersRef.current = () => {
          vTrack.removeEventListener('ended', handleTrackEnded);
          vTrack.removeEventListener('mute', handleTrackMute);
          vTrack.removeEventListener('unmute', handleTrackUnmute);
        };
      }

      frameStabilizerRef.current.reset();
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const devList = await enumerateMediaDevices();
      setDevices(devList);
      setCameraDiag(getCameraTrackDiagnostics(stream));
      micAudioEngineRef.current.attachInputStream(stream, false);
      micAudioEngineRef.current.setVolumeAndMute(curMicCfg.volume, curMicCfg.audioMuted);
      setMicTesting(false);
      setCameraActive(true);
      setCameraStreamState(isStreamVideoLive(stream) ? 'active' : 'interrupted');
      smootherRef.current.reset();

      // Start single-instance live camera render loop immediately
      startRenderLoop();

      setTrackerStatus('Initializing AI Face Tracking...');
      await faceLandmarkerService.init((msg) => setTrackerStatus(msg));
      setTrackerStatus('Tracking Active');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to access camera. Check browser permissions or connect a webcam.';
      setCameraError(message);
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

  const handleStartDebugPhotoFeed = async (file: File) => {
    cancelAnimationFrame(debugMockRafRef.current);
    if (debugMockObjectUrlRef.current) {
      URL.revokeObjectURL(debugMockObjectUrlRef.current);
      debugMockObjectUrlRef.current = null;
    }
    const url = URL.createObjectURL(file);
    debugMockObjectUrlRef.current = url;
    const img = new Image();
    img.src = url;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load test face photo'));
    });

    const resDims = RESOLUTION_MAP[recResolutionRef.current];
    const mockCanvas = document.createElement('canvas');
    mockCanvas.width = resDims.width;
    mockCanvas.height = resDims.height;
    const mCtx = mockCanvas.getContext('2d');
    if (!mCtx) return;
    mCtx.imageSmoothingEnabled = true;
    mCtx.imageSmoothingQuality = 'high';

    const drawMockFrame = () => {
      const { rollDeg, scale, shiftX, shiftY } = debugPoseRef.current;
      mCtx.fillStyle = '#18181b';
      mCtx.fillRect(0, 0, mockCanvas.width, mockCanvas.height);
      mCtx.save();
      mCtx.translate(mockCanvas.width / 2 + shiftX, mockCanvas.height / 2 + shiftY);
      mCtx.rotate((rollDeg * Math.PI) / 180);
      mCtx.scale(scale, scale);
      const srcAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const dstAspect = mockCanvas.width / mockCanvas.height;
      let dw = mockCanvas.width;
      let dh = mockCanvas.height;
      if (srcAspect > dstAspect) dw = dh * srcAspect;
      else dh = dw / srcAspect;
      mCtx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      mCtx.restore();
      debugMockRafRef.current = requestAnimationFrame(drawMockFrame);
    };
    drawMockFrame();

    const mockStream = mockCanvas.captureStream(30);
    cleanupTrackListenersRef.current?.();
    cleanupTrackListenersRef.current = null;
    const oldStream = streamRef.current;
    streamRef.current = mockStream;
    if (oldStream && oldStream !== mockStream) stopMediaStream(oldStream);
    frameStabilizerRef.current.reset();
    if (videoRef.current) {
      videoRef.current.srcObject = mockStream;
      await videoRef.current.play();
    }
    setCameraActive(true);
    setCameraStreamState('active');
    smootherRef.current.reset();
    startRenderLoop();
    setTrackerStatus('Initializing AI Face Tracking...');
    await faceLandmarkerService.init((msg) => setTrackerStatus(msg));
    setTrackerStatus('Tracking Active');
  };

  const handleSwitchFacing = async () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    setSelectedCameraId('');
    setMirrored(next === 'user');
    if (cameraActive) {
      await handleStartCamera(next, '');
    }
  };

  const handleZoomChange = async (nextZoom: number) => {
    setZoom(nextZoom);
    await applyHardwareZoomIfSupported(streamRef.current, nextZoom);
  };

  const handleCapturePhoto = () => {
    const canvas = canvasRef.current;
    if (!canvas || !cameraActive) return;
    captureCanvasPhoto(canvas, `facefx-${project.activeMaskId || 'photo'}-${Date.now()}.png`);
    showToast('Photo captured and downloaded!');
  };

  const handleStartRecording = () => {
    const canvas = canvasRef.current;
    if (!canvas || !cameraActive) return;
    setLastRecording(null);
    setLastRecordedClipId(null);
    setSavedToProject(false);
    try {
      const processedAudioStream = micAudioEngineRef.current.getRecordingAudioStream(streamRef.current);
      recorderRef.current.start(canvas, processedAudioStream, recFps, REC_BITRATE_MAP[recResolution], true);
      setRecState('recording');
      setRecElapsed(0);
      showToast('Recording started with applied mask, mic & effects');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to start recording');
    }
  };

  const handlePauseResume = () => {
    if (recState === 'recording') {
      recorderRef.current.pause();
      setRecState('paused');
    } else if (recState === 'paused') {
      recorderRef.current.resume();
      setRecState('recording');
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
      const result = await recorderRef.current.stop();
      setRecState('idle');
      setLastRecording(result);
      // Immediately persist recorded clip into project & IndexedDB so switching tabs or clicking Save never loses it
      try {
        const snapUrl = canvasRef.current?.toDataURL('image/jpeg', 0.9);
        if (snapUrl) {
          updateProject((p) => ({
            ...p,
            coverDesign: {
              ...(p.coverDesign ?? { ...DEFAULT_COVER_DESIGN_CONFIG }),
              subjectFrameDataUrl: snapUrl,
              subjectVisible: true,
            },
          }));
        }
        const clip = await addRecordedClip(result.blob, result.durationSec, project.activeMaskId, false);
        setLastRecordedClipId(clip.id);
        setSavedToProject(true);
        showToast('Recording saved to project! Ready to edit or download.');
      } catch {
        showToast('Recording complete! Click Download to save to your device.');
      }
    } catch (err) {
      setRecState('idle');
      showToast(err instanceof Error ? err.message : 'Recording stopped with error');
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

  const handleSaveRecordingToEditor = async () => {
    if (!lastRecording) return;
    if (!savedToProject) {
      const clip = await addRecordedClip(
        lastRecording.blob,
        lastRecording.durationSec,
        project.activeMaskId,
        true
      );
      setLastRecordedClipId(clip.id);
      setSavedToProject(true);
    } else {
      setNav('editor');
    }
  };

  const handleSelectMicDevice = async (deviceId: string) => {
    setSelectedMicId(deviceId);
    const curMicCfg = projectRef.current.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
    if (cameraActive && streamRef.current && navigator.mediaDevices?.getUserMedia) {
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          video: false,
          audio: deviceId
            ? {
                deviceId: { exact: deviceId },
                echoCancellation: curMicCfg.echoCancellation,
                noiseSuppression: curMicCfg.noiseSuppression,
                autoGainControl: curMicCfg.autoGainControl,
              }
            : {
                echoCancellation: curMicCfg.echoCancellation,
                noiseSuppression: curMicCfg.noiseSuppression,
                autoGainControl: curMicCfg.autoGainControl,
              },
        });
        const newTrack = audioStream.getAudioTracks()[0];
        if (newTrack) {
          streamRef.current.getAudioTracks().forEach((oldT) => {
            streamRef.current?.removeTrack(oldT);
            oldT.stop();
          });
          streamRef.current.addTrack(newTrack);
          micAudioEngineRef.current.attachInputStream(streamRef.current, false);
          showToast('Switched microphone input');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to switch microphone');
      }
    } else if (micTesting) {
      try {
        await micAudioEngineRef.current.startStandaloneMicTest({
          deviceId: deviceId || undefined,
          noiseSuppression: curMicCfg.noiseSuppression,
          echoCancellation: curMicCfg.echoCancellation,
          autoGainControl: curMicCfg.autoGainControl,
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to switch microphone');
      }
    }
  };

  const handleToggleMicTest = async () => {
    if (cameraActive) {
      showToast('Live camera microphone input meter is already active');
      return;
    }
    if (micTesting) {
      micAudioEngineRef.current.stop();
      setMicTesting(false);
      setMicMonitoring(false);
      setMicLevel(0);
      return;
    }
    const curMicCfg = projectRef.current.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
    try {
      await micAudioEngineRef.current.startStandaloneMicTest({
        deviceId: selectedMicId || undefined,
        noiseSuppression: curMicCfg.noiseSuppression,
        echoCancellation: curMicCfg.echoCancellation,
        autoGainControl: curMicCfg.autoGainControl,
      });
      const devList = await enumerateMediaDevices();
      setDevices(devList);
      setMicTesting(true);
      showToast('Microphone test active');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Microphone access denied');
    }
  };

  const handleToggleMicMonitor = () => {
    const next = !micMonitoring;
    setMicMonitoring(next);
    micAudioEngineRef.current.setMonitoring(next);
  };

  const handleCalibrateNeutralMouth = () => {
    wasCalibratingRef.current = true;
    faceLandmarkerService.startNeutralCalibration(15);
    setTelemetry((prev) => ({
      ...prev,
      mouthCalib: faceLandmarkerService.getCalibrationStatus(),
    }));
    showToast('Keep your lips naturally closed for 1 second...');
  };

  const handleResetMouthCalibration = () => {
    wasCalibratingRef.current = false;
    faceLandmarkerService.resetNeutralCalibration();
    setTelemetry((prev) => ({
      ...prev,
      mouthCalib: faceLandmarkerService.getCalibrationStatus(),
    }));
    showToast('Neutral mouth calibration reset');
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const curMicCfg = projectRef.current.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
    if (!canvas || !curMicCfg.enabled || curMicCfg.locked || !isActiveView) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const t = resolveMicrophoneTransform(
      curMicCfg,
      canvas.width,
      canvas.height,
      telemetry.faceState,
      mirrored
    );
    const hit = hitTestMicrophoneGizmo(px, py, t, curMicCfg);
    if (hit) {
      micDragModeRef.current = hit;
      micDragOffsetRef.current = { dx: t.jx - px, dy: t.jy - py };
      setDraggingMic(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const mode = micDragModeRef.current;
    if (!draggingMicRef.current || !mode || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const curMicCfg = projectRef.current.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
    if (curMicCfg.locked) return;
    const t = resolveMicrophoneTransform(
      curMicCfg,
      canvas.width,
      canvas.height,
      telemetry.faceState,
      mirrored
    );
    const partial = applyArticulatedMicDrag(
      mode,
      px,
      py,
      micDragOffsetRef.current,
      canvas.width,
      canvas.height,
      curMicCfg,
      t
    );
    updateProject((p) => ({
      ...p,
      microphoneConfig: {
        ...(p.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG),
        ...partial,
      },
    }));
  };

  const handleDownloadRecording = () => {
    if (!lastRecording) return;
    const ext = lastRecording.mimeType.includes('mp4') ? 'mp4' : 'webm';
    triggerBlobDownload(lastRecording.blob, `facefx-recording-${Date.now()}.${ext}`);
    showToast('Saving recorded video to your Downloads folder...');
  };

  const filteredMasks = MASK_CATALOG;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = Math.floor(sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const showFloatingPip =
    !isActiveView &&
    (cameraActive || cameraLoading || (hasActivatedCameraTab && currentNav !== 'backgrounds'));

  return (
    <div className={isActiveView ? 'max-w-7xl mx-auto p-3 sm:p-5 lg:p-6 space-y-5' : ''}>
      {/* Top Camera Control Strip */}
      {isActiveView ? (
        <div className="glass-panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {!cameraActive ? (
              <button
                onClick={() => handleStartCamera()}
                disabled={cameraLoading}
                className="px-5 py-2.5 rounded-xl neon-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shadow-neon disabled:opacity-60"
              >
                <Camera className="w-4 h-4" />
                {cameraLoading ? 'Starting Camera...' : 'Start Camera'}
              </button>
            ) : (
              <button
                onClick={stopCamera}
                className="px-4 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 text-sm font-semibold flex items-center gap-2"
              >
                <CameraOff className="w-4 h-4" />
                Stop Camera
              </button>
            )}

            <button
              onClick={handleSwitchFacing}
              title="Switch Front / Rear Camera"
              className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm font-medium flex items-center gap-1.5"
            >
              <SwitchCamera className="w-4 h-4 text-cyan-400" />
              <span className="hidden sm:inline">{facingMode === 'user' ? 'Front' : 'Rear'}</span>
            </button>

            <button
              onClick={() => setMirrored((m) => !m)}
              title="Toggle Mirror Mode"
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                mirrored
                  ? 'bg-violet-500/20 border-violet-400/40 text-violet-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <FlipHorizontal2 className="w-4 h-4" />
              <span className="hidden sm:inline">Mirror</span>
            </button>

            <button
              onClick={() => setShowCustomize((s) => !s)}
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                showCustomize
                  ? 'bg-blue-500/20 border-blue-400/40 text-blue-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span className="hidden sm:inline">Customize Mask</span>
            </button>

            <button
              onClick={() => setShowBgStudio((b) => !b)}
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                showBgStudio || project.backgroundConfig?.enabled
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Virtual BG</span>
            </button>

            <button
              onClick={() => setShowMicStudio((m) => !m)}
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                showMicStudio || activeMicConfig.enabled
                  ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <Mic className="w-4 h-4" />
              <span className="hidden sm:inline">Mic Studio</span>
            </button>

            <button
              onClick={() =>
                updateProject((p) => {
                  const cur = p.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG;
                  return { ...p, cameraEnhance: { ...cur, enabled: !cur.enabled } };
                })
              }
              title="Toggle Pro HD Hair Clarity & Backlight Exposure Optimization"
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                (project.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG).enabled
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">Pro HD Hair &amp; Light</span>
            </button>

            <button
              onClick={() => setShowEffects((e) => !e)}
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                showEffects || project.activeFilterId
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <Palette className="w-4 h-4" />
              <span className="hidden sm:inline">Color &amp; FX</span>
            </button>

            <button
              onClick={() => setShowTelemetry((t) => !t)}
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                showTelemetry
                  ? 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-zinc-400'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span className="hidden md:inline">Eye Sync HUD</span>
            </button>

            <button
              onClick={handleCalibrateNeutralMouth}
              disabled={!cameraActive}
              title="Calibrate Neutral Mouth (keep lips naturally closed)"
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition disabled:opacity-40 ${
                telemetry.mouthCalib.active
                  ? 'bg-violet-500/25 border-violet-400/50 text-violet-100'
                  : telemetry.mouthCalib.calibrated
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              <span className="hidden lg:inline">
                {telemetry.mouthCalib.active
                  ? `Calibrating ${telemetry.mouthCalib.progress}/${telemetry.mouthCalib.total}`
                  : 'Calibrate Neutral Mouth'}
              </span>
            </button>

            <button
              onClick={() => setShowTrackingDebug((d) => !d)}
              title="Toggle Developer 478-Landmark & Pose Debug Mode"
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                showTrackingDebug
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-white/5 border-white/10 text-zinc-400'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              <span className="hidden md:inline">Tracking Debug</span>
            </button>
          </div>

          {/* Camera & Mic & Quality Selectors */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {devices.cameras.length > 0 && (
              <select
                value={selectedCameraId}
                onChange={(e) => {
                  setSelectedCameraId(e.target.value);
                  if (cameraActive) handleStartCamera(facingMode, e.target.value);
                }}
                className="bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 text-zinc-200 outline-none max-w-[160px]"
              >
                <option value="" className="bg-zinc-900">Default Camera</option>
                {devices.cameras.map((c, idx) => (
                  <option key={c.deviceId} value={c.deviceId} className="bg-zinc-900">
                    {c.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}

            {devices.microphones.length > 0 && (
              <select
                value={selectedMicId}
                onChange={(e) => void handleSelectMicDevice(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 text-zinc-200 outline-none max-w-[150px]"
              >
                <option value="" className="bg-zinc-900">Default Mic</option>
                {devices.microphones.map((m, idx) => (
                  <option key={m.deviceId} value={m.deviceId} className="bg-zinc-900">
                    {m.label || `Mic ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}

            <select
              value={project.aspectRatio}
              disabled={recState !== 'idle'}
              onChange={(e) => updateProject((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }))}
              title="Output Video Format (Landscape / Reels 9:16 / Square)"
              className="bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 text-zinc-200 outline-none disabled:opacity-50"
            >
              {REC_ASPECT_RATIOS.map((ar) => (
                <option key={ar.id} value={ar.id} className="bg-zinc-900">
                  {ar.label}
                </option>
              ))}
            </select>

            <select
              value={recResolution}
              disabled={recState !== 'idle'}
              onChange={(e) => {
                const nextRes = e.target.value as '480p' | '720p' | '1080p' | '4k';
                setRecResolution(nextRes);
                if (cameraActive && !debugMockObjectUrlRef.current) {
                  void handleStartCamera(facingMode, selectedCameraId || undefined, nextRes);
                }
              }}
              className="bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 text-zinc-200 outline-none disabled:opacity-50"
            >
              <option value="480p" className="bg-zinc-900">480p</option>
              <option value="720p" className="bg-zinc-900">720p HD</option>
              <option value="1080p" className="bg-zinc-900">1080p FHD</option>
              <option value="4k" className="bg-zinc-900">4K UHD</option>
            </select>

            <select
              value={recFps}
              onChange={(e) => setRecFps(Number(e.target.value) as 24 | 30 | 60)}
              className="bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 text-zinc-200 outline-none"
            >
              <option value={24} className="bg-zinc-900">24 FPS</option>
              <option value={30} className="bg-zinc-900">30 FPS</option>
              <option value={60} className="bg-zinc-900">60 FPS</option>
            </select>
          </div>
        </div>
      ) : null}

      {/* Main Camera Viewport + Optional Customization / Recording Preview */}
      <div className={isActiveView ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start' : ''}>
        <div className={isActiveView ? `${showCustomize || lastRecording ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4` : ''}>
          <div
            data-testid="live-camera-viewport"
            className={
              isActiveView
                ? `relative rounded-3xl overflow-hidden border border-white/10 bg-[#05050a] flex items-center justify-center shadow-2xl mx-auto ${
                    project.aspectRatio === '9:16'
                      ? 'aspect-[9/16] max-h-[70vh] max-w-[410px] w-full'
                      : project.aspectRatio === '1:1'
                        ? 'aspect-square max-h-[68vh] max-w-[540px] w-full'
                        : project.aspectRatio === '4:5'
                          ? 'aspect-[4/5] max-h-[68vh] max-w-[460px] w-full'
                          : 'aspect-video w-full'
                  }`
                : showFloatingPip
                  ? `fixed bottom-20 lg:bottom-5 right-4 z-50 w-72 sm:w-80 rounded-2xl overflow-hidden border border-cyan-400/40 bg-[#05050a] shadow-2xl shadow-black/80 flex items-center justify-center transition-all ${
                      pipCollapsed ? 'h-11' : 'aspect-video'
                    }`
                  : 'hidden'
            }
          >
            {/* Keep video element actively decoded at full aspect bounds (never 2x2 or opacity 0.001) */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              style={{
                opacity: cameraActive ? 0.02 : 0,
                zIndex: 0,
              }}
            />

            {/* Live Composited AR Canvas (Camera + 3D Mask + Broadcast Mic + Eye Sync + Filter + Frame) */}
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={() => {
                micDragModeRef.current = null;
                setDraggingMic(false);
              }}
              onPointerCancel={() => {
                micDragModeRef.current = null;
                setDraggingMic(false);
              }}
              className={`relative z-10 w-full h-full object-contain ${
                cameraActive ? 'block' : 'hidden'
              } ${activeMicConfig.enabled ? (draggingMic ? 'cursor-grabbing' : 'cursor-grab') : ''}`}
            />

            {/* Persistent Floating Dock Controls when browsing AI Masks or other tabs */}
            {showFloatingPip && (
              <div className="absolute top-0 left-0 right-0 z-30 h-11 px-2.5 bg-gradient-to-b from-black/85 via-black/65 to-transparent flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      cameraActive
                        ? cameraStreamState === 'active'
                          ? 'bg-emerald-400'
                          : 'bg-red-400'
                        : cameraStreamState === 'starting'
                          ? 'bg-amber-400'
                          : 'bg-zinc-500'
                    }`}
                  />
                  <span className="text-[11px] font-semibold text-white truncate">
                    {cameraActive
                      ? recState !== 'idle'
                        ? `REC ${formatTimer(recElapsed)}`
                        : 'Live Camera'
                      : cameraLoading
                        ? 'Starting...'
                        : 'Camera Off'}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!cameraActive && !cameraLoading && (
                    <button
                      onClick={() => handleStartCamera()}
                      title="Start Live Camera"
                      className="px-2 py-1 rounded-lg neon-gradient-btn text-white text-[10px] font-semibold flex items-center gap-1"
                    >
                      <Camera className="w-3 h-3" /> Start
                    </button>
                  )}
                  <button
                    onClick={() => setPipCollapsed((c) => !c)}
                    title={pipCollapsed ? 'Show Camera Preview' : 'Minimize Preview'}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 transition"
                  >
                    {pipCollapsed ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
                  </button>
                  <button
                    onClick={() => setNav('camera')}
                    title="Open Full Live Camera"
                    className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200 text-[10px] font-semibold flex items-center gap-1 transition"
                  >
                    <ExternalLink className="w-3 h-3" /> Full
                  </button>
                  {cameraActive && (
                    <button
                      onClick={stopCamera}
                      title="Stop Camera"
                      className="p-1.5 rounded-lg bg-red-500/25 hover:bg-red-500/40 text-red-200 transition"
                    >
                      <CameraOff className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {!cameraActive && isActiveView && (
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
                  <Camera className="w-8 h-8 text-white" />
                </div>
                <h2 className="font-display text-xl font-bold text-white">
                  Ready for Real-Time AI Face Masks
                </h2>
                <p className="text-sm text-zinc-400">
                  Click <strong className="text-zinc-200">Start Camera</strong> to enable WebRTC
                  camera access and MediaPipe Face Landmarker with live eye synchronization.
                </p>
                {cameraError && (
                  <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200">
                    {cameraError}
                  </div>
                )}
                <button
                  onClick={() => handleStartCamera()}
                  disabled={cameraLoading}
                  className="px-6 py-3 rounded-2xl neon-gradient-btn text-white font-semibold text-sm shadow-neon inline-flex items-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  {cameraLoading ? 'Requesting Permission...' : 'Start Camera'}
                </button>
              </div>
            )}

            {!cameraActive && showFloatingPip && !pipCollapsed && (
              <div className="relative z-20 text-center px-4 pt-9 pb-3 space-y-2">
                <p className="text-xs text-zinc-400">Live camera stays visible as you switch tabs.</p>
                <button
                  onClick={() => handleStartCamera()}
                  disabled={cameraLoading}
                  className="px-4 py-1.5 rounded-xl neon-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-neon"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {cameraLoading ? 'Starting...' : 'Start Camera'}
                </button>
              </div>
            )}

            {/* Status & Recording Pill */}
            {cameraActive && isActiveView && (
              <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    data-testid="camera-status-indicator"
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
                      {cameraStreamState === 'active'
                        ? 'Camera Active'
                        : cameraStreamState === 'interrupted'
                          ? 'Camera Signal Interrupted'
                          : 'Camera Starting'}
                    </span>
                    {streamResolution && (
                      <span className="text-zinc-400 font-mono text-[11px]">
                        • {streamResolution.width}×{streamResolution.height}
                        {cameraDiag && cameraDiag.width > 0 ? ` (Cam ${cameraDiag.width}×${cameraDiag.height}${cameraDiag.focusMode === 'continuous' ? ' · AF' : ''})` : ''}
                      </span>
                    )}
                  </div>

                  <div className="px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/10 text-xs flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${telemetry.faces > 0 ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                    <span className="text-zinc-200 font-medium">{trackerStatus}</span>
                    <span className="text-zinc-400">• {telemetry.faces} {telemetry.faces === 1 ? 'face' : 'faces'}</span>
                  </div>
                </div>

                {recState !== 'idle' && (
                  <div className="px-3.5 py-1.5 rounded-full bg-red-600/85 backdrop-blur-md text-white text-xs font-mono font-bold flex items-center gap-2 shadow-lg">
                    <span className="w-2 h-2 rounded-full bg-white" />
                    {recState === 'paused' ? 'PAUSED' : 'REC'} {formatTimer(recElapsed)}
                  </div>
                )}
              </div>
            )}

            {/* Live Eye Synchronization Telemetry HUD */}
            {cameraActive && isActiveView && showTelemetry && telemetry.faceState && (
              <div className="absolute bottom-3.5 left-3.5 z-20 p-3 rounded-2xl bg-black/70 backdrop-blur-md border border-white/10 text-[11px] font-mono space-y-1.5 max-w-[260px] pointer-events-none">
                <div className="text-cyan-300 font-semibold flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  LIVE EYE &amp; FACE SYNC
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-zinc-300">
                  <span>L Eye: {Math.round(telemetry.faceState.leftEyeOpen * 100)}%</span>
                  <span>R Eye: {Math.round(telemetry.faceState.rightEyeOpen * 100)}%</span>
                  <span>Gaze X: {telemetry.faceState.pupilX.toFixed(2)}</span>
                  <span>Gaze Y: {telemetry.faceState.pupilY.toFixed(2)}</span>
                  <span>U-Lip: {Math.round((telemetry.faceState.mouth?.upperLipRaise ?? 0) * 100)}%</span>
                  <span>L-Lip: {Math.round((telemetry.faceState.mouth?.lowerLipDrop ?? telemetry.faceState.jawOpen) * 100)}%</span>
                  <span>Mouth: {Math.round(telemetry.faceState.jawOpen * 100)}%</span>
                  <span>Smile: {Math.round(telemetry.faceState.smile * 100)}%</span>
                </div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {telemetry.faceState.mouth && (
                    <span
                      className={`px-1.5 py-0.5 rounded font-semibold ${
                        telemetry.faceState.mouth.isMouthOpen
                          ? 'bg-amber-500/30 text-amber-200'
                          : 'bg-emerald-500/30 text-emerald-200'
                      }`}
                    >
                      {telemetry.faceState.mouth.isMouthOpen ? 'MOUTH: OPEN' : 'MOUTH: CLOSED'}
                    </span>
                  )}
                  {telemetry.faceState.mouth && telemetry.faceState.mouth.viseme !== 'rest' && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/25 text-cyan-200">
                      SPEECH: {telemetry.faceState.mouth.viseme}
                    </span>
                  )}
                  {telemetry.faceState.mouth?.isCalibrated && (
                    <span className="px-1.5 py-0.5 rounded bg-white/15 text-zinc-200">Calibrated ✓</span>
                  )}
                  {telemetry.faceState.bothBlinking && (
                    <span className="px-1.5 py-0.5 rounded bg-violet-500/30 text-violet-200">BLINKING</span>
                  )}
                  {telemetry.faceState.leftWink && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/30 text-cyan-200">LEFT WINK</span>
                  )}
                  {telemetry.faceState.rightWink && (
                    <span className="px-1.5 py-0.5 rounded bg-blue-500/30 text-blue-200">RIGHT WINK</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Camera Capture & Recording Action Bar */}
          {isActiveView && (
            <div className="glass-panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-4">
            {/* Zoom Slider + Compact Mic Mute/VU */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5 min-w-[175px]">
                <ZoomIn className="w-4 h-4 text-zinc-400" />
                <span className="text-xs text-zinc-300 font-medium">Zoom {zoom.toFixed(1)}x</span>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.1}
                  value={zoom}
                  onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                  className="w-24 h-1.5 bg-white/10 rounded-lg cursor-pointer"
                />
              </div>

              <button
                onClick={() =>
                  updateProject((p) => ({
                    ...p,
                    microphoneConfig: {
                      ...(p.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG),
                      audioMuted: !(p.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG).audioMuted,
                    },
                  }))
                }
                title="Mute / Unmute Recording Microphone"
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition ${
                  activeMicConfig.audioMuted
                    ? 'bg-red-500/20 border-red-400/50 text-red-200'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-200'
                }`}
              >
                {activeMicConfig.audioMuted ? (
                  <MicOff className="w-3.5 h-3.5 text-red-400" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>{activeMicConfig.audioMuted ? 'Muted' : 'Mic On'}</span>
                <span className="w-12 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <span
                    className="block h-full bg-emerald-400 transition-all duration-75"
                    style={{ width: `${activeMicConfig.audioMuted ? 0 : Math.round(micLevel * 100)}%` }}
                  />
                </span>
              </button>
            </div>

            {/* Record / Pause / Photo Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handleCapturePhoto}
                disabled={!cameraActive}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition"
              >
                <Camera className="w-4 h-4 text-cyan-400" />
                Capture Photo
              </button>

              {recState === 'idle' ? (
                <>
                  <button
                    onClick={handleStartRecording}
                    disabled={!cameraActive}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-lg transition"
                  >
                    <Video className="w-4 h-4" />
                    Start Recording
                  </button>
                  {(lastRecording || project.clips.length > 0) && (
                    <button
                      onClick={() => void handleDeleteRecordedVideo()}
                      title="Delete last recorded video"
                      className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete Video
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    onClick={handlePauseResume}
                    className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
                  >
                    {recState === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    {recState === 'paused' ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    onClick={handleStopRecording}
                    className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    Stop ({formatTimer(recElapsed)})
                  </button>
                  <button
                    onClick={handleDiscardActiveRecording}
                    title="Discard current recording"
                    className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete Video
                  </button>
                </>
              )}
            </div>
          </div>
          )}
        </div>

        {/* Right Side Panel: Mask Customization or Recorded Video Preview */}
        {isActiveView && (showCustomize || lastRecording) && (
          <div className="lg:col-span-4 space-y-4">
            {lastRecording && (
              <div className="glass-panel rounded-2xl p-4 space-y-3 border border-emerald-500/30">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-emerald-300 flex items-center gap-1.5">
                    <Film className="w-4 h-4" />
                    Recorded Clip ({lastRecording.durationSec.toFixed(1)}s)
                  </span>
                  <button
                    onClick={() => setLastRecording(null)}
                    title="Retake / Dismiss"
                    className="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Retake
                  </button>
                </div>

                <video
                  src={lastRecording.objectUrl}
                  controls
                  playsInline
                  className="w-full rounded-xl bg-black aspect-video"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={handleSaveRecordingToEditor}
                    className="py-2.5 px-3 rounded-xl neon-gradient-btn text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Edit in Studio
                  </button>
                  <button
                    onClick={handleDownloadRecording}
                    className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-400" />
                    Download
                  </button>
                  <button
                    onClick={() => setNav('subtitles')}
                    className="py-2 px-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-400/35 text-red-200 text-[11px] font-semibold flex items-center justify-center gap-1 transition"
                  >
                    <Sparkles className="w-3 h-3" />
                    Telugu Subtitles
                  </button>
                  <button
                    onClick={() => {
                      const snapUrl = canvasRef.current?.toDataURL('image/jpeg', 0.9);
                      if (snapUrl) {
                        updateProject((p) => ({
                          ...p,
                          coverDesign: {
                            ...(p.coverDesign ?? {
                              ...DEFAULT_COVER_DESIGN_CONFIG,
                            }),
                            subjectFrameDataUrl: snapUrl,
                            subjectVisible: true,
                          },
                        }));
                      }
                      setNav('cover');
                    }}
                    className="py-2 px-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-[11px] font-semibold flex items-center justify-center gap-1 transition"
                  >
                    <Film className="w-3 h-3" />
                    AI Cover Page
                  </button>
                  <button
                    onClick={() => void handleDeleteRecordedVideo()}
                    className="col-span-2 py-2 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Video
                  </button>
                </div>
              </div>
            )}

            {showCustomize && (
              <MaskCustomizationPanel
                value={project.maskCustomization}
                onChange={(next) => updateProject((p) => ({ ...p, maskCustomization: next }))}
                mouthState={
                  telemetry.faceState?.mouth
                    ? {
                        isOpen: telemetry.faceState.mouth.isMouthOpen,
                        aperture: telemetry.faceState.mouth.normalizedAperture,
                        calibrated: telemetry.faceState.mouth.isCalibrated || telemetry.mouthCalib.calibrated,
                        calibrating: telemetry.mouthCalib.active,
                        calibProgress: telemetry.mouthCalib.progress,
                        calibTotal: telemetry.mouthCalib.total,
                      }
                    : undefined
                }
                onCalibrateNeutralMouth={handleCalibrateNeutralMouth}
                onResetCalibration={handleResetMouthCalibration}
              />
            )}
          </div>
        )}
      </div>

      {/* Developer Tracking Debug & Test Feed Strip */}
      {isActiveView && showTrackingDebug && (
        <div className="glass-panel rounded-2xl p-3 border border-emerald-500/35 bg-emerald-950/20 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-emerald-300 font-semibold">Developer Debug Controls:</span>
            <label className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 font-semibold cursor-pointer">
              Load Test Face Photo
              <input
                type="file"
                accept="image/*"
                data-testid="debug-face-photo-input"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleStartDebugPhotoFeed(f);
                }}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['Straight', { rollDeg: 0, scale: 1, shiftX: 0, shiftY: 0 }],
                ['Tilt +14°', { rollDeg: 14, scale: 1.05, shiftX: 45, shiftY: -20 }],
                ['Tilt -14°', { rollDeg: -14, scale: 1.05, shiftX: -45, shiftY: 15 }],
                ['Closer 1.3x', { rollDeg: 0, scale: 1.32, shiftX: 0, shiftY: 18 }],
                ['Farther 0.72x', { rollDeg: 0, scale: 0.72, shiftX: -65, shiftY: 10 }],
              ] as const
            ).map(([label, pose]) => (
              <button
                key={label}
                onClick={() => {
                  debugPoseRef.current = { ...pose };
                }}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 font-medium"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active AR Mask Selector */}
      {isActiveView && (
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span className="font-semibold text-sm text-white">Live Mask Switcher</span>
            <span className="text-xs text-zinc-400">(switch masks without restarting camera)</span>
          </div>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-2">
          {/* No Mask Option */}
          <button
            onClick={() => updateProject((p) => ({ ...p, activeMaskId: null }))}
            className={`shrink-0 w-24 p-2 rounded-xl border text-center transition ${
              !project.activeMaskId
                ? 'border-violet-500 bg-violet-500/15 text-white'
                : 'border-white/10 bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            <div className="aspect-square rounded-lg bg-zinc-900 flex items-center justify-center mb-1.5">
              <X className="w-6 h-6" />
            </div>
            <div className="text-[11px] font-medium truncate">No Mask</div>
          </button>

          {filteredMasks.map((mask) => {
            const active = project.activeMaskId === mask.id;
            return (
              <button
                key={mask.id}
                onClick={() => updateProject((p) => ({ ...p, activeMaskId: mask.id }))}
                className={`shrink-0 w-28 p-2 rounded-xl border text-center transition ${
                  active
                    ? 'border-amber-400 bg-amber-500/20 text-white shadow-neon'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25'
                }`}
              >
                <div className="aspect-square rounded-lg mb-1.5 bg-[#09090f] overflow-hidden">
                  <MaskThumbnailImage mask={mask} className="w-full h-full object-contain p-1" />
                </div>
                <div className="text-[11px] font-medium truncate">{mask.name}</div>
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* Inline AI Microphone Studio Drawer */}
      {isActiveView && showMicStudio && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-display font-bold text-white flex items-center gap-2">
              <Mic className="w-4 h-4 text-cyan-400" />
              AI Microphone Studio (Live Preview &amp; Export Integrated)
            </span>
            <button
              onClick={() => setShowMicStudio(false)}
              className="text-xs text-zinc-400 hover:text-white"
            >
              Hide Panel
            </button>
          </div>
          <MicrophoneStudioPanel
            compact
            config={activeMicConfig}
            onChange={(next) => updateProject((p) => ({ ...p, microphoneConfig: next }))}
            microphones={devices.microphones}
            selectedMicId={selectedMicId}
            onSelectMicDevice={(id) => void handleSelectMicDevice(id)}
            onRefreshDevices={() => void enumerateMediaDevices().then((d) => setDevices(d))}
            audioLevel={micLevel}
            micTesting={micTesting}
            onToggleMicTest={() => void handleToggleMicTest()}
            monitoring={micMonitoring}
            onToggleMonitoring={handleToggleMicMonitor}
          />
        </div>
      )}

      {/* Inline AI Virtual Background Studio Drawer */}
      {isActiveView && showBgStudio && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-display font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              AI Virtual Background Studio (Live &amp; Recording Integrated)
            </span>
            <button
              onClick={() => setShowBgStudio(false)}
              className="text-xs text-zinc-400 hover:text-white"
            >
              Hide Panel
            </button>
          </div>
          <BackgroundStudioPanel
            compact
            config={project.backgroundConfig ?? DEFAULT_VIRTUAL_BACKGROUND}
            onChange={(next) => updateProject((p) => ({ ...p, backgroundConfig: next }))}
          />
        </div>
      )}

      {/* Inline Live Color & Cinematic Effects Drawer */}
      {isActiveView && showEffects && (
        <div className="glass-panel rounded-2xl p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-display font-bold text-white flex items-center gap-2">
              <Palette className="w-4 h-4 text-amber-400" />
              Live Color Grading &amp; Video Effects
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  updateProject((p) => ({
                    ...p,
                    activeFilterId: null,
                    colorAdjustments: { ...DEFAULT_COLOR_ADJUSTMENTS },
                    cameraEnhance: { ...DEFAULT_CAMERA_ENHANCE_CONFIG },
                  }))
                }
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300"
              >
                Reset FX
              </button>
              <button
                onClick={() => setShowEffects(false)}
                className="text-zinc-400 hover:text-white"
              >
                Hide Panel
              </button>
            </div>
          </div>

          {/* Pro HD Camera Lighting, Natural Black Hair & Sharpness Controls */}
          <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/25 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Pro HD Camera Quality &amp; Natural Black Hair Preservation
              </span>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-zinc-200">
                  <input
                    type="checkbox"
                    checked={(project.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG).autoBacklight}
                    onChange={(e) =>
                      updateProject((p) => ({
                        ...p,
                        cameraEnhance: {
                          ...(p.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG),
                          autoBacklight: e.target.checked,
                        },
                      }))
                    }
                  />
                  Auto Backlight Curtain Guard
                </label>
                <button
                  onClick={() =>
                    updateProject((p) => {
                      const cur = p.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG;
                      return { ...p, cameraEnhance: { ...cur, enabled: !cur.enabled } };
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg border font-semibold ${
                    (project.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG).enabled
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-100'
                      : 'bg-white/5 border-white/10 text-zinc-400'
                  }`}
                >
                  {(project.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG).enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {(
                [
                  ['blackLevelRestore', 'Black Hair & Shadow Depth', 0, 100, 1],
                  ['highlightRecovery', 'Bright Curtain Control', 0, 100, 1],
                  ['strandClarity', 'Hair Strand Sharpness', 0, 100, 1],
                  ['skinBalance', 'Natural Skin Balance', 0, 100, 1],
                  ['exposureBias', 'Camera EV Compensation', -1.5, 1.5, 0.1],
                ] as [keyof Omit<CameraEnhanceConfig, 'enabled' | 'autoBacklight'>, string, number, number, number][]
              ).map(([k, label, min, max, step]) => {
                const curCfg = project.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG;
                return (
                  <label key={k} className="space-y-1 bg-black/30 p-2 rounded-lg border border-white/10">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-zinc-300 truncate">{label}</span>
                      <span className="font-mono text-emerald-300">
                        {k === 'exposureBias' ? `${curCfg[k] > 0 ? '+' : ''}${curCfg[k].toFixed(1)}` : curCfg[k]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={curCfg[k]}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateProject((p) => ({
                          ...p,
                          cameraEnhance: {
                            ...(p.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG),
                            [k]: val,
                          },
                        }));
                        if (k === 'exposureBias' && streamRef.current) {
                          void optimizeCameraVideoTrack(streamRef.current, { exposureBias: val }).then((diag) => {
                            if (diag) setCameraDiag(diag);
                          });
                        }
                      }}
                      className="w-full h-1"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => updateProject((p) => ({ ...p, activeFilterId: null }))}
              className={`shrink-0 px-3 py-1.5 rounded-xl border font-semibold transition ${
                !project.activeFilterId
                  ? 'border-cyan-400 bg-cyan-500/20 text-white'
                  : 'border-white/10 bg-white/5 text-zinc-300'
              }`}
            >
              No Filter
            </button>
            {FILTER_PRESETS.slice(0, 14).map((f) => (
              <button
                key={f.id}
                onClick={() => updateProject((p) => ({ ...p, activeFilterId: f.id }))}
                className={`shrink-0 px-3 py-1.5 rounded-xl border font-medium flex items-center gap-1.5 transition ${
                  project.activeFilterId === f.id
                    ? 'border-amber-400 bg-amber-500/20 text-white'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25'
                }`}
              >
                <span className="w-3 h-3 rounded-full" style={{ background: f.previewGradient }} />
                {f.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {(
              [
                ['brightness', 'Brightness', -100, 100],
                ['contrast', 'Contrast', -100, 100],
                ['saturation', 'Saturation', -100, 100],
                ['exposure', 'Exposure', -100, 100],
                ['temperature', 'Warm / Cool', -100, 100],
                ['vignette', 'Vignette', 0, 100],
                ['blur', 'Camera Blur', 0, 20],
              ] as [keyof ColorAdjustments, string, number, number][]
            ).map(([key, label, min, max]) => (
              <label key={key} className="space-y-1 bg-white/5 p-2 rounded-xl border border-white/10">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">{label}</span>
                  <span className="font-mono text-cyan-300">{project.colorAdjustments[key]}</span>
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
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  CameraOff,
  CheckCircle2,
  Cpu,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  Film,
  FlipHorizontal2,
  Gauge,
  Glasses,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Palette,
  Pause,
  PictureInPicture2,
  Pin,
  Play,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  SwitchCamera,
  Trash2,
  Upload,
  Video,
  Volume2,
  VolumeX,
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
  DEFAULT_AI_CUTOUT_CONFIG,
  DEFAULT_CAMERA_ENHANCE_CONFIG,
  DEFAULT_COLOR_ADJUSTMENTS,
  DEFAULT_EYE_CONTACT_CONFIG,
  DEFAULT_MICROPHONE_CONFIG,
  DEFAULT_SPECTACLES_CONFIG,
  DEFAULT_VIRTUAL_BACKGROUND,
  PerformanceMode,
  VideoClip,
} from '@/types/studio';
import { MaskCustomizationPanel } from '@/components/MaskCustomizationPanel';
import { BackgroundStudioPanel } from '@/components/BackgroundStudioPanel';
import { MicrophoneStudioPanel } from '@/components/MicrophoneStudioPanel';
import { EyeContactPanel } from '@/components/EyeContactPanel';
import { EyeContactEngine } from '@/eye-contact/eyeContactEngine';
import { SpectaclesStudioPanel } from '@/components/SpectaclesStudioPanel';
import { ThreeSpectaclesStage } from '@/spectacles/threeSpectaclesStage';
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
import { VirtualBackgroundCompositor, preloadVirtualBgImage } from '@/backgrounds/backgroundCompositor';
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
import {
  detectDeviceCapabilities,
  DeviceCapabilityReport,
  getLiveHeapMb,
  resolvePerformanceProfile,
} from '@/camera/performanceOptimizer';
import { BackgroundRenderTicker } from '@/camera/backgroundTicker';
import {
  FloatingCameraController,
  FloatingControlAction,
  FloatingCorner,
  isDesktopCompanion,
} from '@/camera/floatingCameraManager';
import { faceLandmarkerService, MouthCalibrationStatus } from '@/face-tracking/faceLandmarkerService';
import { ExpressionSmoother, SmoothedExpressionState } from '@/animations/expressionSmoother';
import { ThreeMaskStage } from '@/rendering/threeMaskStage';
import { drawTrackingDebugOverlay } from '@/rendering/trackingDebugOverlay';
import { CompositedVideoRecorder, RecordingResult, triggerBlobDownload } from '@/recording/videoRecorder';
import { exportEditedVideo } from '@/export/videoExporter';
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

  // Pre-warm AI person segmentation & decode ALL custom background gallery & layer images BEFORE recording starts
  const activeBgCfg = project.backgroundConfig ?? DEFAULT_VIRTUAL_BACKGROUND;
  useEffect(() => {
    if (activeBgCfg.enabled && activeBgCfg.mode !== 'none' && !segInitTriggeredRef.current) {
      segInitTriggeredRef.current = true;
      void selfieSegmentationService.init();
    }
    if (activeBgCfg.customImageUrl) {
      preloadVirtualBgImage(activeBgCfg.customImageUrl);
    }
    (activeBgCfg.uploadedImages ?? []).forEach((item) => preloadVirtualBgImage(item.imageUrl));
    (activeBgCfg.layers ?? []).forEach((layer) => preloadVirtualBgImage(layer.imageUrl));
  }, [
    activeBgCfg.enabled,
    activeBgCfg.mode,
    activeBgCfg.customImageUrl,
    activeBgCfg.uploadedImages,
    activeBgCfg.layers,
  ]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const threeStageRef = useRef<ThreeMaskStage | null>(null);
  const threeSpectaclesStageRef = useRef<ThreeSpectaclesStage | null>(null);
  const bgCompositorRef = useRef<VirtualBackgroundCompositor>(new VirtualBackgroundCompositor());
  const frameStabilizerRef = useRef<CanvasFrameStabilizer>(new CanvasFrameStabilizer());
  const cameraEnhancerRef = useRef<CameraQualityEnhancer>(new CameraQualityEnhancer());
  const segInitTriggeredRef = useRef(false);
  const smootherRef = useRef<ExpressionSmoother>(new ExpressionSmoother());
  const eyeContactEngineRef = useRef<EyeContactEngine>(new EyeContactEngine());
  const recorderRef = useRef<CompositedVideoRecorder>(new CompositedVideoRecorder());
  const micAudioEngineRef = useRef<MicrophoneAudioEngine>(new MicrophoneAudioEngine());
  const micDragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const micDragModeRef = useRef<MicGizmoHit>(null);
  const draggingMicRef = useRef(false);
  const rafRef = useRef<number>(0);
  const loopTokenRef = useRef<number>(0);
  const bgTickerRef = useRef<BackgroundRenderTicker>(new BackgroundRenderTicker());
  const floatingCtrlRef = useRef<FloatingCameraController>(new FloatingCameraController());
  const [floatingOpen, setFloatingOpen] = useState(false);
  const floatingOpenRef = useRef(false);
  floatingOpenRef.current = floatingOpen;
  const [floatingAlwaysOnTop, setFloatingAlwaysOnTop] = useState(true);
  const [floatingModeLabel, setFloatingModeLabel] = useState<string>('');
  const cameraStartingRef = useRef<boolean>(false);
  const cleanupTrackListenersRef = useRef<(() => void) | null>(null);
  const debugMockRafRef = useRef<number>(0);
  const debugMockObjectUrlRef = useRef<string | null>(null);
  const uploadVideoInputRef = useRef<HTMLInputElement>(null);
  const uploadedObjectUrlRef = useRef<string | null>(null);
  const uploadExportAbortRef = useRef<AbortController | null>(null);
  const lastTrackedVideoTimeRef = useRef<number>(-1);
  const debugPoseRef = useRef<{ rollDeg: number; scale: number; shiftX: number; shiftY: number }>({
    rollDeg: 0,
    scale: 1,
    shiftX: 0,
    shiftY: 0,
  });

  const [inputMode, setInputMode] = useState<'idle' | 'camera' | 'upload'>('idle');
  const [uploadedVideo, setUploadedVideo] = useState<{
    file: File;
    name: string;
    sizeText: string;
    width: number;
    height: number;
    duration: number;
    objectUrl: string;
  } | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadPlaying, setUploadPlaying] = useState(false);
  const [uploadCurrentTime, setUploadCurrentTime] = useState(0);
  const [uploadDuration, setUploadDuration] = useState(0);
  const [uploadVolume, setUploadVolume] = useState(1);
  const [uploadMuted, setUploadMuted] = useState(false);
  const [preserveUploadAspect, setPreserveUploadAspect] = useState(true);
  const [uploadExportState, setUploadExportState] = useState<{
    active: boolean;
    progress: number;
    stage: string;
    error: string | null;
  }>({ active: false, progress: 0, stage: '', error: null });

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
  const [showBgStudio, setShowBgStudio] = useState(true);
  const [previewOriginalBg, setPreviewOriginalBg] = useState(false);
  const previewOriginalBgRef = useRef(previewOriginalBg);
  previewOriginalBgRef.current = previewOriginalBg;
  const [exportingMp4Rec, setExportingMp4Rec] = useState(false);
  const bgDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);
  const [showMicStudio, setShowMicStudio] = useState(false);
  const [showEyeContact, setShowEyeContact] = useState(false);
  const [showSpectacles, setShowSpectacles] = useState(false);
  const [showEffects, setShowEffects] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(true);
  const [showTrackingDebug, setShowTrackingDebug] = useState(false);
  const [deviceCaps] = useState<DeviceCapabilityReport>(() => detectDeviceCapabilities());
  const [performanceMode, setPerformanceMode] = useState<PerformanceMode>(
    settings.performanceMode ?? detectDeviceCapabilities().recommendedMode
  );
  const perfModeRef = useRef<PerformanceMode>(performanceMode);
  perfModeRef.current = performanceMode;
  const [showPerfPanel, setShowPerfPanel] = useState(false);
  const [perfTelemetry, setPerfTelemetry] = useState<{
    previewFps: number;
    recordingFps: number;
    aiMs: number;
    faceMs: number;
    segMs: number;
    droppedFrames: number;
    heapMb: number | null;
    delegate: 'GPU' | 'CPU';
    throttled: boolean;
  }>({
    previewFps: 0,
    recordingFps: 0,
    aiMs: 0,
    faceMs: 0,
    segMs: 0,
    droppedFrames: 0,
    heapMb: null,
    delegate: 'GPU',
    throttled: false,
  });
  const camFrameSeqRef = useRef<number>(0);
  const lastPresentedSeqRef = useRef<number>(-1);
  const missedFramesRef = useRef<number>(0);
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
  const recFpsRef = useRef(recFps);
  recFpsRef.current = recFps;
  const recResolutionRef = useRef(recResolution);
  recResolutionRef.current = recResolution;
  const showTrackingDebugRef = useRef(showTrackingDebug);
  showTrackingDebugRef.current = showTrackingDebug;
  const showMicStudioRef = useRef(showMicStudio);
  showMicStudioRef.current = showMicStudio;
  const inputModeRef = useRef(inputMode);
  inputModeRef.current = inputMode;
  const uploadedVideoRef = useRef(uploadedVideo);
  uploadedVideoRef.current = uploadedVideo;
  const preserveUploadAspectRef = useRef(preserveUploadAspect);
  preserveUploadAspectRef.current = preserveUploadAspect;

  const cleanupUploadedVideo = useCallback((resetMode = true) => {
    uploadExportAbortRef.current?.abort();
    uploadExportAbortRef.current = null;
    if (videoRef.current && inputModeRef.current === 'upload') {
      videoRef.current.pause();
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
    if (uploadedObjectUrlRef.current) {
      URL.revokeObjectURL(uploadedObjectUrlRef.current);
      uploadedObjectUrlRef.current = null;
    }
    setUploadedVideo(null);
    setUploadPlaying(false);
    setUploadCurrentTime(0);
    setUploadDuration(0);
    setUploadError(null);
    setUploadLoading(false);
    setUploadExportState({ active: false, progress: 0, stage: '', error: null });
    lastTrackedVideoTimeRef.current = -1;
    if (resetMode && inputModeRef.current === 'upload') {
      loopTokenRef.current += 1;
      cancelAnimationFrame(rafRef.current);
      frameStabilizerRef.current.reset();
      selfieSegmentationService.resetSmoothing();
      setInputMode('idle');
      setStreamResolution(null);
      setTrackerStatus('Idle');
      setTelemetry({
        faces: 0,
        faceState: null,
        mouthCalib: faceLandmarkerService.getCalibrationStatus(),
      });
    }
  }, []);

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
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    frameStabilizerRef.current.reset();
    setCameraActive(false);
    setCameraStreamState('inactive');
    if (inputModeRef.current === 'camera') {
      setInputMode('idle');
    }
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
    threeSpectaclesStageRef.current = new ThreeSpectaclesStage();
    return () => {
      loopTokenRef.current += 1;
      cancelAnimationFrame(rafRef.current);
      bgTickerRef.current.stop();
      void floatingCtrlRef.current.close();
      cancelAnimationFrame(debugMockRafRef.current);
      if (debugMockObjectUrlRef.current) {
        URL.revokeObjectURL(debugMockObjectUrlRef.current);
        debugMockObjectUrlRef.current = null;
      }
      uploadExportAbortRef.current?.abort();
      if (uploadedObjectUrlRef.current) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
        uploadedObjectUrlRef.current = null;
      }
      cleanupTrackListenersRef.current?.();
      cleanupTrackListenersRef.current = null;
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      frameStabilizerRef.current.reset();
      cameraEnhancerRef.current.dispose();
      threeStageRef.current?.dispose();
      threeSpectaclesStageRef.current?.dispose();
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

  useEffect(() => {
    const v = videoRef.current as (HTMLVideoElement & {
      requestVideoFrameCallback?: (
        cb: (now: number, meta: { presentedFrames?: number }) => void
      ) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    }) | null;
    if (!v || typeof v.requestVideoFrameCallback !== 'function' || inputMode === 'idle') {
      camFrameSeqRef.current = 0;
      lastPresentedSeqRef.current = -1;
      return;
    }
    let active = true;
    let cbId = 0;
    const onFrame = (_now: number, meta: { presentedFrames?: number }) => {
      if (!active) return;
      camFrameSeqRef.current += 1;
      if (typeof meta?.presentedFrames === 'number') {
        if (lastPresentedSeqRef.current >= 0) {
          const gap = Math.max(0, meta.presentedFrames - lastPresentedSeqRef.current - 1);
          missedFramesRef.current += gap;
        }
        lastPresentedSeqRef.current = meta.presentedFrames;
      }
      cbId = v.requestVideoFrameCallback!(onFrame);
    };
    cbId = v.requestVideoFrameCallback(onFrame);
    return () => {
      active = false;
      if (typeof v.cancelVideoFrameCallback === 'function' && cbId) {
        v.cancelVideoFrameCallback(cbId);
      }
    };
  }, [inputMode, cameraActive, uploadedVideo]);

  const startRenderLoop = useCallback(() => {
    const myToken = ++loopTokenRef.current;
    cancelAnimationFrame(rafRef.current);
    let lastTelemetryPush = 0;
    let lastPerfTelemetryPush = 0;
    let lastDetectMs = 0;
    let lastSegMs = 0;
    let lastAiCamSeq = -1;
    let rollingAiMs = 10;
    let lastFaceCostMs = 0;
    let lastSegCostMs = 0;
    let lastProcessedVideoTime = -1;
    let cachedFaces: SmoothedExpressionState[] = [];
    let cachedSegMask: SegmentationMaskFrame | null = null;
    let lastRawCount = 0;
    let lastReportedResKey = '';
    let resumeAttemptAt = 0;
    let prevTickMs = performance.now();
    let smoothFps = 30;
    let inBackgroundTicker = false;

    const tick = (now: number) => {
      if (loopTokenRef.current !== myToken) return;
      const dtMs = Math.max(1, now - prevTickMs);
      prevTickMs = now;
      smoothFps = smoothFps * 0.9 + Math.min(120, 1000 / dtMs) * 0.1;

      try {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const stage = threeStageRef.current;
        const isUploadMode = inputModeRef.current === 'upload';
        const sourceReady = isUploadMode
          ? Boolean(video && (video.currentSrc || video.src) && video.readyState >= 2)
          : isStreamVideoLive(streamRef.current);

        if (video && canvas && stage && sourceReady) {
          // Recover silently ONLY if browser paused live camera stream (never force-play user-paused uploaded video)
          if (!isUploadMode && video.paused && !video.ended && now - resumeAttemptAt > 500) {
            resumeAttemptAt = now;
            void video.play().catch(() => {});
          }

          const rawW = video.videoWidth;
          const rawH = video.videoHeight;
          if (rawW > 0 && rawH > 0) {
            const curProj = projectRef.current;
            let targetDims = getCanvasDimensionsForAspect(curProj.aspectRatio, recResolutionRef.current);
            if (isUploadMode && preserveUploadAspectRef.current) {
              const targetShort = RESOLUTION_MAP[recResolutionRef.current].height;
              const minSide = Math.min(rawW, rawH);
              const scale = Math.min(2.0, targetShort / Math.max(1, minSide));
              targetDims = {
                width: Math.max(2, Math.round((rawW * scale) / 2) * 2),
                height: Math.max(2, Math.round((rawH * scale) / 2) * 2),
              };
            }
            // Lock canvas resolution during recording so captureStream never resets frames
            const isRecording = recStateRef.current !== 'idle';
            const w = isRecording && canvas.width > 0 ? canvas.width : targetDims.width;
            const h = isRecording && canvas.height > 0 ? canvas.height : targetDims.height;

            const resKey = `${w}x${h}`;
            if (resKey !== lastReportedResKey) {
              lastReportedResKey = resKey;
              setStreamResolution({ width: w, height: h });
            }

            // Capture cover-cropped frame matching output aspect (16:9, 9:16, 1:1, 4:5, or original video aspect)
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
              const timeSec = isUploadMode ? video.currentTime || now / 1000 : now / 1000;

              // Lazy-load MediaPipe Selfie Segmentation the moment virtual background is enabled
              if (curBg.enabled && curBg.mode !== 'none' && !segInitTriggeredRef.current) {
                segInitTriggeredRef.current = true;
                void selfieSegmentationService.init();
              }

              // 1. Coordinated & Frame-Deduplicated AI Pipeline (skip duplicate webcam frames + adaptive throttling)
              const profile = resolvePerformanceProfile(perfModeRef.current, rollingAiMs, isRecording);
              const bypassBgForOriginalPreview = previewOriginalBgRef.current && recStateRef.current === 'idle';
              const needSeg = curBg.enabled && curBg.mode !== 'none' && !bypassBgForOriginalPreview;
              const curEyeContact = curProj.eyeContactConfig ?? DEFAULT_EYE_CONTACT_CONFIG;
              const curSpectacles = curProj.spectaclesConfig ?? DEFAULT_SPECTACLES_CONFIG;
              const needEyeContact =
                curEyeContact.enabled ||
                (curEyeContact.irisStyle !== 'original' && curEyeContact.irisIntensity > 0);
              const needFace = Boolean(curProj.activeMaskId) || needSeg || needEyeContact || curSpectacles.enabled;
              const videoTimeChanged =
                isUploadMode && Math.abs((video.currentTime || 0) - lastProcessedVideoTime) > 0.004;
              const rvfcActive = camFrameSeqRef.current > 0;
              const hasNewCameraFrame = isUploadMode
                ? videoTimeChanged
                : !rvfcActive || camFrameSeqRef.current !== lastAiCamSeq;

              let ranAiThisTick = false;
              const faceCooldownMs =
                lastFaceCostMs > 35
                  ? Math.max(
                      profile.faceIntervalMs,
                      Math.min(200, lastFaceCostMs * (perfModeRef.current === 'performance' ? 1.5 : 0.9))
                    )
                  : profile.faceIntervalMs;
              const segCooldownMs =
                lastSegCostMs > 45
                  ? Math.max(
                      profile.segIntervalMs,
                      Math.min(
                        420,
                        lastSegCostMs *
                          (perfModeRef.current === 'performance'
                            ? 1.8
                            : perfModeRef.current === 'balanced'
                              ? 1.2
                              : 0.7)
                      )
                    )
                  : profile.segIntervalMs;

              if (
                needFace &&
                (videoTimeChanged ||
                  (hasNewCameraFrame && now - lastDetectMs >= faceCooldownMs) ||
                  (!rvfcActive && now - lastDetectMs >= faceCooldownMs))
              ) {
                if (isUploadMode) {
                  lastProcessedVideoTime = video.currentTime || 0;
                }
                const f0 = performance.now();
                const rawFaces = faceLandmarkerService.detectVideoFrame(stabilizedVideo, now, {
                  mouthThreshold: curProj.maskCustomization.mouthThreshold,
                  maxSide: profile.faceMaxSide,
                });
                const fEnd = performance.now();
                lastFaceCostMs = fEnd - f0;
                lastDetectMs = fEnd;
                ranAiThisTick = true;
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
                lastFaceCostMs = 0;
              }

              if (
                needSeg &&
                (cachedSegMask === null ||
                  videoTimeChanged ||
                  (hasNewCameraFrame && now - lastSegMs >= segCooldownMs) ||
                  (!rvfcActive && now - lastSegMs >= segCooldownMs))
              ) {
                if (rvfcActive) {
                  lastAiCamSeq = camFrameSeqRef.current;
                }
                const s0 = performance.now();
                cachedSegMask = selfieSegmentationService.segmentFrame(
                  stabilizedVideo,
                  now,
                  curBg.edgeFeather,
                  cachedFaces,
                  false,
                  {
                    maxSide: profile.segMaxSide,
                    handIntervalMs: profile.handIntervalMs,
                    poseIntervalMs: profile.poseIntervalMs,
                    skipBilateral: profile.skipBilateral,
                  }
                );
                const sEnd = performance.now();
                lastSegCostMs = sEnd - s0;
                lastSegMs = sEnd;
                ranAiThisTick = true;
              } else if (!needSeg) {
                cachedSegMask = null;
                lastSegCostMs = 0;
                if (rvfcActive && ranAiThisTick) {
                  lastAiCamSeq = camFrameSeqRef.current;
                }
              }

              if (ranAiThisTick) {
                rollingAiMs = rollingAiMs * 0.8 + (lastFaceCostMs + lastSegCostMs) * 0.2;
              }

              // 2. Apply active filter CSS + Virtual Background Segmentation or stabilized Camera draw
              const preset = getFilterPresetById(curProj.activeFilterId);
              const effAdj = mergeAdjustments(curProj.colorAdjustments, preset);
              const cssFilter = buildFilterCssString(effAdj);

              const renderedBg = bypassBgForOriginalPreview
                ? false
                : bgCompositorRef.current.render(
                    ctx,
                    stabilizedVideo,
                    w,
                    h,
                    curBg,
                    cachedSegMask,
                    cssFilter,
                    isMirrored,
                    curZoom,
                    recStateRef.current === 'idle'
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

              // 2b. AI Eye Contact Correction & Optional Iris Appearance (composited into preview & recording)
              if (needEyeContact && cachedFaces.length > 0) {
                eyeContactEngineRef.current.apply(
                  ctx,
                  cachedFaces,
                  curEyeContact,
                  w,
                  h,
                  isMirrored,
                  curZoom
                );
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
                      leftEyeCenter: f.leftEyeCenter
                        ? {
                            x: 0.5 + (f.leftEyeCenter.x - 0.5) * curZoom,
                            y: 0.5 + (f.leftEyeCenter.y - 0.5) * curZoom,
                          }
                        : undefined,
                      rightEyeCenter: f.rightEyeCenter
                        ? {
                            x: 0.5 + (f.rightEyeCenter.x - 0.5) * curZoom,
                            y: 0.5 + (f.rightEyeCenter.y - 0.5) * curZoom,
                          }
                        : undefined,
                      noseBridge: f.noseBridge
                        ? {
                            x: 0.5 + (f.noseBridge.x - 0.5) * curZoom,
                            y: 0.5 + (f.noseBridge.y - 0.5) * curZoom,
                            z: f.noseBridge.z,
                          }
                        : undefined,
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
                  timeSec,
                  profile.maskMaxW
                );
                if (maskCanvas) {
                  ctx.drawImage(maskCanvas, 0, 0, w, h);
                }
              }

              // 3a. Render 3D Virtual Spectacles (compatible with Iris, Eye Contact & Masks)
              if (curSpectacles.enabled && zoomedFaces.length > 0 && threeSpectaclesStageRef.current) {
                const specCanvas = threeSpectaclesStageRef.current.renderSpectacles(
                  curSpectacles,
                  zoomedFaces,
                  w,
                  h,
                  isMirrored,
                  profile.maskMaxW
                );
                if (specCanvas) {
                  ctx.drawImage(specCanvas, 0, 0, w, h);
                }
                if (curSpectacles.debugOverlay && !isRecording) {
                  const dbg = threeSpectaclesStageRef.current.getLastDebugInfo();
                  if (dbg) {
                    ctx.save();
                    const drawCross = (pt: [number, number], color: string, label: string) => {
                      ctx.strokeStyle = color;
                      ctx.fillStyle = color;
                      ctx.lineWidth = 1.8;
                      ctx.beginPath();
                      ctx.arc(pt[0], pt[1], 5, 0, Math.PI * 2);
                      ctx.stroke();
                      ctx.beginPath();
                      ctx.moveTo(pt[0] - 8, pt[1]);
                      ctx.lineTo(pt[0] + 8, pt[1]);
                      ctx.moveTo(pt[0], pt[1] - 8);
                      ctx.lineTo(pt[0], pt[1] + 8);
                      ctx.stroke();
                      ctx.font = '600 10px ui-monospace, monospace';
                      ctx.fillText(label, pt[0] + 8, pt[1] - 6);
                    };
                    drawCross(dbg.leftEyePx, '#22d3ee', 'L-Eye');
                    drawCross(dbg.rightEyePx, '#22d3ee', 'R-Eye');
                    drawCross(dbg.noseBridgePx, '#34d399', 'Bridge');
                    drawCross(dbg.leftLensPx, '#fbbf24', 'L-Lens');
                    drawCross(dbg.rightLensPx, '#fbbf24', 'R-Lens');
                    drawCross(dbg.bridgePx, '#f59e0b', 'G-Bridge');
                    const spanPx = Math.hypot(
                      dbg.rightLensPx[0] - dbg.leftLensPx[0],
                      dbg.rightLensPx[1] - dbg.leftLensPx[1]
                    );
                    ctx.strokeStyle = 'rgba(251,191,36,0.75)';
                    ctx.setLineDash([4, 4]);
                    ctx.strokeRect(
                      Math.min(dbg.leftLensPx[0], dbg.rightLensPx[0]) - spanPx * 0.48,
                      Math.min(dbg.leftLensPx[1], dbg.rightLensPx[1]) - spanPx * 0.36,
                      spanPx * 1.96,
                      spanPx * 0.72
                    );
                    ctx.setLineDash([]);
                    ctx.fillStyle = 'rgba(15,23,42,0.82)';
                    ctx.fillRect(12, h - 38, 360, 26);
                    ctx.fillStyle = '#fde68a';
                    ctx.font = '600 11px ui-monospace, monospace';
                    ctx.fillText(
                      `Scale ${dbg.scale.toFixed(2)} | P:${dbg.pitchDeg.toFixed(1)}° Y:${dbg.yawDeg.toFixed(1)}° R:${dbg.rollDeg.toFixed(1)}°`,
                      20,
                      h - 21
                    );
                    ctx.restore();
                  }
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
              floatingCtrlRef.current.pushCanvasFrameIfElectron(canvas, now);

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

              if (now - lastPerfTelemetryPush > 260) {
                lastPerfTelemetryPush = now;
                const recStats = isRecording ? recorderRef.current.getRecordedStats() : null;
                setPerfTelemetry({
                  previewFps: Math.round(smoothFps),
                  recordingFps:
                    isRecording && recStats
                      ? Math.min(recFpsRef.current, Math.round(smoothFps))
                      : 0,
                  aiMs: Number((lastFaceCostMs + lastSegCostMs).toFixed(1)),
                  faceMs: Number(lastFaceCostMs.toFixed(1)),
                  segMs: Number(lastSegCostMs.toFixed(1)),
                  droppedFrames: missedFramesRef.current,
                  heapMb: getLiveHeapMb(),
                  delegate: selfieSegmentationService.getDelegate(),
                  throttled: profile.throttled,
                });
              }
            }
          }
        }
      } catch (err) {
        console.warn('Render frame warning:', err);
      }

      if (loopTokenRef.current === myToken) {
        const useBgTicker =
          (typeof document !== 'undefined' && document.hidden) ||
          floatingOpenRef.current ||
          recStateRef.current !== 'idle';
        if (useBgTicker) {
          if (!inBackgroundTicker) {
            inBackgroundTicker = true;
            bgTickerRef.current.start(recFpsRef.current, tick);
          }
        } else {
          if (inBackgroundTicker) {
            inBackgroundTicker = false;
            bgTickerRef.current.stop();
          }
          rafRef.current = requestAnimationFrame(tick);
        }
      } else if (inBackgroundTicker) {
        inBackgroundTicker = false;
        bgTickerRef.current.stop();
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
    // Switch cleanly from Mode B (Uploaded Video) -> Mode A (Live Camera)
    if (inputModeRef.current === 'upload') {
      cleanupUploadedVideo(true);
    }
    setUploadError(null);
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
        videoRef.current.removeAttribute('src');
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        await videoRef.current.play();
      }

      const devList = await enumerateMediaDevices();
      setDevices(devList);
      setCameraDiag(getCameraTrackDiagnostics(stream));
      micAudioEngineRef.current.attachInputStream(stream, false);
      micAudioEngineRef.current.setVolumeAndMute(curMicCfg.volume, curMicCfg.audioMuted);
      setMicTesting(false);
      setInputMode('camera');
      setMirrored((overrideFacing ?? facingMode) === 'user' ? settings.mirrorCameraDefault : false);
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
    setInputMode('camera');
    setCameraActive(true);
    setCameraStreamState('active');
    smootherRef.current.reset();
    startRenderLoop();
    setTrackerStatus('Initializing AI Face Tracking...');
    await faceLandmarkerService.init((msg) => setTrackerStatus(msg));
    setTrackerStatus('Tracking Active');
  };

  const handleTriggerUploadVideo = () => {
    setUploadError(null);
    uploadVideoInputRef.current?.click();
  };

  const handleUploadVideoSelected = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const allowedExts = new Set(['mp4', 'mov', 'webm', 'm4v']);
    const mime = (file.type || '').toLowerCase();
    const allowedMime =
      mime === 'video/mp4' ||
      mime === 'video/quicktime' ||
      mime === 'video/webm' ||
      mime === 'video/x-m4v' ||
      (mime === '' && allowedExts.has(ext));

    if (!allowedMime && !allowedExts.has(ext)) {
      const msg = 'Unsupported format. Please select an MP4, MOV, or WebM video file.';
      setUploadError(msg);
      showToast(msg);
      return;
    }

    setUploadLoading(true);
    setCameraError(null);

    // Switch cleanly from Mode A (Live Camera / Recording / Debug) -> Mode B (Uploaded Video)
    if (recState !== 'idle') {
      recorderRef.current.cancel();
      setRecState('idle');
      setRecElapsed(0);
    }
    stopCamera();
    cleanupUploadedVideo(false);

    const nextUrl = URL.createObjectURL(file);
    uploadedObjectUrlRef.current = nextUrl;

    try {
      const videoEl = videoRef.current;
      if (!videoEl) throw new Error('Video surface is not ready.');

      videoEl.srcObject = null;
      videoEl.src = nextUrl;
      videoEl.loop = false;
      videoEl.playsInline = true;
      videoEl.preload = 'auto';
      videoEl.volume = uploadVolume;
      videoEl.muted = uploadMuted;

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const done = (err?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          videoEl.removeEventListener('loadeddata', onLoaded);
          videoEl.removeEventListener('error', onErr);
          if (err) reject(err);
          else resolve();
        };
        const onLoaded = () => done();
        const onErr = () =>
          done(
            new Error(
              'Unable to decode this video file. Ensure it is a valid H.264/MP4, MOV, or WebM clip.'
            )
          );
        const timer = setTimeout(() => done(), 12000);
        if (videoEl.readyState >= 2) {
          done();
          return;
        }
        videoEl.addEventListener('loadeddata', onLoaded);
        videoEl.addEventListener('error', onErr);
        videoEl.load();
      });

      const vw = videoEl.videoWidth || 1280;
      const vh = videoEl.videoHeight || 720;
      const dur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 0;
      if (vw === 0 || vh === 0) {
        throw new Error('Could not read video dimensions from the selected file.');
      }

      const aspect = vw / vh;
      const closestAspect: AspectRatio =
        aspect < 0.68 ? '9:16' : aspect < 0.9 ? '4:5' : aspect < 1.25 ? '1:1' : '16:9';
      updateProject((p) => ({ ...p, aspectRatio: closestAspect }));

      const sizeMb = file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;

      setUploadedVideo({
        file,
        name: file.name,
        sizeText: sizeMb,
        width: vw,
        height: vh,
        duration: dur,
        objectUrl: nextUrl,
      });
      setPreserveUploadAspect(true);
      setUploadDuration(dur);
      setUploadCurrentTime(0);
      setMirrored(false);
      setCameraDiag(null);
      setLastRecording(null);
      setLastRecordedClipId(null);
      setSavedToProject(false);
      frameStabilizerRef.current.reset();
      smootherRef.current.reset();
      selfieSegmentationService.resetSmoothing();
      lastTrackedVideoTimeRef.current = 0;

      setInputMode('upload');
      startRenderLoop();

      // Initialize Face Landmarker immediately so uploaded video gets crisp real-time masks
      setTrackerStatus('Initializing AI Face Tracking...');
      await faceLandmarkerService.init((msg) => setTrackerStatus(msg));
      setTrackerStatus('Tracking Active');

      try {
        await videoEl.play();
        setUploadPlaying(true);
      } catch {
        // Fallback to muted autoplay if browser blocks unmuted playback on large file load
        videoEl.muted = true;
        setUploadMuted(true);
        await videoEl.play().catch(() => {});
        setUploadPlaying(!videoEl.paused);
      }

      showToast(`Loaded "${file.name}" (${vw}×${vh}) with AI Face Mask tracking!`);
    } catch (err) {
      if (uploadedObjectUrlRef.current === nextUrl) {
        URL.revokeObjectURL(nextUrl);
        uploadedObjectUrlRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.removeAttribute('src');
        videoRef.current.load();
      }
      setInputMode('idle');
      const msg = err instanceof Error ? err.message : 'Failed to load uploaded video.';
      setUploadError(msg);
      showToast(msg);
    } finally {
      setUploadLoading(false);
    }
  };

  const handleToggleUploadPlayPause = async () => {
    const v = videoRef.current;
    if (!v || inputMode !== 'upload') return;
    if (v.paused || v.ended) {
      if (v.ended) {
        v.currentTime = 0;
        smootherRef.current.reset();
      }
      v.volume = uploadVolume;
      v.muted = uploadMuted;
      await v.play().catch(() => {});
      setUploadPlaying(!v.paused);
    } else {
      v.pause();
      setUploadPlaying(false);
    }
  };

  const handleRestartUploadedVideo = async () => {
    const v = videoRef.current;
    if (!v || inputMode !== 'upload') return;
    v.currentTime = 0;
    lastTrackedVideoTimeRef.current = 0;
    smootherRef.current.reset();
    selfieSegmentationService.resetSmoothing();
    setUploadCurrentTime(0);
    await v.play().catch(() => {});
    setUploadPlaying(!v.paused);
  };

  const handleSeekUploadedVideo = (nextSec: number) => {
    const v = videoRef.current;
    if (!v || inputMode !== 'upload') return;
    const clamped = Math.max(0, Math.min(uploadDuration || v.duration || 0, nextSec));
    if (Math.abs(clamped - lastTrackedVideoTimeRef.current) > 0.35) {
      smootherRef.current.reset();
    }
    v.currentTime = clamped;
    lastTrackedVideoTimeRef.current = clamped;
    setUploadCurrentTime(clamped);
  };

  const handleUploadVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setUploadVolume(clamped);
    const nextMuted = clamped === 0;
    setUploadMuted(nextMuted);
    if (videoRef.current && inputMode === 'upload') {
      videoRef.current.volume = clamped;
      videoRef.current.muted = nextMuted;
    }
  };

  const handleToggleUploadMute = () => {
    const nextMuted = !uploadMuted;
    setUploadMuted(nextMuted);
    if (videoRef.current && inputMode === 'upload') {
      videoRef.current.muted = nextMuted;
    }
  };

  const handleSaveUploadedToEditor = async (openCutoutTab = false) => {
    if (!uploadedVideo) return;
    if (openCutoutTab) {
      setPipCollapsed(true);
      if (videoRef.current && inputMode === 'upload' && !videoRef.current.paused) {
        videoRef.current.pause();
        setUploadPlaying(false);
      }
      try {
        sessionStorage.setItem('facefx_open_cutout', '1');
      } catch {
        // ignore storage error
      }
    }
    const clip = await addRecordedClip(
      uploadedVideo.file,
      uploadedVideo.duration || 5,
      project.activeMaskId,
      true
    );
    updateProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === clip.id ? { ...c, flipH: mirrored } : c)),
      ...(openCutoutTab
        ? {
            aiCutout: {
              ...(p.aiCutout ?? DEFAULT_AI_CUTOUT_CONFIG),
              enabled: true,
            },
          }
        : {}),
    }));
  };

  const handleExportUploadedVideo = async () => {
    if (!uploadedVideo || uploadExportState.active) return;
    const wasPlaying = videoRef.current && !videoRef.current.paused;
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setUploadPlaying(false);
    }

    const abortCtrl = new AbortController();
    uploadExportAbortRef.current = abortCtrl;
    setUploadExportState({ active: true, progress: 2, stage: 'Preparing video export...', error: null });

    try {
      const curProj = projectRef.current;
      const dur = Math.max(0.2, uploadedVideo.duration || videoRef.current?.duration || 3);

      let outW: number | undefined;
      let outH: number | undefined;
      if (preserveUploadAspect) {
        const targetShort = RESOLUTION_MAP[recResolution].height;
        const minSide = Math.min(uploadedVideo.width, uploadedVideo.height);
        const scale = Math.min(2.0, targetShort / Math.max(1, minSide));
        outW = Math.max(2, Math.round((uploadedVideo.width * scale) / 2) * 2);
        outH = Math.max(2, Math.round((uploadedVideo.height * scale) / 2) * 2);
      }

      const clip: VideoClip = {
        id: `upload_export_${Date.now()}`,
        name: uploadedVideo.name,
        mediaKey: '',
        objectUrl: uploadedVideo.objectUrl,
        mimeType: uploadedVideo.file.type || 'video/mp4',
        sourceDuration: dur,
        trimStart: 0,
        trimEnd: dur,
        speed: 1,
        reversed: false,
        volume: uploadMuted ? 0 : uploadVolume,
        muted: uploadMuted,
        layer: 0,
        flipH: mirrored,
        rotate: 0,
        crop: { x: 0, y: 0, width: 1, height: 1 },
        transitionIn: 'none',
        transitionDuration: 0,
        opacity: 1,
        appliedMaskId: curProj.activeMaskId,
      };

      const res = await exportEditedVideo({
        settings: {
          resolution: recResolution,
          fps: recFps,
          format: 'mp4',
          quality: 'high',
          includeMasks: true,
          includeFilters: true,
          includeFrames: true,
          includeText: false,
          includeStickers: false,
          includeTransitions: false,
          includeBackgroundMusic: false,
          includeOriginalAudio: !uploadMuted,
          includeCleanedAudio: false,
          filename: `facefx-${uploadedVideo.name.replace(/\.[^.]+$/, '')}`,
        },
        aspectRatio: curProj.aspectRatio,
        customWidth: outW,
        customHeight: outH,
        clips: [clip],
        audioTracks: [],
        activeMaskId: curProj.activeMaskId,
        maskCustomization: curProj.maskCustomization,
        cameraEnhance: curProj.cameraEnhance ?? DEFAULT_CAMERA_ENHANCE_CONFIG,
        backgroundConfig: curProj.backgroundConfig ?? DEFAULT_VIRTUAL_BACKGROUND,
        microphoneConfig: curProj.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG,
        mirrored,
        zoom,
        highPrecisionMaskTracking: true,
        activeFilterId: curProj.activeFilterId,
        colorAdjustments: curProj.colorAdjustments,
        frameConfig: curProj.frameConfig,
        visualEffects: curProj.visualEffects,
        overlays: [],
        noiseRemoval: curProj.noiseRemoval,
        cleanedAudioUrl: null,
        muteOriginalVideoAudio: uploadMuted,
        onProgress: (percent, stage) => {
          setUploadExportState({ active: true, progress: percent, stage, error: null });
        },
        abortSignal: abortCtrl.signal,
      });

      const recordedResult: RecordingResult = {
        blob: res.blob,
        objectUrl: res.objectUrl,
        mimeType: res.mimeType,
        durationSec: res.durationSec,
      };
      setLastRecording(recordedResult);
      setUploadExportState({ active: false, progress: 100, stage: 'Export ready!', error: null });

      try {
        const saved = await addRecordedClip(
          res.blob,
          res.durationSec,
          curProj.activeMaskId,
          false
        );
        setLastRecordedClipId(saved.id);
        setSavedToProject(true);
      } catch {
        // Preview & download still succeed even if IndexedDB quota is full
      }
      showToast(`Exported processed video (${res.width}×${res.height}) with mask & audio!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed.';
      setUploadExportState({ active: false, progress: 0, stage: '', error: msg });
      showToast(msg);
    } finally {
      uploadExportAbortRef.current = null;
      if (wasPlaying && videoRef.current && inputModeRef.current === 'upload') {
        void videoRef.current.play().catch(() => {});
      }
    }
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
    if (!canvas || (!cameraActive && inputMode !== 'upload')) return;
    captureCanvasPhoto(canvas, `facefx-${project.activeMaskId || 'photo'}-${Date.now()}.png`);
    showToast('Photo captured and downloaded!');
  };

  const handleStartRecording = () => {
    const canvas = canvasRef.current;
    if (!canvas || !cameraActive) return;
    if (previewOriginalBgRef.current) {
      setPreviewOriginalBg(false);
    }
    setLastRecording(null);
    setLastRecordedClipId(null);
    setSavedToProject(false);
    try {
      const processedAudioStream = micAudioEngineRef.current.getRecordingAudioStream(streamRef.current);
      const profile = resolvePerformanceProfile(perfModeRef.current, 10, true);
      const targetBitrate = Math.round(REC_BITRATE_MAP[recResolution] * profile.bitrateScale);
      missedFramesRef.current = 0;
      recorderRef.current.start(canvas, processedAudioStream, recFps, targetBitrate, true);
      setRecState('recording');
      setRecElapsed(0);
      showToast(
        projectRef.current.backgroundConfig?.enabled && projectRef.current.backgroundConfig.mode !== 'none'
          ? 'Recording started with AI background replacement & effects'
          : 'Recording started with applied mask, mic & effects'
      );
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
    if (!canvas || !isActiveView) return;
    const rect = canvas.getBoundingClientRect();
    const curMicCfg = projectRef.current.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
    if (curMicCfg.enabled && !curMicCfg.locked) {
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
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }
    }

    // Allow direct mouse/touch drag on live camera canvas to reposition active background layer BEFORE recording
    const curBg = projectRef.current.backgroundConfig ?? DEFAULT_VIRTUAL_BACKGROUND;
    if (
      curBg.enabled &&
      (curBg.mode === 'custom-image' || curBg.mode === 'preset') &&
      !previewOriginalBgRef.current
    ) {
      const layers = curBg.layers ?? [];
      const activeLyr =
        curBg.mode === 'custom-image' && layers.length > 0
          ? layers.find((l) => l.id === curBg.activeLayerId) ?? layers[layers.length - 1]
          : null;
      bgDragRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        startOffsetX: activeLyr ? activeLyr.offsetX : curBg.offsetX ?? 0,
        startOffsetY: activeLyr ? activeLyr.offsetY : curBg.offsetY ?? 0,
      };
      const targetLayerId = activeLyr?.id ?? null;
      const onWinMove = (ev: PointerEvent) => {
        const drag = bgDragRef.current;
        if (!drag || !canvasRef.current) return;
        const r = canvasRef.current.getBoundingClientRect();
        const dxPct = ((ev.clientX - drag.startClientX) / Math.max(1, r.width)) * 100;
        const dyPct = ((ev.clientY - drag.startClientY) / Math.max(1, r.height)) * 100;
        const nextX = Math.max(-100, Math.min(100, Math.round(drag.startOffsetX + dxPct)));
        const nextY = Math.max(-100, Math.min(100, Math.round(drag.startOffsetY + dyPct)));
        updateProject((p) => {
          const prevBg = p.backgroundConfig ?? DEFAULT_VIRTUAL_BACKGROUND;
          if (targetLayerId && (prevBg.layers?.length ?? 0) > 0) {
            return {
              ...p,
              backgroundConfig: {
                ...prevBg,
                layers: (prevBg.layers ?? []).map((l) =>
                  l.id === targetLayerId ? { ...l, offsetX: nextX, offsetY: nextY } : l
                ),
              },
            };
          }
          return {
            ...p,
            backgroundConfig: {
              ...prevBg,
              offsetX: nextX,
              offsetY: nextY,
            },
          };
        });
      };
      const onWinUp = () => {
        window.removeEventListener('pointermove', onWinMove);
        window.removeEventListener('pointerup', onWinUp);
        window.removeEventListener('pointercancel', onWinUp);
        bgDragRef.current = null;
      };
      window.addEventListener('pointermove', onWinMove);
      window.addEventListener('pointerup', onWinUp);
      window.addEventListener('pointercancel', onWinUp);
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

  const handleDownloadRecording = async () => {
    if (!lastRecording || exportingMp4Rec) return;
    if (lastRecording.mimeType.includes('mp4')) {
      triggerBlobDownload(lastRecording.blob, `facefx-recording-${Date.now()}.mp4`);
      showToast('Downloading recorded MP4 video...');
      return;
    }
    setExportingMp4Rec(true);
    try {
      const dims = getCanvasDimensionsForAspect(project.aspectRatio, recResolution);
      const rawClip: VideoClip = {
        id: 'rec_dl',
        name: 'recording',
        mediaKey: 'rec_dl',
        objectUrl: lastRecording.objectUrl,
        mimeType: lastRecording.mimeType || 'video/webm',
        sourceDuration: lastRecording.durationSec,
        trimStart: 0,
        trimEnd: lastRecording.durationSec,
        speed: 1,
        rotate: 0,
        flipH: false,
        reversed: false,
        crop: { x: 0, y: 0, width: 1, height: 1 },
        volume: 1,
        muted: false,
        layer: 0,
        opacity: 1,
        transitionIn: 'none',
        transitionDuration: 0.4,
      };
      const out = await exportEditedVideo({
        settings: {
          resolution: recResolution,
          fps: recFps,
          format: 'mp4',
          quality: 'high',
          includeMasks: false,
          includeFilters: false,
          includeFrames: false,
          includeText: false,
          includeStickers: false,
          includeTransitions: false,
          includeBackgroundMusic: false,
          includeOriginalAudio: true,
          includeCleanedAudio: false,
          filename: `facefx-recording-${Date.now()}`,
        },
        aspectRatio: project.aspectRatio,
        customWidth: dims.width,
        customHeight: dims.height,
        clips: [rawClip],
        audioTracks: [],
        activeMaskId: null,
        maskCustomization: project.maskCustomization,
        activeFilterId: null,
        colorAdjustments: DEFAULT_COLOR_ADJUSTMENTS,
        frameConfig: project.frameConfig,
        visualEffects: project.visualEffects,
        overlays: [],
        noiseRemoval: project.noiseRemoval,
        cleanedAudioUrl: null,
        muteOriginalVideoAudio: false,
        onProgress: () => {},
        abortSignal: new AbortController().signal,
      });
      triggerBlobDownload(out.blob, `facefx-recording-${Date.now()}.${out.actualFormat}`);
      showToast(`Downloaded recorded ${out.actualFormat.toUpperCase()} video!`);
    } catch {
      const ext = lastRecording.mimeType.includes('mp4') ? 'mp4' : 'webm';
      triggerBlobDownload(lastRecording.blob, `facefx-recording-${Date.now()}.${ext}`);
      showToast('Saving recorded video to your Downloads folder...');
    } finally {
      setExportingMp4Rec(false);
    }
  };

  const filteredMasks = MASK_CATALOG;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = Math.floor(sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Sync live state to Electron / Document PiP Floating Camera Window
  useEffect(() => {
    if (!floatingOpen) return;
    const activeMask = getMaskById(project.activeMaskId);
    floatingCtrlRef.current.updateState({
      recState,
      recElapsed,
      cameraActive,
      micMuted: Boolean(activeMicConfig.audioMuted),
      alwaysOnTop: floatingAlwaysOnTop,
      compact: true,
      hasLastRecording: Boolean(lastRecording),
      activeMaskName: activeMask?.name ?? null,
    });
  }, [
    floatingOpen,
    recState,
    recElapsed,
    cameraActive,
    activeMicConfig.audioMuted,
    floatingAlwaysOnTop,
    lastRecording,
    project.activeMaskId,
  ]);

  const floatingActionRef = useRef<(act: FloatingControlAction) => void>(() => {});
  floatingActionRef.current = (action: FloatingControlAction) => {
    if (action === 'record-start') {
      handleStartRecording();
    } else if (action === 'record-pause' || action === 'record-resume') {
      handlePauseResume();
    } else if (action === 'record-stop') {
      void handleStopRecording();
    } else if (action === 'toggle-camera') {
      if (cameraActive) stopCamera();
      else void handleStartCamera();
    } else if (action === 'toggle-mic') {
      updateProject((p) => {
        const cur = p.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;
        return { ...p, microphoneConfig: { ...cur, audioMuted: !cur.audioMuted } };
      });
    } else if (action === 'download-mp4') {
      void handleDownloadRecording();
    } else if (action === 'close-floating') {
      void floatingCtrlRef.current.close();
      setFloatingOpen(false);
    }
  };

  const handleToggleFloatingCamera = async () => {
    if (floatingOpen) {
      await floatingCtrlRef.current.close();
      setFloatingOpen(false);
      setFloatingModeLabel('');
      showToast('Floating Camera closed');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || !previewActive) {
      showToast('Start Camera or Upload Video first to launch Floating Camera');
      return;
    }
    try {
      const activeMask = getMaskById(project.activeMaskId);
      const mode = await floatingCtrlRef.current.open(
        canvas,
        recFps,
        {
          recState,
          recElapsed,
          cameraActive,
          micMuted: Boolean(activeMicConfig.audioMuted),
          alwaysOnTop: floatingAlwaysOnTop,
          compact: true,
          hasLastRecording: Boolean(lastRecording),
          activeMaskName: activeMask?.name ?? null,
        },
        (act) => floatingActionRef.current(act),
        () => {
          setFloatingOpen(false);
          setFloatingModeLabel('');
        }
      );
      setFloatingOpen(true);
      setFloatingModeLabel(
        mode === 'electron' ? 'OS Native Always-on-Top' : mode === 'doc-pip' ? 'Document PiP' : 'Video PiP'
      );
      showToast(
        mode === 'electron'
          ? 'Native OS Always-on-Top Floating Camera active!'
          : 'Floating Picture-in-Picture Camera active above other apps!'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Floating Camera');
    }
  };

  const handleSnapFloatingCorner = async (corner: FloatingCorner) => {
    await floatingCtrlRef.current.snapCorner(corner);
  };

  const showFloatingPip =
    !isActiveView &&
    (cameraActive ||
      cameraLoading ||
      inputMode === 'upload' ||
      (hasActivatedCameraTab && currentNav !== 'backgrounds'));
  const previewActive = cameraActive || (inputMode === 'upload' && Boolean(uploadedVideo));

  return (
    <div className={isActiveView ? 'max-w-7xl mx-auto p-3 sm:p-5 lg:p-6 space-y-5' : ''}>
      {/* Hidden Uploaded Video File Input */}
      <input
        ref={uploadVideoInputRef}
        type="file"
        accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
        data-testid="upload-video-input"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleUploadVideoSelected(f);
        }}
      />

      {/* Top Camera Control Strip */}
      {isActiveView ? (
        <div className="glass-panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {!cameraActive ? (
              <button
                onClick={() => handleStartCamera()}
                disabled={cameraLoading || uploadLoading}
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
              onClick={handleTriggerUploadVideo}
              disabled={uploadLoading || cameraLoading || recState !== 'idle' || uploadExportState.active}
              title="Upload an MP4, MOV, or WebM video to apply AI Face Masks & Effects"
              className={`px-4 py-2.5 rounded-xl border text-sm font-semibold flex items-center gap-2 transition disabled:opacity-55 ${
                inputMode === 'upload'
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 shadow-lg'
                  : 'bg-white/5 hover:bg-white/10 border-white/15 hover:border-cyan-400/45 text-zinc-100'
              }`}
            >
              {uploadLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
              ) : (
                <Upload className="w-4 h-4 text-cyan-400" />
              )}
              <span>{uploadLoading ? 'Loading Video...' : 'Upload Video'}</span>
            </button>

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
              data-testid="floating-camera-btn"
              onClick={() => void handleToggleFloatingCamera()}
              title="Open Always-on-Top Floating Camera Window above other desktop apps"
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
                floatingOpen
                  ? 'bg-violet-500/25 border-violet-400/60 text-violet-100 shadow-neon'
                  : 'bg-white/5 border-white/10 text-zinc-200 hover:bg-white/10'
              }`}
            >
              <PictureInPicture2 className="w-4 h-4 text-violet-300" />
              <span className="hidden sm:inline">
                {floatingOpen ? 'Close Floating Cam' : 'Floating Camera'}
              </span>
            </button>

            <button
              data-testid="set-background-btn"
              onClick={() => setShowBgStudio((b) => !b)}
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
                showBgStudio || (project.backgroundConfig?.enabled && project.backgroundConfig.mode !== 'none')
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-neon'
                  : 'bg-white/5 border-white/10 text-zinc-200 hover:bg-white/10'
              }`}
            >
              <ImageIcon className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">Set Background</span>
            </button>

            <button
              data-testid="eye-contact-btn"
              onClick={() => setShowEyeContact((v) => !v)}
              title="AI Eye Contact Correction & Virtual Camera Gaze"
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                showEyeContact || (project.eyeContactConfig ?? DEFAULT_EYE_CONTACT_CONFIG).enabled
                  ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <Eye className="w-4 h-4 text-cyan-300" />
              <span className="hidden sm:inline">Eye Contact</span>
            </button>

            <button
              data-testid="spectacles-btn"
              onClick={() => {
                const cur = project.spectaclesConfig ?? DEFAULT_SPECTACLES_CONFIG;
                if (!showSpectacles && !cur.enabled) {
                  updateProject((p) => ({
                    ...p,
                    spectaclesConfig: { ...(p.spectaclesConfig ?? DEFAULT_SPECTACLES_CONFIG), enabled: true },
                  }));
                }
                setShowSpectacles((v) => !v);
              }}
              title="3D Virtual Spectacles & Glasses Studio"
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                showSpectacles || (project.spectaclesConfig ?? DEFAULT_SPECTACLES_CONFIG).enabled
                  ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <Glasses className="w-4 h-4 text-amber-300" />
              <span className="hidden sm:inline">Spectacles</span>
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
              data-testid="performance-settings-btn"
              onClick={() => setShowPerfPanel((p) => !p)}
              title="Smart Performance Settings & Live Telemetry"
              className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                showPerfPanel
                  ? 'bg-violet-500/20 border-violet-400/45 text-violet-100'
                  : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Gauge className="w-4 h-4 text-violet-300" />
              <span className="hidden sm:inline">Performance</span>
              {previewActive && perfTelemetry.previewFps > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-mono text-emerald-300">
                  {perfTelemetry.previewFps}fps
                </span>
              )}
            </button>

            <button
              onClick={handleCalibrateNeutralMouth}
              disabled={!previewActive}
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
              disabled={recState !== 'idle' || uploadExportState.active}
              onChange={(e) => {
                setPreserveUploadAspect(false);
                updateProject((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }));
              }}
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

      {/* Always-on-Top Floating Camera Status & Corner Snap Strip */}
      {isActiveView && floatingOpen && (
        <div
          data-testid="floating-camera-status-bar"
          className="glass-panel rounded-2xl px-4 py-2.5 border border-violet-500/40 bg-violet-950/20 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-semibold text-violet-100">
              {isDesktopCompanion()
                ? 'Native OS Always-on-Top Window Active'
                : `Browser ${floatingModeLabel || 'Picture-in-Picture'} Active`}
            </span>
            <span className="text-zinc-400 hidden sm:inline">
              {isDesktopCompanion()
                ? '— Stays above full-screen Chrome, ChatGPT, YouTube, VS Code & Word'
                : '— For full-screen Windows overlay above Chrome/ChatGPT, launch FaceFX-Desktop.cmd'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              data-testid="floating-pin-btn"
              onClick={async () => {
                const next = await floatingCtrlRef.current.setAlwaysOnTop(!floatingAlwaysOnTop);
                setFloatingAlwaysOnTop(next);
              }}
              className={`px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1 ${
                floatingAlwaysOnTop
                  ? 'bg-violet-500/25 border-violet-400/50 text-violet-100'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <Pin className="w-3 h-3" />
              Always on Top: {floatingAlwaysOnTop ? 'ON' : 'OFF'}
            </button>
            {(
              [
                ['top-left', 'TL'],
                ['top-right', 'TR'],
                ['bottom-left', 'BL'],
                ['bottom-right', 'BR'],
              ] as const
            ).map(([corner, label]) => (
              <button
                key={corner}
                onClick={() => void handleSnapFloatingCorner(corner)}
                className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-zinc-200 font-mono"
                title={`Snap Floating Window to ${corner}`}
              >
                {label}
              </button>
            ))}
            <button
              onClick={() => void handleToggleFloatingCamera()}
              className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 font-medium"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Inline Upload Error Alert (when replacing video while preview active) */}
      {isActiveView && previewActive && uploadError && (
        <div
          data-testid="upload-error-banner"
          className="rounded-xl px-4 py-2.5 bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-center justify-between gap-2"
        >
          <span>{uploadError}</span>
          <button
            onClick={() => setUploadError(null)}
            className="text-red-300 hover:text-white p-0.5"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Camera Viewport + Optional Customization / Recording Preview */}
      <div className={isActiveView ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start' : ''}>
        <div className={isActiveView ? `${showCustomize || lastRecording ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4` : ''}>
          <div
            data-testid="live-camera-viewport"
            style={
              isActiveView && inputMode === 'upload' && uploadedVideo && preserveUploadAspect
                ? {
                    aspectRatio: `${uploadedVideo.width} / ${uploadedVideo.height}`,
                    maxHeight: '70vh',
                    width: '100%',
                    maxWidth: uploadedVideo.height > uploadedVideo.width ? '440px' : undefined,
                  }
                : undefined
            }
            className={
              isActiveView
                ? `relative rounded-3xl overflow-hidden border border-white/10 bg-[#05050a] flex items-center justify-center shadow-2xl mx-auto ${
                    inputMode === 'upload' && preserveUploadAspect
                      ? ''
                      : project.aspectRatio === '9:16'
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
              muted={inputMode !== 'upload' || uploadMuted}
              onLoadedMetadata={() => {
                const v = videoRef.current;
                if (v && inputModeRef.current === 'upload' && Number.isFinite(v.duration)) {
                  setUploadDuration(v.duration);
                }
              }}
              onTimeUpdate={() => {
                const v = videoRef.current;
                if (v && inputModeRef.current === 'upload') {
                  setUploadCurrentTime(v.currentTime);
                }
              }}
              onPlay={() => {
                if (inputModeRef.current === 'upload') setUploadPlaying(true);
              }}
              onPause={() => {
                if (inputModeRef.current === 'upload') setUploadPlaying(false);
              }}
              onEnded={() => {
                if (inputModeRef.current === 'upload') setUploadPlaying(false);
              }}
              onSeeked={() => {
                const v = videoRef.current;
                if (v && inputModeRef.current === 'upload') {
                  setUploadCurrentTime(v.currentTime);
                  lastTrackedVideoTimeRef.current = v.currentTime;
                }
              }}
              className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              style={{
                opacity:
                  previewActive && !(project.backgroundConfig?.enabled && project.backgroundConfig.mode === 'transparent')
                    ? 0.02
                    : 0,
                zIndex: 0,
              }}
            />

            {/* Live Composited AR Canvas (Camera or Uploaded Video + Virtual BG + 3D Mask + Mic + Filter + Frame) */}
            <canvas
              ref={canvasRef}
              data-testid="live-camera-canvas"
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
                previewActive ? 'block' : 'hidden'
              } ${
                activeMicConfig.enabled
                  ? draggingMic
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : project.backgroundConfig?.enabled &&
                      (project.backgroundConfig.mode === 'custom-image' ||
                        project.backgroundConfig.mode === 'preset')
                    ? 'cursor-grab active:cursor-grabbing touch-none'
                    : ''
              }`}
            />

            {/* Persistent Floating Dock Controls when browsing AI Masks or other tabs */}
            {showFloatingPip && (
              <div className="absolute top-0 left-0 right-0 z-30 h-11 px-2.5 bg-gradient-to-b from-black/85 via-black/65 to-transparent flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      inputMode === 'upload'
                        ? 'bg-cyan-400'
                        : cameraActive
                          ? cameraStreamState === 'active'
                            ? 'bg-emerald-400'
                            : 'bg-red-400'
                          : cameraStreamState === 'starting'
                            ? 'bg-amber-400'
                            : 'bg-zinc-500'
                    }`}
                  />
                  <span className="text-[11px] font-semibold text-white truncate">
                    {inputMode === 'upload'
                      ? uploadedVideo?.name || 'Uploaded Video'
                      : cameraActive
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

            {!previewActive && isActiveView && (
              <>
                {activeBgCfg.enabled && activeBgCfg.mode === 'custom-image' && (activeBgCfg.layers?.length ?? 0) > 0
                  ? (activeBgCfg.layers ?? [])
                      .filter((l) => l.visible && l.imageUrl)
                      .map((layer) => (
                        <img
                          key={layer.id}
                          src={layer.imageUrl}
                          alt={layer.name}
                          className={`absolute inset-0 w-full h-full pointer-events-none ${
                            layer.fitMode === 'fit' ? 'object-contain' : 'object-cover'
                          }`}
                          style={{
                            opacity: (layer.opacity / 100) * 0.9,
                            transform: `translate(${layer.offsetX}%, ${layer.offsetY}%) rotate(${layer.rotation}deg) scale(${layer.zoom})`,
                          }}
                        />
                      ))
                  : activeBgCfg.enabled &&
                      activeBgCfg.mode === 'custom-image' &&
                      activeBgCfg.customImageUrl && (
                        <img
                          src={activeBgCfg.customImageUrl}
                          alt={activeBgCfg.customImageName || 'Selected Pre-Recording Background'}
                          className={`absolute inset-0 w-full h-full pointer-events-none opacity-85 ${
                            activeBgCfg.fitMode === 'fit' ? 'object-contain' : 'object-cover'
                          }`}
                        />
                      )}
                {activeBgCfg.enabled && activeBgCfg.mode === 'custom-color' && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: activeBgCfg.customColor }}
                  />
                )}
                <div className="relative z-20 text-center p-6 sm:p-8 max-w-lg rounded-2xl bg-black/65 backdrop-blur-md border border-white/10 space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs text-zinc-200">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        cameraStreamState === 'starting' || uploadLoading
                          ? 'bg-amber-400'
                          : activeBgCfg.enabled && activeBgCfg.mode !== 'none'
                            ? 'bg-emerald-400'
                            : 'bg-zinc-500'
                      }`}
                    />
                    <span>
                      {uploadLoading
                        ? 'Loading Uploaded Video...'
                        : cameraStreamState === 'starting'
                          ? 'Camera Starting...'
                          : activeBgCfg.enabled && activeBgCfg.mode !== 'none'
                            ? 'Pre-Recording Background Selected • Start Camera to Preview Live'
                            : 'Camera Ready — Choose Background Below & Start Camera'}
                    </span>
                  </div>
                  <div className="w-14 h-14 rounded-2xl neon-gradient-btn mx-auto flex items-center justify-center shadow-neon">
                    <Camera className="w-7 h-7 text-white" />
                  </div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Ready for Real-Time AI Background &amp; Masks
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-300">
                    Select or upload your background picture below, click <strong className="text-white">Start Camera</strong> to preview yourself in front of it, then record and download.
                  </p>
                  {(cameraError || uploadError) && (
                    <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200">
                      {uploadError || cameraError}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      onClick={() => handleStartCamera()}
                      disabled={cameraLoading || uploadLoading}
                      className="px-6 py-3 rounded-2xl neon-gradient-btn text-white font-semibold text-sm shadow-neon inline-flex items-center gap-2"
                    >
                      <Camera className="w-4 h-4" />
                      {cameraLoading ? 'Requesting Permission...' : 'Start Camera'}
                    </button>
                    <button
                      onClick={handleTriggerUploadVideo}
                      disabled={cameraLoading || uploadLoading}
                      className="px-6 py-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm inline-flex items-center gap-2 transition"
                    >
                      <Upload className="w-4 h-4 text-cyan-400" />
                      {uploadLoading ? 'Loading Video...' : 'Upload Video'}
                    </button>
                  </div>
                </div>
              </>
            )}

            {!previewActive && showFloatingPip && !pipCollapsed && (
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
            {previewActive && isActiveView && (
              <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    data-testid="camera-status-indicator"
                    className="px-3 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-xs flex items-center gap-2"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        inputMode === 'upload'
                          ? 'bg-cyan-400'
                          : cameraStreamState === 'active'
                            ? 'bg-emerald-400'
                            : cameraStreamState === 'interrupted'
                              ? 'bg-red-400'
                              : 'bg-amber-400'
                      }`}
                    />
                    <span className="text-white font-semibold">
                      {inputMode === 'upload'
                        ? 'Uploaded Video'
                        : cameraStreamState === 'active'
                          ? 'Camera Active'
                          : cameraStreamState === 'interrupted'
                            ? 'Camera Signal Interrupted'
                            : 'Camera Starting'}
                    </span>
                    {streamResolution && (
                      <span className="text-zinc-400 font-mono text-[11px]">
                        • {streamResolution.width}×{streamResolution.height}
                        {inputMode === 'camera' && cameraDiag && cameraDiag.width > 0
                          ? ` (Cam ${cameraDiag.width}×${cameraDiag.height}${cameraDiag.focusMode === 'continuous' ? ' · AF' : ''})`
                          : ''}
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
            {previewActive && isActiveView && showTelemetry && telemetry.faceState && (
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

          {/* Uploaded Video Playback, Seek Timeline, Volume & Mode Controls */}
          {isActiveView && inputMode === 'upload' && uploadedVideo && (
            <div
              data-testid="uploaded-video-controls"
              className="glass-panel rounded-2xl p-3.5 border border-cyan-500/30 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Film className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="font-semibold text-white truncate max-w-[240px]">
                    {uploadedVideo.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-300 font-mono text-[11px]">
                    {uploadedVideo.width}×{uploadedVideo.height} · {uploadedVideo.sizeText}
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-zinc-300 cursor-pointer ml-1">
                    <input
                      type="checkbox"
                      checked={preserveUploadAspect}
                      onChange={(e) => setPreserveUploadAspect(e.target.checked)}
                    />
                    Keep Original Aspect
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleTriggerUploadVideo}
                    disabled={uploadExportState.active}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-zinc-100 font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
                    Upload Another
                  </button>
                  <button
                    onClick={() => cleanupUploadedVideo(true)}
                    disabled={uploadExportState.active}
                    className="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Video
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => void handleToggleUploadPlayPause()}
                  data-testid="upload-play-pause-btn"
                  className="px-4 py-2 rounded-xl neon-gradient-btn text-white text-xs font-semibold flex items-center gap-1.5 shadow-neon"
                >
                  {uploadPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {uploadPlaying ? 'Pause' : 'Play'}
                </button>

                <button
                  onClick={() => void handleRestartUploadedVideo()}
                  data-testid="upload-restart-btn"
                  title="Restart video from 00:00"
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restart
                </button>

                <div className="flex-1 min-w-[180px] flex items-center gap-2.5">
                  <span className="font-mono text-xs text-cyan-300 shrink-0">
                    {formatTimer(uploadCurrentTime)}
                  </span>
                  <input
                    type="range"
                    data-testid="upload-seek-slider"
                    min={0}
                    max={Math.max(0.1, uploadDuration)}
                    step={0.01}
                    value={Math.min(uploadCurrentTime, Math.max(0.1, uploadDuration))}
                    onChange={(e) => handleSeekUploadedVideo(parseFloat(e.target.value))}
                    className="w-full h-1.5 bg-white/15 rounded-lg cursor-pointer accent-cyan-400"
                  />
                  <span className="font-mono text-xs text-zinc-400 shrink-0">
                    {formatTimer(uploadDuration)}
                  </span>
                </div>

                <div className="flex items-center gap-2 min-w-[125px]">
                  <button
                    onClick={handleToggleUploadMute}
                    title={uploadMuted ? 'Unmute Video Audio' : 'Mute Video Audio'}
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200"
                  >
                    {uploadMuted || uploadVolume === 0 ? (
                      <VolumeX className="w-3.5 h-3.5 text-red-400" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={uploadMuted ? 0 : uploadVolume}
                    onChange={(e) => handleUploadVolumeChange(parseFloat(e.target.value))}
                    className="w-20 h-1.5 bg-white/15 rounded-lg cursor-pointer"
                  />
                </div>
              </div>

              {uploadExportState.active && (
                <div className="p-2.5 rounded-xl bg-black/45 border border-cyan-500/30 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-cyan-200 font-medium flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {uploadExportState.stage}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-cyan-300 font-bold">
                        {uploadExportState.progress}%
                      </span>
                      <button
                        onClick={() => uploadExportAbortRef.current?.abort()}
                        className="px-2 py-0.5 rounded bg-red-500/20 border border-red-400/40 text-red-200 text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-150"
                      style={{ width: `${uploadExportState.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {uploadExportState.error && (
                <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200">
                  {uploadExportState.error}
                </div>
              )}
            </div>
          )}

          {/* Camera Capture & Recording / Uploaded Video Action Bar */}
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

              {inputMode !== 'upload' && (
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
              )}
            </div>

            {/* Capture / Export / Recording Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handleCapturePhoto}
                disabled={!previewActive}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition"
              >
                <Camera className="w-4 h-4 text-cyan-400" />
                Capture Photo
              </button>

              {inputMode === 'upload' ? (
                <>
                  <button
                    onClick={() => void handleExportUploadedVideo()}
                    disabled={!uploadedVideo || uploadExportState.active}
                    data-testid="export-uploaded-video-btn"
                    className="px-5 py-2.5 rounded-xl neon-gradient-btn disabled:opacity-50 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-neon transition"
                  >
                    {uploadExportState.active ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    {uploadExportState.active
                      ? `Exporting (${uploadExportState.progress}%)`
                      : 'Export Processed Video'}
                  </button>
                  <button
                    onClick={() => void handleSaveUploadedToEditor(true)}
                    disabled={!uploadedVideo || uploadExportState.active}
                    data-testid="upload-open-ai-cutout-btn"
                    className="px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 disabled:opacity-40 text-cyan-100 text-xs sm:text-sm font-semibold flex items-center gap-2 transition"
                  >
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    AI Cutout
                  </button>
                  <button
                    onClick={() => void handleSaveUploadedToEditor(false)}
                    disabled={!uploadedVideo || uploadExportState.active}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition"
                  >
                    <Sparkles className="w-4 h-4 text-violet-400" />
                    Open in Video Editor
                  </button>
                </>
              ) : recState === 'idle' ? (
                <>
                  <button
                    data-testid="start-recording-btn"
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
                    data-testid="stop-recording-btn"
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
                  data-testid="recorded-preview-video"
                  src={lastRecording.objectUrl}
                  controls
                  playsInline
                  className="w-full rounded-xl bg-black aspect-video"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    data-testid="recorded-download-btn"
                    onClick={() => void handleDownloadRecording()}
                    disabled={exportingMp4Rec}
                    className="py-2.5 px-3 rounded-xl neon-gradient-btn disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    {exportingMp4Rec ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    {exportingMp4Rec ? 'Packaging MP4...' : 'Download MP4'}
                  </button>
                  <button
                    onClick={handleSaveRecordingToEditor}
                    className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                    Edit in Studio
                  </button>
                  <button
                    data-testid="recorded-change-bg-btn"
                    onClick={() => {
                      setLastRecording(null);
                      setShowBgStudio(true);
                    }}
                    className="py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Change Background
                  </button>
                  <button
                    onClick={() => void handleDeleteRecordedVideo()}
                    className="py-2 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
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

      {/* Smart Performance Settings & Live Telemetry Panel */}
      {isActiveView && showPerfPanel && (
        <div
          data-testid="performance-settings-panel"
          className="glass-panel rounded-2xl p-4 border border-violet-500/35 bg-violet-950/15 space-y-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-violet-300" />
              <span className="text-sm font-display font-bold text-white">
                Smart Performance Settings
              </span>
              <span className="px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/35 text-[11px] text-violet-200">
                Recommended: {deviceCaps.recommendedMode === 'performance' ? 'Performance' : deviceCaps.recommendedMode === 'high' ? 'High Quality' : 'Balanced'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <Cpu className="w-3.5 h-3.5 text-cyan-300" />
              <span>
                {deviceCaps.cores} cores{deviceCaps.memoryGb ? ` • ${deviceCaps.memoryGb}GB RAM` : ''} • {perfTelemetry.delegate} Delegate
              </span>
              <button
                onClick={() => setShowPerfPanel(false)}
                className="ml-2 text-zinc-400 hover:text-white"
              >
                Hide
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'performance' as PerformanceMode,
                  title: 'Performance Mode',
                  desc: 'Smooth 30+ FPS priority, fast AI resolution, zero main-thread stutter',
                },
                {
                  id: 'balanced' as PerformanceMode,
                  title: 'Balanced Mode',
                  desc: 'Optimal balance of smooth recording FPS and full-body/hand AI precision',
                },
                {
                  id: 'high' as PerformanceMode,
                  title: 'High Quality Mode',
                  desc: 'Maximum AI hair/hand edge fidelity & high-bitrate HD recording',
                },
              ] as const
            ).map((opt) => {
              const active = performanceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  data-testid={`perf-mode-${opt.id}`}
                  onClick={() => {
                    setPerformanceMode(opt.id);
                    showToast(`Switched to ${opt.title}`);
                  }}
                  className={`p-3 rounded-xl border text-left transition ${
                    active
                      ? 'bg-violet-500/25 border-violet-400/60 text-white shadow-neon'
                      : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold text-xs">
                    <span>{opt.title}</span>
                    {deviceCaps.recommendedMode === opt.id && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        Auto
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-snug">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          <div
            data-testid="perf-telemetry-readout"
            className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-1"
          >
            <div className="bg-black/35 border border-white/10 rounded-xl p-2">
              <div className="text-[10px] text-zinc-400">Preview FPS</div>
              <div className="font-mono font-bold text-sm text-emerald-300 flex items-center gap-1">
                <Activity className="w-3.5 h-3.5" />
                {perfTelemetry.previewFps} fps
              </div>
            </div>
            <div className="bg-black/35 border border-white/10 rounded-xl p-2">
              <div className="text-[10px] text-zinc-400">Recording FPS</div>
              <div className="font-mono font-bold text-sm text-cyan-300">
                {recState !== 'idle' ? `${perfTelemetry.recordingFps} fps` : 'Idle'}
              </div>
            </div>
            <div className="bg-black/35 border border-white/10 rounded-xl p-2">
              <div className="text-[10px] text-zinc-400">AI Inference</div>
              <div className="font-mono font-bold text-sm text-amber-300">
                {perfTelemetry.aiMs.toFixed(1)} ms
              </div>
            </div>
            <div className="bg-black/35 border border-white/10 rounded-xl p-2">
              <div className="text-[10px] text-zinc-400">Dropped Frames</div>
              <div className="font-mono font-bold text-sm text-zinc-200">
                {perfTelemetry.droppedFrames}
              </div>
            </div>
            <div className="bg-black/35 border border-white/10 rounded-xl p-2">
              <div className="text-[10px] text-zinc-400">Memory Heap</div>
              <div className="font-mono font-bold text-sm text-zinc-200">
                {perfTelemetry.heapMb !== null ? `${perfTelemetry.heapMb} MB` : 'N/A'}
              </div>
            </div>
            <div className="bg-black/35 border border-white/10 rounded-xl p-2">
              <div className="text-[10px] text-zinc-400">Scheduler</div>
              <div className="font-mono font-bold text-sm text-violet-300">
                {perfTelemetry.throttled ? 'Adaptive' : 'Nominal'}
              </div>
            </div>
          </div>
        </div>
      )}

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

      {/* Inline AI Eye Contact Correction Drawer */}
      {isActiveView && showEyeContact && (
        <EyeContactPanel
          config={project.eyeContactConfig ?? DEFAULT_EYE_CONTACT_CONFIG}
          onChange={(next) => updateProject((p) => ({ ...p, eyeContactConfig: next }))}
          onClose={() => setShowEyeContact(false)}
        />
      )}

      {/* Inline 3D Virtual Spectacles Drawer */}
      {isActiveView && showSpectacles && (
        <SpectaclesStudioPanel
          config={project.spectaclesConfig ?? DEFAULT_SPECTACLES_CONFIG}
          onChange={(next) => updateProject((p) => ({ ...p, spectaclesConfig: next }))}
          onAutoCalibrate={() => {
            const faces = smootherRef.current.getAllWithOcclusionHold(performance.now());
            if (faces.length === 0) {
              showToast('Look directly at the camera to auto-calibrate spectacles.');
              return;
            }
            const f = faces[0];
            const bridgeDrop = f.noseBridge
              ? Math.max(-0.08, Math.min(0.08, (f.noseBridge.y - f.eyeMidY) * 0.5))
              : 0;
            updateProject((p) => ({
              ...p,
              spectaclesConfig: {
                ...(p.spectaclesConfig ?? DEFAULT_SPECTACLES_CONFIG),
                enabled: true,
                sizeScale: 1.0,
                widthScale: 1.0,
                heightScale: 1.0,
                offsetX: 0,
                offsetY: 0,
                bridgeOffsetY: bridgeDrop,
                rotationOffsetDeg: 0,
                calibrated: true,
              },
            }));
            showToast('Spectacles auto-calibrated to your eyes and nose bridge!');
          }}
          onClose={() => setShowSpectacles(false)}
        />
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

      {/* Inline AI Virtual Background Studio Drawer (Set Background Before Recording) */}
      {isActiveView && showBgStudio && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-display font-bold text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              Set Background — Pre-Recording AI Virtual Background Studio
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
            isCameraActive={cameraActive}
            previewOriginal={previewOriginalBg}
            onTogglePreviewOriginal={() => setPreviewOriginalBg((v) => !v)}
            onStartCamera={() => void handleStartCamera()}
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

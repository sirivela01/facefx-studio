import React, { useEffect, useRef, useState } from 'react';
import { Camera, Mic, MicOff, Move } from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import { DEFAULT_MICROPHONE_CONFIG } from '@/types/studio';
import { MicrophoneStudioPanel } from '@/components/MicrophoneStudioPanel';
import { enumerateMediaDevices } from '@/camera/cameraManager';
import { MicrophoneAudioEngine } from '@/microphone/microphoneAudioEngine';
import {
  applyArticulatedMicDrag,
  drawMicrophoneOnCanvas,
  hitTestMicrophoneGizmo,
  MicGizmoHit,
  resolveMicrophoneTransform,
} from '@/microphone/microphoneRenderer';

export const MicrophoneStudioPage: React.FC = () => {
  const { project, updateProject, settings, updateSettings, setNav, showToast } = useStudio();
  const micConfig = project.microphoneConfig ?? DEFAULT_MICROPHONE_CONFIG;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioEngineRef = useRef<MicrophoneAudioEngine>(new MicrophoneAudioEngine());
  const micConfigRef = useRef(micConfig);
  micConfigRef.current = micConfig;

  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>(settings.preferredMicId);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micTesting, setMicTesting] = useState(false);
  const [monitoring, setMonitoring] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const dragModeRef = useRef<MicGizmoHit>(null);
  const levelRef = useRef(0);

  useEffect(() => {
    void enumerateMediaDevices().then((d) => setMicrophones(d.microphones));
  }, []);

  useEffect(() => {
    audioEngineRef.current.setVolumeAndMute(micConfig.volume, micConfig.audioMuted);
  }, [micConfig.volume, micConfig.audioMuted]);

  useEffect(() => {
    void audioEngineRef.current.applyConstraintsToCurrentTrack({
      deviceId: selectedMicId || undefined,
      noiseSuppression: micConfig.noiseSuppression,
      echoCancellation: micConfig.echoCancellation,
      autoGainControl: micConfig.autoGainControl,
    });
  }, [
    selectedMicId,
    micConfig.noiseSuppression,
    micConfig.echoCancellation,
    micConfig.autoGainControl,
  ]);

  useEffect(() => {
    let raf = 0;
    let lastLevelPush = 0;
    const renderPreview = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Studio backdrop gradient + subtle presenter silhouette guide
          const bg = ctx.createLinearGradient(0, 0, 0, h);
          bg.addColorStop(0, '#0f101a');
          bg.addColorStop(1, '#07070d');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);

          // Faint silhouette frame guide (shows where speaker head/torso sits cleanly)
          ctx.save();
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.setLineDash([6, 6]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(w * 0.5, h * 0.36, 78, 100, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(w * 0.5, h * 0.88, 175, 130, 0, Math.PI, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.font = '500 12px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Speaker Safe Zone (never covered by mic)', w * 0.5, h * 0.36);
          ctx.restore();

          const lvl = audioEngineRef.current.getLevel();
          levelRef.current = lvl;
          if (now - lastLevelPush > 60) {
            lastLevelPush = now;
            setAudioLevel(lvl);
          }

          const cfg = { ...micConfigRef.current, enabled: true };
          drawMicrophoneOnCanvas(ctx, cfg, w, h, now / 1000, null, true, lvl, true);
        }
      }
      raf = requestAnimationFrame(renderPreview);
    };
    raf = requestAnimationFrame(renderPreview);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const eng = audioEngineRef.current;
    return () => {
      eng.dispose();
    };
  }, []);

  const handleToggleMicTest = async () => {
    if (micTesting) {
      audioEngineRef.current.stop();
      setMicTesting(false);
      setMonitoring(false);
      setAudioLevel(0);
      return;
    }
    try {
      await audioEngineRef.current.startStandaloneMicTest({
        deviceId: selectedMicId || undefined,
        noiseSuppression: micConfig.noiseSuppression,
        echoCancellation: micConfig.echoCancellation,
        autoGainControl: micConfig.autoGainControl,
      });
      const devs = await enumerateMediaDevices();
      setMicrophones(devs.microphones);
      setMicTesting(true);
      showToast('Microphone input test active');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Microphone access denied');
    }
  };

  const handleSelectMicDevice = async (deviceId: string) => {
    setSelectedMicId(deviceId);
    updateSettings({ preferredMicId: deviceId });
    if (micTesting) {
      try {
        await audioEngineRef.current.startStandaloneMicTest({
          deviceId: deviceId || undefined,
          noiseSuppression: micConfig.noiseSuppression,
          echoCancellation: micConfig.echoCancellation,
          autoGainControl: micConfig.autoGainControl,
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to switch microphone');
      }
    }
  };

  const handleToggleMonitoring = () => {
    const next = !monitoring;
    setMonitoring(next);
    audioEngineRef.current.setMonitoring(next);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || micConfig.locked) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const previewCfg = { ...micConfig, enabled: true };
    const t = resolveMicrophoneTransform(previewCfg, canvas.width, canvas.height, null, true);
    const hit = hitTestMicrophoneGizmo(px, py, t, previewCfg);
    if (hit) {
      dragModeRef.current = hit;
      dragOffsetRef.current = { dx: t.jx - px, dy: t.jy - py };
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const mode = dragModeRef.current;
    if (!dragging || !mode || !canvasRef.current || micConfig.locked) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const previewCfg = { ...micConfig, enabled: true };
    const t = resolveMicrophoneTransform(previewCfg, canvas.width, canvas.height, null, true);
    const partial = applyArticulatedMicDrag(
      mode,
      px,
      py,
      dragOffsetRef.current,
      canvas.width,
      canvas.height,
      previewCfg,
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

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <Mic className="w-6 h-6 text-cyan-400" />
            AI Broadcast Microphone Studio
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Customize pro creator microphones, colors, RGB lighting, positioning &amp; live audio input for your recordings.
          </p>
        </div>

        <button
          onClick={() => setNav('camera')}
          className="px-5 py-2.5 rounded-xl neon-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shadow-neon self-start md:self-auto"
        >
          <Camera className="w-4 h-4" />
          Open Live Camera &amp; Record
        </button>
      </div>

      {/* Stage Preview Canvas */}
      <div className="glass-panel rounded-3xl p-4 space-y-3 border border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300">
          <span className="flex items-center gap-1.5 font-medium">
            <Move className="w-3.5 h-3.5 text-cyan-400" />
            Drag Mic Body = Rotate Angle • Cyan Corner = Resize (50–300%) • Gold Pivot = Move Joint • Amber = Rod
          </span>
          <span className="font-mono text-[11px] text-zinc-400">
            {micConfig.audioMuted ? (
              <span className="text-red-400 inline-flex items-center gap-1">
                <MicOff className="w-3 h-3" /> Audio Muted
              </span>
            ) : (
              `Volume: ${micConfig.volume}% • Level: ${Math.round(audioLevel * 100)}%`
            )}
          </span>
        </div>

        <canvas
          ref={canvasRef}
          width={960}
          height={440}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => {
            dragModeRef.current = null;
            setDragging(false);
          }}
          onPointerCancel={() => {
            dragModeRef.current = null;
            setDragging(false);
          }}
          className="w-full aspect-[960/440] rounded-2xl border border-white/10 bg-[#07070d] cursor-grab active:cursor-grabbing"
        />
      </div>

      <MicrophoneStudioPanel
        config={micConfig}
        onChange={(next) => updateProject((p) => ({ ...p, microphoneConfig: next }))}
        microphones={microphones}
        selectedMicId={selectedMicId}
        onSelectMicDevice={handleSelectMicDevice}
        onRefreshDevices={() => void enumerateMediaDevices().then((d) => setMicrophones(d.microphones))}
        audioLevel={audioLevel}
        micTesting={micTesting}
        onToggleMicTest={() => void handleToggleMicTest()}
        monitoring={monitoring}
        onToggleMonitoring={handleToggleMonitoring}
      />
    </div>
  );
};

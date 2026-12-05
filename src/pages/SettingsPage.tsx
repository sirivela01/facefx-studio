import React, { useEffect, useState } from 'react';
import {
  Camera,
  HardDrive,
  Info,
  Mic,
  Palette,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import { enumerateMediaDevices, MediaDeviceLists } from '@/camera/cameraManager';
import {
  clearAllStorage,
  clearOrphanedMedia,
  getStorageStats,
} from '@/storage/indexedDb';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, refreshProjects, showToast } = useStudio();
  const [devices, setDevices] = useState<MediaDeviceLists>({ cameras: [], microphones: [] });
  const [stats, setStats] = useState({ projectsCount: 0, mediaCount: 0, totalBytes: 0 });

  const refreshStats = async () => {
    try {
      const s = await getStorageStats();
      setStats(s);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    enumerateMediaDevices().then(setDevices).catch(() => {});
    refreshStats();
  }, []);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-violet-400" />
          Studio Settings
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Configure camera, microphone, default download preferences, storage &amp; local-first privacy.
        </p>
      </div>

      {/* Theme & Export Defaults */}
      <section className="glass-panel rounded-2xl p-5 space-y-4 text-sm">
        <div className="font-display font-bold text-base text-white flex items-center gap-2">
          <Palette className="w-4 h-4 text-violet-400" />
          Theme &amp; Download Preferences
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <label className="space-y-1.5">
            <span className="text-zinc-300 font-medium">Studio Accent Theme</span>
            <select
              value={settings.theme}
              onChange={(e) =>
                updateSettings({ theme: e.target.value as 'obsidian' | 'midnight' | 'cyberpunk' })
              }
              className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white"
            >
              <option value="obsidian">Obsidian Dark (Default)</option>
              <option value="midnight">Midnight Blue</option>
              <option value="cyberpunk">Cyberpunk Neon</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-zinc-300 font-medium">Default Video Resolution</span>
            <select
              value={settings.defaultResolution}
              onChange={(e) =>
                updateSettings({ defaultResolution: e.target.value as '480p' | '720p' | '1080p' })
              }
              className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white"
            >
              <option value="480p">480p SD</option>
              <option value="720p">720p HD</option>
              <option value="1080p">1080p Full HD</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-zinc-300 font-medium">Default Frame Rate</span>
            <select
              value={settings.defaultFps}
              onChange={(e) => updateSettings({ defaultFps: Number(e.target.value) as 24 | 30 | 60 })}
              className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white"
            >
              <option value={24}>24 FPS</option>
              <option value={30}>30 FPS</option>
              <option value={60}>60 FPS</option>
            </select>
          </label>
        </div>
      </section>

      {/* Camera & Microphone */}
      <section className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="font-display font-bold text-base text-white flex items-center gap-2">
          <Camera className="w-4 h-4 text-cyan-400" />
          Camera &amp; Microphone Settings
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <label className="space-y-1.5">
            <span className="text-zinc-300 font-medium flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" /> Preferred Camera
            </span>
            <select
              value={settings.preferredCameraId}
              onChange={(e) => updateSettings({ preferredCameraId: e.target.value })}
              className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white"
            >
              <option value="">System Default</option>
              {devices.cameras.map((c, i) => (
                <option key={c.deviceId} value={c.deviceId}>
                  {c.label || `Camera ${i + 1}`}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-zinc-300 font-medium flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5" /> Preferred Microphone
            </span>
            <select
              value={settings.preferredMicId}
              onChange={(e) => updateSettings({ preferredMicId: e.target.value })}
              className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white"
            >
              <option value="">System Default</option>
              {devices.microphones.map((m, i) => (
                <option key={m.deviceId} value={m.deviceId}>
                  {m.label || `Microphone ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex items-center justify-between text-xs pt-1">
          <span className="text-zinc-200">Mirror Front Camera Preview by Default</span>
          <input
            type="checkbox"
            checked={settings.mirrorCameraDefault}
            onChange={(e) => updateSettings({ mirrorCameraDefault: e.target.checked })}
          />
        </label>
      </section>

      {/* Storage & Privacy */}
      <section className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="font-display font-bold text-base text-white flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-emerald-400" />
          Storage Management &amp; Privacy
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-white/5 border border-white/10">
            <div className="text-zinc-400">Saved Projects</div>
            <div className="text-lg font-bold text-white mt-0.5">{stats.projectsCount}</div>
          </div>
          <div className="p-3 rounded-xl bg-white/5 border border-white/10">
            <div className="text-zinc-400">Cached Media Files</div>
            <div className="text-lg font-bold text-white mt-0.5">{stats.mediaCount}</div>
          </div>
          <div className="p-3 rounded-xl bg-white/5 border border-white/10">
            <div className="text-zinc-400">Local Storage Used</div>
            <div className="text-lg font-bold text-white mt-0.5">{formatBytes(stats.totalBytes)}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 text-xs">
          <button
            onClick={async () => {
              const removed = await clearOrphanedMedia();
              await refreshStats();
              showToast(`Cleared ${removed} temporary/orphaned media files`);
            }}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold"
          >
            Clear Temporary Files
          </button>

          <button
            onClick={async () => {
              await clearAllStorage();
              await refreshProjects();
              await refreshStats();
              showToast('All local projects & media cleared');
            }}
            className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-200 font-semibold flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Reset All Local Storage
          </button>
        </div>

        <div className="space-y-2 text-xs pt-2 border-t border-white/10">
          <label className="flex items-center justify-between">
            <span className="text-zinc-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Local-Only Privacy Mode (Never upload camera footage automatically)
            </span>
            <input
              type="checkbox"
              checked={settings.localOnlyPrivacy}
              onChange={(e) => updateSettings({ localOnlyPrivacy: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <span className="text-zinc-200">Auto-Save Projects to IndexedDB</span>
            <input
              type="checkbox"
              checked={settings.autoSaveProjects}
              onChange={(e) => updateSettings({ autoSaveProjects: e.target.checked })}
            />
          </label>
        </div>
      </section>

      {/* About */}
      <section className="glass-panel rounded-2xl p-5 flex items-start gap-3 text-xs text-zinc-300">
        <Info className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-display font-bold text-sm text-white">About FaceFX Studio v1.0</div>
          <p className="text-zinc-400 leading-relaxed">
            Built with React, TypeScript, Three.js WebGL 3D Rigging, MediaPipe Face Landmarker (478
            landmarks + 52 facial blendshapes), HTML5 Canvas compositing, STFT Wiener Spectral AI
            Audio Noise Suppression, MediaRecorder, FFmpeg.wasm, and IndexedDB local persistence.
          </p>
        </div>
      </section>
    </div>
  );
};

import React from 'react';
import { Music, Volume2, VolumeX, X } from 'lucide-react';
import { BuiltInMusicPreset } from '@/audio/audioStudioEngine';
import { BackgroundMusicLibrary } from '@/components/BackgroundMusicLibrary';

export interface SelectedLiveMusic {
  id: string;
  name: string;
  customUrl?: string;
}

interface LiveMusicDrawerProps {
  open: boolean;
  onClose: () => void;
  selectedMusic: SelectedLiveMusic | null;
  onSelectMusic: (music: SelectedLiveMusic | null) => void;
  volume: number; // 0..1
  onVolumeChange: (v: number) => void;
  monitorSpeakers: boolean;
  onToggleMonitor: () => void;
}

export const LiveMusicDrawer: React.FC<LiveMusicDrawerProps> = ({
  open,
  onClose,
  selectedMusic,
  onSelectMusic,
  volume,
  onVolumeChange,
  monitorSpeakers,
  onToggleMonitor,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl glass-panel rounded-3xl border border-white/15 p-5 space-y-4 shadow-2xl max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Music className="w-5 h-5 text-violet-400" />
              Live Recording Background Music
            </h2>
            <p className="text-xs text-zinc-400">
              Select Inspiring, Love, Emotional, Chill or Custom music to mix into your live video recording.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Selection & Mix Controls */}
        <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <span className="text-zinc-400">Active Track: </span>
              <span className="font-semibold text-white">
                {selectedMusic ? selectedMusic.name : 'None (Mic Only)'}
              </span>
            </div>
            {selectedMusic && (
              <button
                onClick={() => onSelectMusic(null)}
                className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 text-[11px] font-semibold text-red-200"
              >
                Clear Music
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <div className="flex justify-between text-zinc-300">
                <span>Music Volume in Recording</span>
                <span className="font-mono text-cyan-300">{Math.round(volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="w-full h-1.5"
              />
            </label>

            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-white/10">
              <span className="text-zinc-300 flex items-center gap-1.5">
                {monitorSpeakers ? (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-zinc-400" />
                )}
                Hear While Recording
              </span>
              <button
                onClick={onToggleMonitor}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  monitorSpeakers
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                    : 'bg-white/10 text-zinc-400'
                }`}
              >
                {monitorSpeakers ? 'ON (Headphones)' : 'OFF'}
              </button>
            </div>
          </div>
        </div>

        {/* Library */}
        <div className="flex-1 overflow-y-auto pr-1">
          <BackgroundMusicLibrary
            activePresetId={selectedMusic?.id ?? null}
            actionLabel="Use Live"
            onSelectPreset={(preset: BuiltInMusicPreset) => {
              onSelectMusic({ id: preset.id, name: preset.name });
              onClose();
            }}
            onUploadCustomMusic={(file: File) => {
              const url = URL.createObjectURL(file);
              onSelectMusic({
                id: `custom_${Date.now()}`,
                name: file.name.replace(/\.[^.]+$/, ''),
                customUrl: url,
              });
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
};

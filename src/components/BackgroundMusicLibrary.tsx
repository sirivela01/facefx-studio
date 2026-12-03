import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Heart,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  BUILTIN_MUSIC_PRESETS,
  BuiltInMusicPreset,
  MUSIC_CATEGORIES,
  MusicCategory,
  generateBuiltInAudioTrack,
} from '@/audio/audioStudioEngine';

interface BackgroundMusicLibraryProps {
  onSelectPreset: (preset: BuiltInMusicPreset) => void | Promise<void>;
  onUploadCustomMusic?: (file: File) => void | Promise<void>;
  activePresetId?: string | null;
  addedPresetNames?: string[];
  actionLabel?: string;
  compact?: boolean;
}

export const BackgroundMusicLibrary: React.FC<BackgroundMusicLibraryProps> = ({
  onSelectPreset,
  onUploadCustomMusic,
  activePresetId = null,
  addedPresetNames = [],
  actionLabel = 'Add',
  compact = false,
}) => {
  const [category, setCategory] = useState<MusicCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.loop = true;
    audio.volume = 0.75;
    audio.onended = () => setPreviewingId(null);
    previewAudioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = '';
    };
  }, []);

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BUILTIN_MUSIC_PRESETS.filter((preset) => {
      if (category !== 'all' && preset.category !== category) return false;
      if (!q) return true;
      return (
        preset.name.toLowerCase().includes(q) ||
        preset.genre.toLowerCase().includes(q) ||
        preset.mood.toLowerCase().includes(q) ||
        preset.category.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const togglePreview = async (preset: BuiltInMusicPreset) => {
    const el = previewAudioRef.current;
    if (!el) return;

    if (previewingId === preset.id) {
      el.pause();
      setPreviewingId(null);
      return;
    }

    setLoadingId(preset.id);
    try {
      const gen = await generateBuiltInAudioTrack(preset.id);
      el.src = gen.url;
      el.currentTime = 0;
      await el.play();
      setPreviewingId(preset.id);
    } catch {
      setPreviewingId(null);
    } finally {
      setLoadingId(null);
    }
  };

  const handleSelect = async (preset: BuiltInMusicPreset) => {
    setAddingId(preset.id);
    try {
      await onSelectPreset(preset);
    } finally {
      setAddingId(null);
    }
  };

  const categoryIcon = (cat: MusicCategory) => {
    if (cat === 'love') return <Heart className="w-3 h-3 text-rose-400" />;
    if (cat === 'inspiring') return <Sparkles className="w-3 h-3 text-amber-400" />;
    return <Music className="w-3 h-3 text-cyan-400" />;
  };

  return (
    <div className="space-y-3">
      {/* Search + Upload Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[170px]">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search inspiring, love, calm, piano..."
            className="w-full bg-white/5 border border-white/10 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-violet-400/50"
          />
        </div>

        {onUploadCustomMusic && (
          <>
            <input
              ref={uploadInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadCustomMusic(file);
                e.target.value = '';
              }}
            />
            <button
              onClick={() => uploadInputRef.current?.click()}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
            >
              <Upload className="w-3.5 h-3.5 text-cyan-400" />
              Upload Music
            </button>
          </>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {MUSIC_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setCategory(cat.id)}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap border transition ${
              category === cat.id
                ? 'bg-violet-600/80 border-violet-400 text-white shadow-sm'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Music Cards Grid / List */}
      {filteredPresets.length === 0 ? (
        <div className="p-5 rounded-xl bg-white/5 border border-white/10 text-center text-xs text-zinc-400">
          No background music tracks match "{query}".
        </div>
      ) : (
        <div
          className={`grid gap-2.5 ${
            compact
              ? 'grid-cols-1 max-h-[340px] overflow-y-auto pr-1'
              : 'grid-cols-1 sm:grid-cols-2 max-h-[420px] overflow-y-auto pr-1'
          }`}
        >
          {filteredPresets.map((m) => {
            const isPreviewing = previewingId === m.id;
            const isSelected = activePresetId === m.id;
            const isAlreadyAdded = addedPresetNames.includes(m.name);

            return (
              <div
                key={m.id}
                className={`p-3 rounded-xl border transition flex items-center justify-between gap-2.5 bg-gradient-to-br ${m.accentGradient} ${
                  isSelected || isPreviewing
                    ? 'border-violet-400/70 shadow-neon/30'
                    : 'border-white/10 hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    onClick={() => togglePreview(m)}
                    disabled={loadingId === m.id}
                    title={isPreviewing ? 'Pause preview' : 'Preview music'}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition ${
                      isPreviewing
                        ? 'bg-violet-500 border-violet-300 text-white'
                        : 'bg-black/40 hover:bg-black/60 border-white/15 text-zinc-100'
                    }`}
                  >
                    {loadingId === m.id ? (
                      <Volume2 className="w-4 h-4 animate-pulse text-cyan-300" />
                    ) : isPreviewing ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4 ml-0.5" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {categoryIcon(m.category)}
                      <span className="text-xs font-bold text-white truncate">{m.name}</span>
                    </div>
                    <div className="text-[11px] text-zinc-300 truncate">{m.genre}</div>
                    <div className="text-[10px] text-zinc-400 flex items-center gap-1.5 mt-0.5">
                      <span>{m.mood}</span>
                      <span>•</span>
                      <span className="font-mono">{m.bpm} BPM</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => handleSelect(m)}
                  disabled={addingId === m.id}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 flex items-center gap-1 border transition ${
                    isSelected
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                      : 'bg-black/40 hover:bg-violet-600/80 border-white/15 text-cyan-200 hover:text-white'
                  }`}
                >
                  {isSelected ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Active
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" /> {isAlreadyAdded ? 'Add Again' : actionLabel}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Crown,
  Heart,
  History,
  Languages,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  BUILTIN_MUSIC_PRESETS,
  BuiltInMusicPreset,
  HISTORICAL_COPYRIGHT_NOTICE,
  HISTORICAL_STYLES,
  HISTORICAL_SUBCATEGORIES,
  HistoricalSubcategory,
  MUSIC_CATEGORIES,
  MUSIC_LANGUAGES,
  MusicCategory,
  MusicLanguage,
  generateBuiltInAudioTrack,
  getFavoriteMusicIds,
  getRecentMusicIds,
  recordRecentMusicId,
  toggleFavoriteMusicId,
} from '@/audio/audioStudioEngine';
import { getHistoricalCoverUrl } from '@/audio/historicalCoverArt';

interface BackgroundMusicLibraryProps {
  onSelectPreset: (preset: BuiltInMusicPreset) => void | Promise<void>;
  onUploadCustomMusic?: (file: File) => void | Promise<void>;
  activePresetId?: string | null;
  addedPresetNames?: string[];
  actionLabel?: string;
  compact?: boolean;
  defaultCategory?: MusicCategory | 'all';
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const BackgroundMusicLibrary: React.FC<BackgroundMusicLibraryProps> = ({
  onSelectPreset,
  onUploadCustomMusic,
  activePresetId = null,
  addedPresetNames = [],
  actionLabel = 'Add',
  compact = false,
  defaultCategory = 'historical',
}) => {
  const [category, setCategory] = useState<MusicCategory | 'all'>(defaultCategory);
  const [subcat, setSubcat] = useState<HistoricalSubcategory | 'all'>('all');
  const [styleFilter, setStyleFilter] = useState<string>('All Styles');
  const [language, setLanguage] = useState<'All' | MusicLanguage>('All');
  const [viewFilter, setViewFilter] = useState<'all' | 'favorites' | 'recent'>('all');
  const [query, setQuery] = useState('');

  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewVolume, setPreviewVolume] = useState<number>(0.75);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => getFavoriteMusicIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentMusicIds());

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.loop = true;
    audio.volume = previewVolume;
    audio.onended = () => setPreviewingId(null);
    previewAudioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = '';
    };
  }, []);

  useEffect(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.volume = previewVolume;
    }
  }, [previewVolume]);

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BUILTIN_MUSIC_PRESETS.filter((preset) => {
      if (viewFilter === 'favorites' && !favorites.includes(preset.id)) return false;
      if (viewFilter === 'recent' && !recentIds.includes(preset.id)) return false;
      if (viewFilter === 'all' && category !== 'all' && preset.category !== category) return false;

      if (category === 'historical' && viewFilter === 'all') {
        if (subcat !== 'all' && preset.subcategory !== subcat) return false;
        if (styleFilter !== 'All Styles' && preset.style !== styleFilter) return false;
      }

      if (language !== 'All') {
        if (!preset.languages?.includes(language)) return false;
      }

      if (!q) return true;
      return (
        preset.name.toLowerCase().includes(q) ||
        preset.genre.toLowerCase().includes(q) ||
        preset.mood.toLowerCase().includes(q) ||
        preset.category.toLowerCase().includes(q) ||
        (preset.style?.toLowerCase().includes(q) ?? false) ||
        (preset.instruments?.some((ins) => ins.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [category, subcat, styleFilter, language, viewFilter, query, favorites, recentIds]);

  const activePreviewPreset = useMemo(
    () => BUILTIN_MUSIC_PRESETS.find((p) => p.id === previewingId) ?? null,
    [previewingId]
  );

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
      el.volume = previewVolume;
      await el.play();
      setPreviewingId(preset.id);
      setRecentIds(recordRecentMusicId(preset.id));
    } catch {
      setPreviewingId(null);
    } finally {
      setLoadingId(null);
    }
  };

  const handleToggleFav = (id: string) => {
    setFavorites(toggleFavoriteMusicId(id));
  };

  const handleSelect = async (preset: BuiltInMusicPreset) => {
    setAddingId(preset.id);
    try {
      setRecentIds(recordRecentMusicId(preset.id));
      await onSelectPreset(preset);
    } finally {
      setAddingId(null);
    }
  };

  const recentPresets = useMemo(
    () =>
      recentIds
        .map((id) => BUILTIN_MUSIC_PRESETS.find((p) => p.id === id))
        .filter((p): p is BuiltInMusicPreset => Boolean(p))
        .slice(0, 5),
    [recentIds]
  );

  const categoryIcon = (preset: BuiltInMusicPreset) => {
    if (preset.category === 'historical') return <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    if (preset.category === 'love') return <Heart className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
    if (preset.category === 'inspiring') return <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
    return <Music className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
  };

  return (
    <div className="space-y-3">
      {/* Search + Upload + Favorites/Recent View Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Shivaji, Karna, Mahabharata, Flute, Love..."
            className="w-full bg-white/5 border border-white/10 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-amber-400/60"
          />
        </div>

        <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
          <button
            onClick={() => setViewFilter('all')}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
              viewFilter === 'all' ? 'bg-amber-500/25 text-amber-200' : 'text-zinc-400 hover:text-white'
            }`}
          >
            All
          </button>
          <button
            onClick={() => setViewFilter('favorites')}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition ${
              viewFilter === 'favorites' ? 'bg-rose-500/25 text-rose-200' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Star className="w-3 h-3" /> {favorites.length}
          </button>
          <button
            onClick={() => setViewFilter('recent')}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition ${
              viewFilter === 'recent' ? 'bg-cyan-500/25 text-cyan-200' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <History className="w-3 h-3" /> {recentIds.length}
          </button>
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
              Upload
            </button>
          </>
        )}
      </div>

      {/* Category Filter Pills (Historical & Epic Featured in Royal Gold/Saffron) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {MUSIC_CATEGORIES.map((cat) => {
          const isHist = cat.id === 'historical';
          const isActive = category === cat.id && viewFilter === 'all';
          return (
            <button
              key={cat.id}
              onClick={() => {
                setViewFilter('all');
                setCategory(cat.id);
              }}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap border transition flex items-center gap-1 ${
                isActive
                  ? isHist
                    ? 'bg-gradient-to-r from-amber-600/80 to-orange-600/80 border-amber-400 text-white shadow-sm'
                    : 'bg-violet-600/80 border-violet-400 text-white shadow-sm'
                  : isHist
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-200 hover:bg-amber-500/20'
                    : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
              }`}
            >
              {isHist && <Crown className="w-3 h-3 text-amber-300" />}
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Historical Subcategories + Style + Language Filters */}
      <div className="rounded-2xl bg-[#120d0a]/80 border border-amber-500/25 p-2.5 space-y-2">
        {category === 'historical' && viewFilter === 'all' && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {HISTORICAL_SUBCATEGORIES.map((sc) => (
                <button
                  key={sc.id}
                  onClick={() => setSubcat(sc.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                    subcat === sc.id
                      ? 'bg-amber-500/30 border-amber-400 text-amber-100'
                      : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <select
              value={styleFilter}
              onChange={(e) => setStyleFilter(e.target.value)}
              className="bg-black/50 border border-amber-500/30 rounded-lg px-2.5 py-1 text-[11px] text-amber-100 outline-none"
            >
              {HISTORICAL_STYLES.map((st) => (
                <option key={st} value={st} className="bg-zinc-900">
                  {st}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Language Pills + Copyright Notice */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-amber-300/80 flex items-center gap-1 mr-1 font-medium">
              <Languages className="w-3.5 h-3.5" /> Language:
            </span>
            {MUSIC_LANGUAGES.map((lang) => (
              <button
                key={lang}
                onClick={() => setLanguage(lang)}
                className={`px-2 py-0.5 rounded-md border transition ${
                  language === lang
                    ? 'bg-orange-500/30 border-orange-400 text-orange-100 font-semibold'
                    : 'bg-white/5 border-white/10 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>

          <span
            title={HISTORICAL_COPYRIGHT_NOTICE}
            className="text-[10px] text-emerald-300/90 flex items-center gap-1"
          >
            <ShieldCheck className="w-3 h-3 shrink-0" />
            Royalty-Free Original Score
          </span>
        </div>
      </div>

      {/* Live Preview Mini Player + Volume Bar */}
      {activePreviewPreset && (
        <div className="p-2.5 rounded-xl bg-gradient-to-r from-amber-600/20 via-orange-600/15 to-violet-600/20 border border-amber-400/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => togglePreview(activePreviewPreset)}
              className="w-8 h-8 rounded-lg bg-amber-500 text-black flex items-center justify-center shrink-0 font-bold"
            >
              <Pause className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs font-bold text-amber-100 truncate">
                Previewing: {activePreviewPreset.name}
              </div>
              <div className="text-[10px] text-zinc-300 truncate">
                {activePreviewPreset.style || activePreviewPreset.genre} • {formatDuration(activePreviewPreset.duration)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <Volume2 className="w-3.5 h-3.5 text-amber-300" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={previewVolume}
              onChange={(e) => setPreviewVolume(parseFloat(e.target.value))}
              className="w-24 h-1"
            />
            <span className="font-mono text-[10px] text-amber-200 w-8">
              {Math.round(previewVolume * 100)}%
            </span>
          </div>
        </div>
      )}

      {/* Recently Played Strip */}
      {!compact && recentPresets.length > 0 && viewFilter === 'all' && !query && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
          <span className="text-zinc-400 flex items-center gap-1 shrink-0">
            <Clock className="w-3 h-3 text-amber-400" /> Recent:
          </span>
          {recentPresets.map((rp) => (
            <button
              key={rp.id}
              onClick={() => togglePreview(rp)}
              className="px-2 py-0.5 rounded-lg bg-white/5 hover:bg-amber-500/20 border border-white/10 text-zinc-200 whitespace-nowrap flex items-center gap-1"
            >
              {previewingId === rp.id ? (
                <Pause className="w-2.5 h-2.5 text-amber-300" />
              ) : (
                <Play className="w-2.5 h-2.5 text-amber-300" />
              )}
              {rp.name}
            </button>
          ))}
        </div>
      )}

      {/* Music Cards Grid / List */}
      {filteredPresets.length === 0 ? (
        <div className="p-5 rounded-xl bg-white/5 border border-white/10 text-center text-xs text-zinc-400">
          No music tracks match your current filters.
        </div>
      ) : (
        <div
          className={`grid gap-2.5 ${
            compact
              ? 'grid-cols-1 max-h-[340px] overflow-y-auto pr-1'
              : 'grid-cols-1 sm:grid-cols-2 max-h-[450px] overflow-y-auto pr-1'
          }`}
        >
          {filteredPresets.map((m) => {
            const isPreviewing = previewingId === m.id;
            const isSelected = activePresetId === m.id;
            const isAlreadyAdded = addedPresetNames.includes(m.name);
            const isFav = favorites.includes(m.id);
            const coverUrl =
              m.category === 'historical' && m.coverMotif
                ? getHistoricalCoverUrl(
                    m.id,
                    m.coverMotif,
                    m.coverColors?.[0] ?? '#d97706',
                    m.coverColors?.[1] ?? '#7c2d12'
                  )
                : null;

            return (
              <div
                key={m.id}
                className={`p-2.5 rounded-2xl border transition flex items-center justify-between gap-2.5 bg-gradient-to-br ${m.accentGradient} ${
                  isSelected || isPreviewing
                    ? 'border-amber-400 shadow-neon/30'
                    : m.category === 'historical'
                      ? 'border-amber-500/25 hover:border-amber-400/60'
                      : 'border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Cover Art + Play/Pause Overlay */}
                  <button
                    onClick={() => togglePreview(m)}
                    disabled={loadingId === m.id}
                    title={isPreviewing ? 'Pause preview' : 'Preview music'}
                    className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-amber-400/35 group bg-black/50 flex items-center justify-center"
                  >
                    {coverUrl && (
                      <img
                        src={coverUrl}
                        alt={m.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div
                      className={`absolute inset-0 flex items-center justify-center transition ${
                        isPreviewing
                          ? 'bg-black/55 text-amber-300'
                          : coverUrl
                            ? 'bg-black/35 group-hover:bg-black/60 text-white'
                            : 'text-white'
                      }`}
                    >
                      {loadingId === m.id ? (
                        <Volume2 className="w-4 h-4 animate-pulse text-amber-300" />
                      ) : isPreviewing ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4 ml-0.5" />
                      )}
                    </div>
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {categoryIcon(m)}
                      <span className="text-xs font-bold text-white truncate">{m.name}</span>
                    </div>

                    <div className="text-[10px] text-amber-200/90 truncate font-medium">
                      {m.style ? `${m.style} • ` : ''}
                      {m.genre}
                    </div>

                    <div className="text-[10px] text-zinc-300 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>{formatDuration(m.duration)}</span>
                      <span>•</span>
                      <span>{m.bpm} BPM</span>
                      {m.languages && m.languages.length > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-amber-300/90 truncate max-w-[120px]">
                            {m.languages.slice(0, 2).join('/')}
                          </span>
                        </>
                      )}
                    </div>

                    {m.instruments && !compact && (
                      <div className="text-[9.5px] text-zinc-400 truncate mt-0.5">
                        {m.instruments.join(' • ')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <button
                    onClick={() => handleToggleFav(m.id)}
                    title={isFav ? 'Remove from favorites' : 'Save to favorites'}
                    className={`p-1 rounded-lg border transition ${
                      isFav
                        ? 'bg-rose-500/25 border-rose-400/50 text-rose-300'
                        : 'bg-black/35 border-white/10 text-zinc-400 hover:text-rose-300'
                    }`}
                  >
                    <Heart className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    onClick={() => handleSelect(m)}
                    disabled={addingId === m.id}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border transition ${
                      isSelected
                        ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                        : 'bg-black/45 hover:bg-amber-500 hover:text-black border-amber-400/35 text-amber-200'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="w-3 h-3" /> Active
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" /> {isAlreadyAdded ? 'Add Again' : actionLabel}
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

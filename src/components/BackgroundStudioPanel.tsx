import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Camera,
  Check,
  Droplets,
  Eye,
  Grid,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Palette,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BACKGROUND_CATALOG,
  BACKGROUND_CATEGORIES,
} from '@/backgrounds/backgroundCatalog';
import { useBackgroundThumbnail } from '@/backgrounds/backgroundScenePainter';
import {
  BackgroundCategory,
  DEFAULT_VIRTUAL_BACKGROUND,
  VirtualBackgroundConfig,
  VirtualBackgroundPreset,
} from '@/types/studio';

const FAVORITES_KEY = 'facefx_bg_favorites_v1';
const RECENT_KEY = 'facefx_bg_recent_v1';

function loadStringList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

const BackgroundThumbCard: React.FC<{
  preset: VirtualBackgroundPreset;
  selected: boolean;
  isFavorite: boolean;
  onSelect: () => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
}> = ({ preset, selected, isFavorite, onSelect, onToggleFavorite }) => {
  const thumbUrl = useBackgroundThumbnail(preset);

  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onSelect()}
      className={`group relative rounded-2xl overflow-hidden border text-left cursor-pointer transition-all ${
        selected
          ? 'border-cyan-400 ring-2 ring-cyan-400/35 shadow-neon-cyan scale-[1.01]'
          : 'border-white/10 hover:border-violet-400/50 hover:-translate-y-0.5'
      }`}
    >
      <div className="aspect-video bg-[#0b0b14] relative overflow-hidden">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={preset.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div
            className="w-full h-full animate-pulse"
            style={{ background: preset.primaryColor }}
          />
        )}

        <button
          type="button"
          onClick={onToggleFavorite}
          title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          className={`absolute top-1.5 right-1.5 p-1.5 rounded-lg backdrop-blur-md border transition ${
            isFavorite
              ? 'bg-amber-500/30 border-amber-400/50 text-amber-300'
              : 'bg-black/55 border-white/10 text-zinc-300 opacity-0 group-hover:opacity-100'
          }`}
        >
          <Star className={`w-3 h-3 ${isFavorite ? 'fill-amber-300' : ''}`} />
        </button>

        {selected && (
          <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-cyan-500/85 text-[#041016] text-[10px] font-bold">
            Active
          </span>
        )}
      </div>

      <div className="p-2 bg-[#11111a]/95">
        <div className="text-xs font-semibold text-white truncate">{preset.name}</div>
        <div className="text-[10px] text-zinc-400 truncate capitalize">{preset.category}</div>
      </div>
    </div>
  );
};

interface Props {
  config: VirtualBackgroundConfig;
  onChange: (next: VirtualBackgroundConfig) => void;
  compact?: boolean;
  isCameraActive?: boolean;
  previewOriginal?: boolean;
  onTogglePreviewOriginal?: () => void;
  onStartCamera?: () => void;
}

const SUPPORTED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const SUPPORTED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export const BackgroundStudioPanel: React.FC<Props> = ({
  config,
  onChange,
  compact = false,
  isCameraActive,
  previewOriginal = false,
  onTogglePreviewOriginal,
  onStartCamera,
}) => {
  const [category, setCategory] = useState<BackgroundCategory | 'all' | 'favorites' | 'recent'>('all');
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState<string[]>(() => loadStringList(FAVORITES_KEY));
  const [recentIds, setRecentIds] = useState<string[]>(() => loadStringList(RECENT_KEY));
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds));
    } catch {
      // ignore
    }
  }, [recentIds]);

  const recordRecent = (id: string) => {
    setRecentIds((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 12));
  };

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]
    );
  };

  const selectPreset = (preset: VirtualBackgroundPreset) => {
    recordRecent(preset.id);
    onChange({
      ...config,
      enabled: true,
      mode: 'preset',
      presetId: preset.id,
    });
  };

  const handleUploadCustom = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isValid =
      (file.type && SUPPORTED_IMAGE_MIME.has(file.type.toLowerCase())) ||
      SUPPORTED_IMAGE_EXT.test(file.name);
    if (!isValid) {
      setUploadError('Unsupported image format. Please choose a JPG, JPEG, PNG, or WEBP image.');
      return;
    }
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({
          ...config,
          enabled: true,
          mode: 'custom-image',
          presetId: null,
          customImageUrl: reader.result,
          customImageName: file.name,
          fitMode: config.fitMode ?? 'fill',
          blur: 0,
          zoom: 1.0,
          offsetX: 0,
          offsetY: 0,
        });
      }
    };
    reader.onerror = () => {
      setUploadError('Could not read the selected image file. Please try another picture.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveCustomBackground = () => {
    setUploadError(null);
    onChange({
      ...config,
      enabled: false,
      mode: 'none',
      presetId: null,
      customImageUrl: null,
      customImageName: undefined,
      zoom: 1.0,
      offsetX: 0,
      offsetY: 0,
    });
  };

  const filtered = useMemo(() => {
    let list = BACKGROUND_CATALOG;
    if (category === 'favorites') {
      list = BACKGROUND_CATALOG.filter((b) => favorites.includes(b.id));
    } else if (category === 'recent') {
      list = recentIds
        .map((id) => BACKGROUND_CATALOG.find((b) => b.id === id))
        .filter((x): x is VirtualBackgroundPreset => Boolean(x));
    } else if (category !== 'all') {
      list = BACKGROUND_CATALOG.filter((b) => b.category === category);
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q)
      );
    }
    return list;
  }, [category, favorites, recentIds, search]);

  return (
    <div className="space-y-4" data-testid="pre-recording-bg-studio">
      <input
        ref={uploadInputRef}
        data-testid="live-bg-upload-input"
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleUploadCustom}
      />

      {/* Quick Top Mode Bar + AI ON/OFF + Search */}
      <div className="glass-panel rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="live-bg-ai-toggle"
              onClick={() => {
                if (config.enabled) {
                  onChange({ ...config, enabled: false });
                } else {
                  const fallbackMode =
                    config.mode !== 'none'
                      ? config.mode
                      : config.customImageUrl
                        ? 'custom-image'
                        : config.presetId
                          ? 'preset'
                          : 'blur';
                  onChange({
                    ...config,
                    enabled: true,
                    mode: fallbackMode,
                    blur: fallbackMode === 'blur' ? Math.max(10, config.blur || 14) : config.blur,
                  });
                }
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
                config.enabled && config.mode !== 'none'
                  ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100 shadow-neon'
                  : 'bg-white/10 hover:bg-white/15 border-white/15 text-zinc-200'
              }`}
            >
              {config.enabled && config.mode !== 'none' ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              )}
              AI Background {config.enabled && config.mode !== 'none' ? 'ON' : 'OFF'}
            </button>

            {onTogglePreviewOriginal && (
              <button
                type="button"
                data-testid="live-bg-preview-original"
                disabled={!isCameraActive && !config.enabled}
                onClick={onTogglePreviewOriginal}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition disabled:opacity-40 ${
                  previewOriginal
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {previewOriginal ? 'Showing Original Camera' : 'Preview Original'}
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search default backgrounds..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-cyan-400/50"
            />
          </div>
        </div>

        {/* 5 Primary Pre-Recording Background Modes */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="live-bg-upload-btn"
            onClick={() => uploadInputRef.current?.click()}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
              config.enabled && config.mode === 'custom-image'
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 shadow-neon'
                : 'bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 hover:from-cyan-500/30 hover:to-emerald-500/30 border-cyan-400/45 text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5 text-cyan-300" />
            Upload from Computer
          </button>

          <button
            type="button"
            data-testid="live-bg-default-btn"
            onClick={() =>
              onChange({
                ...config,
                enabled: true,
                mode: 'preset',
                presetId: config.presetId ?? BACKGROUND_CATALOG[0]?.id ?? 'studio-minimalist',
                blur: 0,
              })
            }
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
              config.enabled && config.mode === 'preset'
                ? 'bg-violet-500/25 border-violet-400 text-white'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 text-violet-400" />
            Default Backgrounds
          </button>

          <label
            data-testid="live-bg-solid-btn"
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border cursor-pointer transition ${
              config.enabled && config.mode === 'custom-color'
                ? 'bg-blue-500/25 border-blue-400 text-white'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Palette className="w-3.5 h-3.5 text-pink-400" />
            <span>Solid Colours</span>
            <input
              type="color"
              value={config.customColor}
              onChange={(e) =>
                onChange({
                  ...config,
                  enabled: true,
                  mode: 'custom-color',
                  presetId: null,
                  customColor: e.target.value,
                })
              }
              className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
            />
          </label>

          <button
            type="button"
            data-testid="live-bg-blur-btn"
            onClick={() =>
              onChange({
                ...config,
                enabled: true,
                mode: 'blur',
                presetId: null,
                blur: Math.max(10, config.blur || 14),
              })
            }
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
              config.enabled && config.mode === 'blur'
                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Droplets className="w-3.5 h-3.5 text-cyan-400" />
            Blur Background
          </button>

          <button
            type="button"
            data-testid="live-bg-transparent-btn"
            onClick={() =>
              onChange({
                ...config,
                enabled: true,
                mode: 'transparent',
                presetId: null,
              })
            }
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
              config.enabled && config.mode === 'transparent'
                ? 'bg-indigo-500/25 border-indigo-400 text-indigo-100'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Grid className="w-3.5 h-3.5 text-indigo-300" />
            Transparent Background
          </button>

          <button
            type="button"
            data-testid="live-bg-original-btn"
            onClick={() => onChange({ ...config, enabled: false, mode: 'none', presetId: null })}
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
              !config.enabled || config.mode === 'none'
                ? 'bg-zinc-700/45 border-zinc-400/50 text-white'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            None
          </button>

          <div className="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-white/5 border border-white/10" title="Quick Solid Background Colors">
            {[
              { label: 'White', color: '#ffffff' },
              { label: 'Black', color: '#050507' },
              { label: 'Red', color: '#dc2626' },
              { label: 'Blue', color: '#1d4ed8' },
              { label: 'Purple', color: '#7c3aed' },
              { label: 'Green', color: '#16a34a' },
            ].map((sw) => {
              const active =
                config.enabled &&
                config.mode === 'custom-color' &&
                config.customColor.toLowerCase() === sw.color;
              return (
                <button
                  key={sw.color}
                  type="button"
                  title={`Solid ${sw.label}`}
                  onClick={() =>
                    onChange({
                      ...config,
                      enabled: true,
                      mode: 'custom-color',
                      presetId: null,
                      customColor: sw.color,
                    })
                  }
                  className={`w-5 h-5 rounded-full border transition ${
                    active ? 'ring-2 ring-cyan-400 border-white scale-110' : 'border-white/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.color }}
                />
              );
            })}
          </div>
        </div>

        {uploadError && (
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* Uploaded Background Preview Strip (Replace / Remove / Launch Camera) */}
        {config.customImageUrl && (
          <div
            data-testid="live-bg-uploaded-card"
            className="p-2.5 rounded-xl bg-black/40 border border-cyan-400/30 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={config.customImageUrl}
                alt={config.customImageName || 'Selected Background'}
                className="w-16 h-10 rounded-lg object-cover border border-white/15 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {config.customImageName || 'Custom Background Picture'}
                </div>
                <div className="text-[11px] text-emerald-300">
                  {config.enabled && config.mode === 'custom-image'
                    ? 'Active behind you in real-time preview & recording'
                    : 'Saved in session — click Replace or select Custom Image'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isCameraActive && onStartCamera && (
                <button
                  type="button"
                  onClick={onStartCamera}
                  className="px-3 py-1.5 rounded-lg neon-gradient-btn text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Start Camera Now
                </button>
              )}
              <button
                type="button"
                data-testid="live-bg-replace-btn"
                onClick={() => uploadInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 text-xs font-semibold flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Replace
              </button>
              <button
                type="button"
                data-testid="live-bg-remove-btn"
                onClick={handleRemoveCustomBackground}
                className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Background
              </button>
            </div>
          </div>
        )}

        {/* Horizontal Category Navigation */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {BACKGROUND_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${
                category === cat.id
                  ? 'bg-gradient-to-r from-violet-600/35 to-cyan-500/25 border-cyan-400/50 text-white'
                  : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {cat.label}
              {cat.id === 'favorites' && favorites.length > 0 && ` (${favorites.length})`}
              {cat.id === 'recent' && recentIds.length > 0 && ` (${recentIds.length})`}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Thumbnail Grid + Advanced Background Controls */}
      <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-12' : 'xl:grid-cols-12'} gap-4`}>
        {/* Thumbnail Grid */}
        <div className={`${compact ? 'lg:col-span-8' : 'xl:col-span-8'} glass-panel rounded-2xl p-4`}>
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              {category === 'favorites'
                ? 'No favorite backgrounds yet. Click the ★ icon on any background to save it here.'
                : category === 'recent'
                  ? 'No recently used backgrounds yet.'
                  : 'No backgrounds match your search.'}
            </div>
          ) : (
            <div
              className={`grid grid-cols-2 sm:grid-cols-3 ${
                compact ? 'md:grid-cols-4' : 'md:grid-cols-4'
              } gap-3 max-h-[420px] overflow-y-auto pr-1`}
            >
              {filtered.map((preset) => (
                <BackgroundThumbCard
                  key={preset.id}
                  preset={preset}
                  selected={config.enabled && config.mode === 'preset' && config.presetId === preset.id}
                  isFavorite={favorites.includes(preset.id)}
                  onSelect={() => selectPreset(preset)}
                  onToggleFavorite={(e) => toggleFavorite(preset.id, e)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Advanced Background Controls Side Panel */}
        <div className={`${compact ? 'lg:col-span-4' : 'xl:col-span-4'} glass-panel rounded-2xl p-4 space-y-3 text-xs`}>
          <div className="flex items-center justify-between">
            <div className="font-semibold text-sm text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-400" />
              Background Controls
            </div>
            <button
              onClick={() => onChange({ ...DEFAULT_VIRTUAL_BACKGROUND })}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          </div>

          {/* Fill Frame vs Fit to Screen */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="live-bg-fill-btn"
              onClick={() => onChange({ ...config, fitMode: 'fill', zoom: 1, offsetX: 0, offsetY: 0 })}
              className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                (config.fitMode ?? 'fill') === 'fill'
                  ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
              }`}
            >
              <Maximize2 className="w-3 h-3" />
              Fill Frame
            </button>
            <button
              type="button"
              data-testid="live-bg-fit-btn"
              onClick={() => onChange({ ...config, fitMode: 'fit', zoom: 1, offsetX: 0, offsetY: 0 })}
              className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                config.fitMode === 'fit'
                  ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
              }`}
            >
              <Minimize2 className="w-3 h-3" />
              Fit to Screen
            </button>
          </div>

          <BgSlider
            label="Background Zoom"
            value={config.zoom}
            min={0.4}
            max={3.0}
            step={0.05}
            unit="x"
            onChange={(v) => onChange({ ...config, zoom: v })}
          />
          <BgSlider
            label="Move Left / Right"
            value={config.offsetX}
            min={-100}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => onChange({ ...config, offsetX: v })}
          />
          <BgSlider
            label="Move Up / Down"
            value={config.offsetY}
            min={-100}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => onChange({ ...config, offsetY: v })}
          />
          <BgSlider
            label="Background Intensity"
            value={config.intensity}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => onChange({ ...config, intensity: v })}
          />
          <BgSlider
            label="Background Blur"
            value={config.blur}
            min={0}
            max={24}
            step={1}
            unit="px"
            onChange={(v) => onChange({ ...config, blur: v })}
          />
          <BgSlider
            label="Brightness"
            value={config.brightness}
            min={40}
            max={180}
            step={2}
            unit="%"
            onChange={(v) => onChange({ ...config, brightness: v })}
          />
          <BgSlider
            label="Contrast"
            value={config.contrast}
            min={40}
            max={180}
            step={2}
            unit="%"
            onChange={(v) => onChange({ ...config, contrast: v })}
          />
          <BgSlider
            label="Edge Smoothness"
            value={config.edgeFeather}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => onChange({ ...config, edgeFeather: v })}
          />
        </div>
      </div>
    </div>
  );
};

const BgSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step, unit, onChange }) => (
  <label className="block space-y-1">
    <div className="flex justify-between text-zinc-300">
      <span>{label}</span>
      <span className="font-mono text-cyan-300">
        {step < 1 ? value.toFixed(2) : value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 bg-white/10 rounded-lg cursor-pointer"
    />
  </label>
);

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Ban,
  Camera,
  Check,
  Copy,
  Droplets,
  Eye,
  EyeOff,
  Grid,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BACKGROUND_CATALOG,
  BACKGROUND_CATEGORIES,
} from '@/backgrounds/backgroundCatalog';
import { useBackgroundThumbnail } from '@/backgrounds/backgroundScenePainter';
import {
  BackgroundCategory,
  BackgroundLayer,
  DEFAULT_VIRTUAL_BACKGROUND,
  UploadedBackgroundItem,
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

function readImageFileAsItem(file: File): Promise<UploadedBackgroundItem> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error(`Invalid image data for ${file.name}`));
        return;
      }
      const dataUrl = reader.result;
      const probe = new Image();
      probe.onload = () => {
        resolve({
          id: `bgimg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          imageUrl: dataUrl,
          width: probe.naturalWidth || undefined,
          height: probe.naturalHeight || undefined,
          createdAt: Date.now(),
        });
      };
      probe.onerror = () => {
        resolve({
          id: `bgimg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          imageUrl: dataUrl,
          createdAt: Date.now(),
        });
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function createLayerFromItem(
  item: UploadedBackgroundItem,
  existingCount: number,
  forceFullScreen = false
): BackgroundLayer {
  const isAdditional = !forceFullScreen && existingCount > 0;
  const staggerIdx = existingCount % 4;
  const offsets: [number, number][] = [
    [0, 0],
    [-22, -16],
    [22, -16],
    [0, 18],
  ];
  const [ox, oy] = isAdditional ? offsets[staggerIdx] : [0, 0];
  return {
    id: `bglayer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: item.name,
    sourceId: item.id,
    imageUrl: item.imageUrl,
    visible: true,
    fitMode: isAdditional ? 'fit' : 'fill',
    zoom: isAdditional ? 0.55 : 1.0,
    offsetX: ox,
    offsetY: oy,
    rotation: 0,
    opacity: 100,
  };
}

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
  const [previewItem, setPreviewItem] = useState<UploadedBackgroundItem | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [replaceTargetLayerId, setReplaceTargetLayerId] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const replaceLayerInputRef = useRef<HTMLInputElement>(null);

  const uploadedImages = config.uploadedImages ?? [];
  const layers = config.layers ?? [];
  const activeLayer =
    layers.find((l) => l.id === config.activeLayerId) ?? layers[layers.length - 1] ?? null;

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

  const handleUploadCustom = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const validFiles: File[] = [];
    const invalidNames: string[] = [];
    for (const f of files) {
      const ok =
        (f.type && SUPPORTED_IMAGE_MIME.has(f.type.toLowerCase())) ||
        SUPPORTED_IMAGE_EXT.test(f.name);
      if (ok) validFiles.push(f);
      else invalidNames.push(f.name);
    }

    if (validFiles.length === 0) {
      setUploadError('Unsupported image format. Please choose JPG, JPEG, PNG, or WEBP pictures.');
      return;
    }

    setUploadError(
      invalidNames.length > 0
        ? `Skipped unsupported file(s): ${invalidNames.join(', ')}. Supported: JPG, JPEG, PNG, WEBP.`
        : null
    );

    try {
      const items = await Promise.all(validFiles.map(readImageFileAsItem));
      const nextGallery = [...uploadedImages, ...items];
      const existingLayers = config.layers ?? [];
      let nextLayers = [...existingLayers];
      let nextActiveLayerId = config.activeLayerId ?? null;

      if (existingLayers.length === 0) {
        // First upload: make first picture the full-screen base background + add any extra batch items as layers
        const firstLayer = createLayerFromItem(items[0], 0, true);
        nextLayers.push(firstLayer);
        nextActiveLayerId = firstLayer.id;
        for (let i = 1; i < items.length; i++) {
          const extra = createLayerFromItem(items[i], nextLayers.length, false);
          nextLayers.push(extra);
          nextActiveLayerId = extra.id;
        }
      } else {
        // Adding more pictures later: keep existing gallery & layers untouched; add new picture(s) to gallery
        // and if already in custom-image mode with 1 image or multi-upload, activate latest layer nicely
        if (items.length === 1 && config.mode !== 'custom-image') {
          const lyr = createLayerFromItem(items[0], nextLayers.length, true);
          nextLayers.push(lyr);
          nextActiveLayerId = lyr.id;
        }
      }

      const baseImg = nextLayers[0]?.imageUrl ?? items[0].imageUrl;
      const baseName = nextLayers[0]?.name ?? items[0].name;

      onChange({
        ...config,
        enabled: true,
        mode: 'custom-image',
        presetId: null,
        customImageUrl: baseImg,
        customImageName: baseName,
        uploadedImages: nextGallery,
        layers: nextLayers,
        activeLayerId: nextActiveLayerId,
        blur: 0,
      });
    } catch {
      setUploadError('Could not read one or more image files. Please try another picture.');
    }
  };

  const handleSelectItemAsBase = (item: UploadedBackgroundItem) => {
    const existingLayers = [...(config.layers ?? [])];
    const baseLayer = createLayerFromItem(item, 0, true);
    let nextLayers: BackgroundLayer[];
    if (existingLayers.length === 0) {
      nextLayers = [baseLayer];
    } else {
      nextLayers = [baseLayer, ...existingLayers.slice(1)];
    }
    onChange({
      ...config,
      enabled: true,
      mode: 'custom-image',
      presetId: null,
      customImageUrl: item.imageUrl,
      customImageName: item.name,
      layers: nextLayers,
      activeLayerId: baseLayer.id,
      blur: 0,
    });
  };

  const handleAddItemAsLayer = (item: UploadedBackgroundItem) => {
    const existingLayers = [...(config.layers ?? [])];
    const newLayer = createLayerFromItem(item, existingLayers.length, existingLayers.length === 0);
    const nextLayers = [...existingLayers, newLayer];
    onChange({
      ...config,
      enabled: true,
      mode: 'custom-image',
      presetId: null,
      customImageUrl: nextLayers[0].imageUrl,
      customImageName: nextLayers[0].name,
      layers: nextLayers,
      activeLayerId: newLayer.id,
      blur: 0,
    });
  };

  const handleRemoveGalleryItem = (itemId: string) => {
    const nextGallery = uploadedImages.filter((u) => u.id !== itemId);
    const nextLayers = (config.layers ?? []).filter((l) => l.sourceId !== itemId);
    const stillActive = nextLayers.some((l) => l.id === config.activeLayerId);
    const nextActiveId = stillActive
      ? config.activeLayerId
      : nextLayers[nextLayers.length - 1]?.id ?? null;

    if (nextGallery.length === 0 && nextLayers.length === 0) {
      onChange({
        ...config,
        enabled: false,
        mode: 'none',
        customImageUrl: null,
        customImageName: undefined,
        uploadedImages: [],
        layers: [],
        activeLayerId: null,
      });
    } else {
      const nextBase = nextLayers[0] ?? null;
      onChange({
        ...config,
        uploadedImages: nextGallery,
        layers: nextLayers,
        activeLayerId: nextActiveId,
        customImageUrl: nextBase ? nextBase.imageUrl : nextGallery[0]?.imageUrl ?? null,
        customImageName: nextBase ? nextBase.name : nextGallery[0]?.name,
        ...(nextLayers.length === 0 && config.mode === 'custom-image'
          ? { enabled: false, mode: 'none' }
          : {}),
      });
    }
    if (previewItem?.id === itemId) setPreviewItem(null);
  };

  const handleClearAllUploaded = () => {
    setConfirmClearAll(false);
    setPreviewItem(null);
    setUploadError(null);
    onChange({
      ...config,
      enabled: config.mode === 'custom-image' ? false : config.enabled,
      mode: config.mode === 'custom-image' ? 'none' : config.mode,
      customImageUrl: null,
      customImageName: undefined,
      uploadedImages: [],
      layers: [],
      activeLayerId: null,
      zoom: 1.0,
      offsetX: 0,
      offsetY: 0,
    });
  };

  const updateLayerById = (layerId: string, partial: Partial<BackgroundLayer>) => {
    const nextLayers = (config.layers ?? []).map((l) => (l.id === layerId ? { ...l, ...partial } : l));
    const base = nextLayers[0];
    onChange({
      ...config,
      layers: nextLayers,
      ...(base ? { customImageUrl: base.imageUrl, customImageName: base.name } : {}),
    });
  };

  const handleMoveLayer = (index: number, delta: -1 | 1) => {
    const list = [...(config.layers ?? [])];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const [moved] = list.splice(index, 1);
    list.splice(target, 0, moved);
    onChange({
      ...config,
      layers: list,
      customImageUrl: list[0]?.imageUrl ?? config.customImageUrl,
      customImageName: list[0]?.name ?? config.customImageName,
    });
  };

  const handleDuplicateLayer = (layer: BackgroundLayer) => {
    const copy: BackgroundLayer = {
      ...layer,
      id: `bglayer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${layer.name} (Copy)`,
      offsetX: Math.max(-95, Math.min(95, layer.offsetX + 10)),
      offsetY: Math.max(-95, Math.min(95, layer.offsetY + 10)),
    };
    const nextLayers = [...(config.layers ?? []), copy];
    onChange({
      ...config,
      enabled: true,
      mode: 'custom-image',
      layers: nextLayers,
      activeLayerId: copy.id,
    });
  };

  const handleRemoveLayerOnly = (layerId: string) => {
    const nextLayers = (config.layers ?? []).filter((l) => l.id !== layerId);
    const nextActiveId =
      config.activeLayerId === layerId
        ? nextLayers[nextLayers.length - 1]?.id ?? null
        : config.activeLayerId;
    onChange({
      ...config,
      layers: nextLayers,
      activeLayerId: nextActiveId,
      customImageUrl: nextLayers[0]?.imageUrl ?? uploadedImages[0]?.imageUrl ?? null,
      customImageName: nextLayers[0]?.name ?? uploadedImages[0]?.name,
      ...(nextLayers.length === 0 && config.mode === 'custom-image'
        ? { enabled: false, mode: 'none' }
        : {}),
    });
  };

  const handleReplaceLayerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = replaceTargetLayerId;
    e.target.value = '';
    setReplaceTargetLayerId(null);
    if (!file || !targetId) return;
    const ok =
      (file.type && SUPPORTED_IMAGE_MIME.has(file.type.toLowerCase())) ||
      SUPPORTED_IMAGE_EXT.test(file.name);
    if (!ok) {
      setUploadError('Unsupported image format. Please choose JPG, JPEG, PNG, or WEBP.');
      return;
    }
    setUploadError(null);
    try {
      const item = await readImageFileAsItem(file);
      const nextGallery = [...uploadedImages, item];
      const nextLayers = (config.layers ?? []).map((l) =>
        l.id === targetId ? { ...l, name: item.name, sourceId: item.id, imageUrl: item.imageUrl } : l
      );
      onChange({
        ...config,
        enabled: true,
        mode: 'custom-image',
        uploadedImages: nextGallery,
        layers: nextLayers,
        customImageUrl: nextLayers[0]?.imageUrl ?? item.imageUrl,
        customImageName: nextLayers[0]?.name ?? item.name,
      });
    } catch {
      setUploadError('Could not read the replacement image file.');
    }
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
        multiple
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handleUploadCustom(e)}
      />
      <input
        ref={replaceLayerInputRef}
        data-testid="live-bg-replace-layer-input"
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handleReplaceLayerFile(e)}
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
            Upload Backgrounds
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

        {/* MY BACKGROUNDS: MULTI-IMAGE GALLERY + LAYER MANAGER */}
        <div
          data-testid="my-backgrounds-section"
          className="p-3 rounded-2xl bg-black/35 border border-cyan-400/25 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              <span className="text-xs sm:text-sm font-bold text-white">
                My Backgrounds ({uploadedImages.length})
              </span>
              <span className="text-[10px] text-zinc-400 hidden sm:inline">
                Upload 1 or multiple JPG, PNG, WEBP pictures · Stack multiple layers behind person
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="my-bg-add-new-btn"
                onClick={() => uploadInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 text-[11px] font-semibold flex items-center gap-1 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add New Background
              </button>
              {uploadedImages.length > 0 && (
                <button
                  type="button"
                  data-testid="my-bg-clear-all-btn"
                  onClick={() => setConfirmClearAll(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-[11px] font-semibold flex items-center gap-1 transition"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear All
                </button>
              )}
              {!isCameraActive && onStartCamera && uploadedImages.length > 0 && (
                <button
                  type="button"
                  onClick={onStartCamera}
                  className="px-2.5 py-1.5 rounded-lg neon-gradient-btn text-white text-[11px] font-semibold flex items-center gap-1"
                >
                  <Camera className="w-3 h-3" />
                  Start Camera
                </button>
              )}
            </div>
          </div>

          {confirmClearAll && (
            <div
              data-testid="my-bg-clear-confirm-bar"
              className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-400/45 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="text-rose-100 font-medium">
                Remove all {uploadedImages.length} uploaded background picture{uploadedImages.length === 1 ? '' : 's'} and active layers?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="my-bg-clear-cancel-btn"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-200 text-[11px] font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="my-bg-clear-confirm-btn"
                  onClick={handleClearAllUploaded}
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                >
                  Confirm Clear All
                </button>
              </div>
            </div>
          )}

          {uploadedImages.length === 0 ? (
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="w-full py-5 px-4 rounded-xl border border-dashed border-cyan-400/35 bg-white/[0.02] hover:bg-cyan-500/10 text-center space-y-1 transition"
            >
              <Upload className="w-5 h-5 text-cyan-300 mx-auto" />
              <div className="text-xs font-semibold text-zinc-200">
                Click &ldquo;Upload Backgrounds&rdquo; to select 1 or multiple pictures from your computer
              </div>
              <div className="text-[10px] text-zinc-400">
                Supports JPG, JPEG, PNG, and WEBP · Add more images anytime
              </div>
            </button>
          ) : (
            <div
              data-testid="my-bg-gallery"
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 max-h-60 overflow-y-auto pr-1"
            >
              {uploadedImages.map((item, idx) => {
                const isBaseSelected =
                  config.enabled && config.mode === 'custom-image' && layers[0]?.sourceId === item.id;
                const layerCount = layers.filter((l) => l.sourceId === item.id).length;
                return (
                  <div
                    key={item.id}
                    data-testid={`my-bg-card-${idx}`}
                    className={`rounded-xl overflow-hidden border bg-[#0e0e18] flex flex-col transition ${
                      isBaseSelected || layerCount > 0
                        ? 'border-cyan-400/70 ring-1 ring-cyan-400/35'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="relative aspect-video bg-black overflow-hidden group">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        data-testid={`my-bg-item-preview-${idx}`}
                        onClick={() => setPreviewItem(item)}
                        title="Preview full picture"
                        className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 hover:bg-black text-zinc-100 text-[9px] font-semibold flex items-center gap-0.5 border border-white/15"
                      >
                        <Eye className="w-2.5 h-2.5 text-cyan-300" />
                        Preview
                      </button>
                      <button
                        type="button"
                        data-testid={`my-bg-item-remove-${idx}`}
                        onClick={() => handleRemoveGalleryItem(item.id)}
                        title="Remove this uploaded picture"
                        className="absolute top-1 right-1 p-1 rounded bg-rose-600/85 hover:bg-rose-500 text-white transition"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                      {layerCount > 0 && (
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-cyan-500/90 text-[#031016] text-[9px] font-bold">
                          {isBaseSelected ? 'Base' : `${layerCount} Layer`}
                        </span>
                      )}
                      {item.width && item.height && (
                        <span className="absolute bottom-1 right-1 px-1 rounded bg-black/70 text-zinc-300 text-[8px] font-mono">
                          {item.width}×{item.height}
                        </span>
                      )}
                    </div>

                    <div className="p-1.5 space-y-1.5">
                      <div className="text-[10px] font-semibold text-zinc-200 truncate" title={item.name}>
                        {item.name}
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          data-testid={`my-bg-item-select-${idx}`}
                          onClick={() => handleSelectItemAsBase(item)}
                          className={`py-1 px-1 rounded text-[9px] font-bold transition ${
                            isBaseSelected
                              ? 'bg-cyan-500 text-[#041017]'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                        >
                          Select BG
                        </button>
                        <button
                          type="button"
                          data-testid={`my-bg-item-add-${idx}`}
                          onClick={() => handleAddItemAsLayer(item)}
                          className="py-1 px-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-[9px] font-bold flex items-center justify-center gap-0.5 transition"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          Add Layer
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Background Layer Manager */}
          {layers.length > 0 && (
            <div
              data-testid="bg-layer-manager"
              className="pt-2 border-t border-white/10 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                  <Layers className="w-3.5 h-3.5 text-cyan-400" />
                  Background Layer Manager ({layers.length})
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-zinc-400 hidden sm:inline">
                    All layers render behind your AI-isolated foreground
                  </span>
                  <button
                    type="button"
                    data-testid="layer-add-btn"
                    onClick={() => {
                      const pick = uploadedImages[layers.length % Math.max(1, uploadedImages.length)];
                      if (pick) handleAddItemAsLayer(pick);
                      else uploadInputRef.current?.click();
                    }}
                    className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[10px] font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Add Layer
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {[...layers].reverse().map((layer, revIdx) => {
                  const actualIdx = layers.length - 1 - revIdx;
                  const isSelected = activeLayer?.id === layer.id;
                  return (
                    <div
                      key={layer.id}
                      data-testid={`bg-layer-row-${actualIdx}`}
                      onClick={() => onChange({ ...config, activeLayerId: layer.id })}
                      className={`p-1.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition ${
                        isSelected
                          ? 'bg-cyan-500/15 border-cyan-400/60'
                          : 'bg-black/40 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={layer.imageUrl}
                          alt={layer.name}
                          className="w-10 h-7 rounded object-cover border border-white/15 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-white truncate">
                            {actualIdx === 0 ? 'Base: ' : `L${actualIdx + 1}: `}
                            {layer.name}
                          </div>
                          <div className="text-[9px] text-zinc-400 font-mono">
                            {layer.fitMode === 'fit' ? 'Fit' : 'Full'} · {layer.zoom.toFixed(2)}x · {layer.opacity}% · {layer.rotation}°
                          </div>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          data-testid={`layer-toggle-vis-${actualIdx}`}
                          onClick={() => updateLayerById(layer.id, { visible: !layer.visible })}
                          title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                          className={`p-1 rounded bg-white/5 hover:bg-white/15 ${
                            layer.visible ? 'text-emerald-300' : 'text-zinc-500'
                          }`}
                        >
                          {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          data-testid={`layer-move-up-${actualIdx}`}
                          disabled={actualIdx === layers.length - 1}
                          onClick={() => handleMoveLayer(actualIdx, 1)}
                          title="Move Layer Up (Front)"
                          className="p-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-30 text-zinc-200"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          data-testid={`layer-move-down-${actualIdx}`}
                          disabled={actualIdx === 0}
                          onClick={() => handleMoveLayer(actualIdx, -1)}
                          title="Move Layer Down (Back)"
                          className="p-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-30 text-zinc-200"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          data-testid={`layer-duplicate-${actualIdx}`}
                          onClick={() => handleDuplicateLayer(layer)}
                          title="Duplicate Layer"
                          className="p-1 rounded bg-white/5 hover:bg-white/15 text-cyan-300"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          data-testid={`layer-replace-${actualIdx}`}
                          onClick={() => {
                            setReplaceTargetLayerId(layer.id);
                            replaceLayerInputRef.current?.click();
                          }}
                          title="Replace Layer Image"
                          className="p-1 rounded bg-white/5 hover:bg-white/15 text-amber-300"
                        >
                          <RefreshCw className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          data-testid={`layer-remove-${actualIdx}`}
                          onClick={() => handleRemoveLayerOnly(layer.id)}
                          title="Remove Layer"
                          className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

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
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-sm text-white flex items-center gap-2 min-w-0">
              <Sliders className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="truncate">
                {config.mode === 'custom-image' && activeLayer
                  ? `Layer: ${activeLayer.name}`
                  : 'Background Controls'}
              </span>
            </div>
            <button
              onClick={() => {
                if (config.mode === 'custom-image' && activeLayer) {
                  updateLayerById(activeLayer.id, {
                    fitMode: 'fill',
                    zoom: 1.0,
                    offsetX: 0,
                    offsetY: 0,
                    rotation: 0,
                    opacity: 100,
                  });
                } else {
                  onChange({ ...DEFAULT_VIRTUAL_BACKGROUND });
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          </div>

          {(() => {
            const editingLayer = config.mode === 'custom-image' ? activeLayer : null;
            const curFitMode = editingLayer ? editingLayer.fitMode : config.fitMode ?? 'fill';
            const curZoom = editingLayer ? editingLayer.zoom : config.zoom;
            const curOffsetX = editingLayer ? editingLayer.offsetX : config.offsetX;
            const curOffsetY = editingLayer ? editingLayer.offsetY : config.offsetY;
            const curRotation = editingLayer ? editingLayer.rotation : 0;
            const curOpacity = editingLayer ? editingLayer.opacity : 100;

            const patchLayerOrConfig = (partial: {
              fitMode?: 'fill' | 'fit';
              zoom?: number;
              offsetX?: number;
              offsetY?: number;
              rotation?: number;
              opacity?: number;
            }) => {
              if (editingLayer) {
                updateLayerById(editingLayer.id, partial);
              } else {
                onChange({
                  ...config,
                  ...(partial.fitMode !== undefined ? { fitMode: partial.fitMode } : {}),
                  ...(partial.zoom !== undefined ? { zoom: partial.zoom } : {}),
                  ...(partial.offsetX !== undefined ? { offsetX: partial.offsetX } : {}),
                  ...(partial.offsetY !== undefined ? { offsetY: partial.offsetY } : {}),
                });
              }
            };

            return (
              <>
                {/* Full Screen Background vs Fit to Screen */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="live-bg-fill-btn"
                    onClick={() =>
                      patchLayerOrConfig({ fitMode: 'fill', zoom: 1, offsetX: 0, offsetY: 0 })
                    }
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                      curFitMode === 'fill'
                        ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                        : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
                    }`}
                  >
                    <Maximize2 className="w-3 h-3" />
                    Full Screen
                  </button>
                  <button
                    type="button"
                    data-testid="live-bg-fit-btn"
                    onClick={() =>
                      patchLayerOrConfig({ fitMode: 'fit', zoom: 1, offsetX: 0, offsetY: 0 })
                    }
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                      curFitMode === 'fit'
                        ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                        : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
                    }`}
                  >
                    <Minimize2 className="w-3 h-3" />
                    Fit to Screen
                  </button>
                </div>

                {/* Zoom In / Zoom Out */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-zinc-300">
                    <span>Resize / Zoom</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-testid="live-bg-zoom-out"
                        onClick={() =>
                          patchLayerOrConfig({ zoom: Math.max(0.25, +(curZoom - 0.1).toFixed(2)) })
                        }
                        title="Zoom Out"
                        className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 flex items-center justify-center"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono text-cyan-300 w-10 text-center">
                        {curZoom.toFixed(2)}x
                      </span>
                      <button
                        type="button"
                        data-testid="live-bg-zoom-in"
                        onClick={() =>
                          patchLayerOrConfig({ zoom: Math.min(3.5, +(curZoom + 0.1).toFixed(2)) })
                        }
                        title="Zoom In"
                        className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    data-testid="live-bg-zoom-slider"
                    type="range"
                    min={0.25}
                    max={3.5}
                    step={0.05}
                    value={curZoom}
                    onChange={(e) => patchLayerOrConfig({ zoom: parseFloat(e.target.value) })}
                    className="w-full h-1.5 bg-white/10 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Move Left / Right + Quick Buttons */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-zinc-300">
                    <span>Move Left / Right</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-testid="live-bg-move-left"
                        onClick={() =>
                          patchLayerOrConfig({ offsetX: Math.max(-100, curOffsetX - 5) })
                        }
                        className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px]"
                      >
                        ◀
                      </button>
                      <span className="font-mono text-cyan-300 w-9 text-center">{curOffsetX}%</span>
                      <button
                        type="button"
                        data-testid="live-bg-move-right"
                        onClick={() =>
                          patchLayerOrConfig({ offsetX: Math.min(100, curOffsetX + 5) })
                        }
                        className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px]"
                      >
                        ▶
                      </button>
                    </div>
                  </div>
                  <input
                    data-testid="live-bg-x-slider"
                    type="range"
                    min={-100}
                    max={100}
                    step={1}
                    value={curOffsetX}
                    onChange={(e) => patchLayerOrConfig({ offsetX: parseFloat(e.target.value) })}
                    className="w-full h-1.5 bg-white/10 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Move Up / Down + Quick Buttons */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-zinc-300">
                    <span>Move Up / Down</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-testid="live-bg-move-up"
                        onClick={() =>
                          patchLayerOrConfig({ offsetY: Math.max(-100, curOffsetY - 5) })
                        }
                        className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px]"
                      >
                        ▲
                      </button>
                      <span className="font-mono text-cyan-300 w-9 text-center">{curOffsetY}%</span>
                      <button
                        type="button"
                        data-testid="live-bg-move-down"
                        onClick={() =>
                          patchLayerOrConfig({ offsetY: Math.min(100, curOffsetY + 5) })
                        }
                        className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px]"
                      >
                        ▼
                      </button>
                    </div>
                  </div>
                  <input
                    data-testid="live-bg-y-slider"
                    type="range"
                    min={-100}
                    max={100}
                    step={1}
                    value={curOffsetY}
                    onChange={(e) => patchLayerOrConfig({ offsetY: parseFloat(e.target.value) })}
                    className="w-full h-1.5 bg-white/10 rounded-lg cursor-pointer"
                  />
                </div>

                {editingLayer && (
                  <>
                    <BgSlider
                      label="Rotate"
                      value={curRotation}
                      min={-180}
                      max={180}
                      step={1}
                      unit="°"
                      onChange={(v) => patchLayerOrConfig({ rotation: v })}
                    />
                    <BgSlider
                      label="Layer Opacity"
                      value={curOpacity}
                      min={0}
                      max={100}
                      step={1}
                      unit="%"
                      onChange={(v) => patchLayerOrConfig({ opacity: v })}
                    />
                  </>
                )}
              </>
            );
          })()}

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

      {/* Background Picture Preview Lightbox */}
      {previewItem && (
        <div
          data-testid="my-bg-preview-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="glass-panel rounded-2xl max-w-2xl w-full p-4 border border-white/15 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">{previewItem.name}</div>
                {previewItem.width && previewItem.height && (
                  <div className="text-[11px] text-zinc-400">
                    {previewItem.width} × {previewItem.height}px
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewItem.imageUrl}
              alt={previewItem.name}
              className="w-full max-h-[60vh] object-contain rounded-xl bg-black border border-white/10"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  handleSelectItemAsBase(previewItem);
                  setPreviewItem(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-100 text-xs font-semibold"
              >
                Select as Main Background
              </button>
              <button
                type="button"
                onClick={() => {
                  handleAddItemAsLayer(previewItem);
                  setPreviewItem(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 text-xs font-semibold"
              >
                + Add as Layer
              </button>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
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

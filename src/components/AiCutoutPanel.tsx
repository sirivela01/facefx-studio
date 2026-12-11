import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Brush,
  Check,
  Crosshair,
  Download,
  Eraser,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AiCutoutBgType,
  AiCutoutConfig,
  AiCutoutManualTool,
  DEFAULT_AI_CUTOUT_CONFIG,
} from '@/types/studio';
import { BACKGROUND_CATALOG } from '@/backgrounds/backgroundCatalog';
import { CUTOUT_GRADIENT_PRESETS } from '@/cutout/aiCutoutEngine';

interface AiCutoutPanelProps {
  value: AiCutoutConfig;
  hasClip: boolean;
  processingState: {
    active: boolean;
    progress: number;
    stage: string;
  };
  onChange: (next: AiCutoutConfig, recordUndo?: boolean) => void;
  onRecalculateMask: () => void;
  onAnalyzeFullVideo: () => void;
  onCancelAnalyze: () => void;
  onOpenExport: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

const SOLID_SWATCHES = [
  '#0f172a',
  '#000000',
  '#ffffff',
  '#064e3b',
  '#4c1d95',
  '#7f1d1d',
  '#0c4a6e',
  '#f59e0b',
];

const BG_TYPES: { id: AiCutoutBgType; label: string }[] = [
  { id: 'transparent', label: 'Transparent' },
  { id: 'blur', label: 'Blur' },
  { id: 'solid', label: 'Solid Colours' },
  { id: 'cinematic', label: 'Cinematic Backgrounds' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'custom-image', label: 'Upload from Computer' },
  { id: 'custom-video', label: 'Video BG' },
];

const SUPPORTED_BG_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const SUPPORTED_BG_EXT = /\.(jpe?g|png|webp)$/i;

export const AiCutoutPanel: React.FC<AiCutoutPanelProps> = ({
  value,
  hasClip,
  processingState,
  onChange,
  onRecalculateMask,
  onAnalyzeFullVideo,
  onCancelAnalyze,
  onOpenExport,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}) => {
  const bgImageInputRef = useRef<HTMLInputElement>(null);
  const bgVideoInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const patch = (partial: Partial<AiCutoutConfig>, recordUndo = false) => {
    onChange({ ...value, ...partial }, recordUndo);
  };

  const handleUploadBgImage = (file: File | undefined) => {
    if (!file) return;
    const validType =
      (file.type && SUPPORTED_BG_MIME.has(file.type.toLowerCase())) ||
      SUPPORTED_BG_EXT.test(file.name);
    if (!validType) {
      setUploadError('Unsupported image format. Please choose a JPG, JPEG, PNG, or WEBP image.');
      return;
    }
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        patch(
          {
            enabled: true,
            bgType: 'custom-image',
            bgCustomImageUrl: reader.result,
            bgCustomImageName: file.name,
            bgCustomBlur: 0,
            bgScale: 1.0,
            bgFitMode: value.bgFitMode ?? 'fill',
            bgOffsetX: 0,
            bgOffsetY: 0,
          },
          true
        );
      }
    };
    reader.onerror = () => {
      setUploadError('Could not read the selected image file. Please try another picture.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveCustomBgImage = () => {
    setUploadError(null);
    patch(
      {
        bgType: 'transparent',
        bgCustomImageUrl: null,
        bgCustomImageName: undefined,
        bgScale: 1.0,
        bgFitMode: 'fill',
        bgOffsetX: 0,
        bgOffsetY: 0,
      },
      true
    );
  };

  const handleUploadBgVideo = (file: File | undefined) => {
    if (!file) return;
    if (value.bgCustomVideoUrl && value.bgCustomVideoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(value.bgCustomVideoUrl);
    }
    const url = URL.createObjectURL(file);
    patch(
      {
        enabled: true,
        bgType: 'custom-video',
        bgCustomVideoUrl: url,
        bgCustomVideoName: file.name,
      },
      true
    );
  };

  return (
    <div className="space-y-3.5 text-xs" data-testid="ai-cutout-panel">
      {/* Header & Master On/Off */}
      <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-950/45 via-violet-950/35 to-[#12121d] border border-cyan-400/35 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-sm text-white flex items-center gap-1.5">
              <Scissors className="w-4 h-4 text-cyan-400" />
              AI Video Cutout
            </div>
            <div className="text-[10px] text-cyan-200/80 mt-0.5">
              On-Device Neural Person Segmentation &amp; Tracking
            </div>
          </div>

          <button
            data-testid="ai-cutout-toggle-btn"
            onClick={() => patch({ enabled: !value.enabled }, true)}
            className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition border ${
              value.enabled
                ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200 shadow-neon'
                : 'bg-white/10 hover:bg-white/15 border-white/15 text-zinc-200'
            }`}
          >
            {value.enabled ? <Check className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
            {value.enabled ? 'Cutout On' : 'Enable Cutout'}
          </button>
        </div>

        {/* Auto vs Manual Mode Toggle + Undo/Redo */}
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-2 gap-1 flex-1 bg-black/35 p-1 rounded-xl border border-white/10">
            <button
              data-testid="cutout-mode-auto"
              onClick={() => patch({ enabled: true, mode: 'auto' }, true)}
              className={`py-1.5 rounded-lg font-semibold flex items-center justify-center gap-1 transition ${
                value.mode === 'auto'
                  ? 'bg-cyan-500/30 text-white border border-cyan-400/45'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3 h-3" /> Auto Mode
            </button>
            <button
              data-testid="cutout-mode-manual"
              onClick={() => patch({ enabled: true, mode: 'manual' }, true)}
              className={`py-1.5 rounded-lg font-semibold flex items-center justify-center gap-1 transition ${
                value.mode === 'manual'
                  ? 'bg-violet-500/30 text-white border border-violet-400/45'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Crosshair className="w-3 h-3" /> Manual Refine
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo Cutout Edit"
              className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 border border-white/10 text-zinc-200"
            >
              Undo
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo Cutout Edit"
              className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 border border-white/10 text-zinc-200"
            >
              Redo
            </button>
          </div>
        </div>

        {/* Tracking Toggle + Before/After Preview + Analyze Video */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-zinc-200">
            <input
              type="checkbox"
              checked={value.trackSubject}
              onChange={(e) => patch({ trackSubject: e.target.checked }, true)}
            />
            Track Subject Across Video
          </label>

          <button
            data-testid="cutout-before-after-btn"
            onClick={() => patch({ showBeforeAfter: !value.showBeforeAfter })}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition ${
              value.showBeforeAfter
                ? 'bg-amber-500/25 border-amber-400/50 text-amber-200'
                : 'bg-white/5 border-white/10 text-zinc-300'
            }`}
          >
            <Eye className="w-3 h-3" />
            {value.showBeforeAfter ? 'Before/After On' : 'Before / After'}
          </button>
        </div>

        {value.showBeforeAfter && (
          <label className="block space-y-1 pt-1">
            <div className="flex justify-between text-[11px] text-zinc-300">
              <span>Split Slider (Original / Cutout)</span>
              <span className="font-mono text-cyan-300">{Math.round(value.beforeAfterSplit * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.9}
              step={0.02}
              value={value.beforeAfterSplit}
              onChange={(e) => patch({ beforeAfterSplit: parseFloat(e.target.value) })}
              className="w-full"
            />
          </label>
        )}

        {/* Full-Video Track Analysis Button */}
        <div className="pt-1">
          {processingState.active ? (
            <div className="p-2 rounded-lg bg-black/45 border border-cyan-400/35 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-cyan-200 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {processingState.stage}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-cyan-300 font-bold">{processingState.progress}%</span>
                  <button
                    onClick={onCancelAnalyze}
                    className="px-2 py-0.5 rounded bg-red-500/25 text-red-200 text-[10px]"
                  >
                    Stop
                  </button>
                </div>
              </div>
              <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all"
                  style={{ width: `${processingState.progress}%` }}
                />
              </div>
            </div>
          ) : (
            <button
              data-testid="cutout-analyze-video-btn"
              disabled={!hasClip || !value.enabled}
              onClick={onAnalyzeFullVideo}
              className="w-full py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-40 border border-cyan-400/45 text-cyan-100 font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Process &amp; Track Entire Video
            </button>
          )}
        </div>
      </div>

      {/* MANUAL MODE SELECTION & BRUSH TOOLS */}
      {value.enabled && value.mode === 'manual' && (
        <div
          data-testid="cutout-manual-tools"
          className="p-3 rounded-xl bg-violet-950/25 border border-violet-400/35 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-violet-200">
              Click or Paint Directly on Video Preview
            </span>
            <span className="text-[10px] font-mono text-zinc-400">
              {value.points.length} pts · {value.strokes.length} strokes
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['add-point', '+ Click Subject', Plus, 'bg-emerald-500/25 border-emerald-400/50 text-emerald-100'],
                ['remove-point', '− Remove Area', Minus, 'bg-rose-500/25 border-rose-400/50 text-rose-100'],
                ['add-brush', '+ Include Brush', Brush, 'bg-cyan-500/25 border-cyan-400/50 text-cyan-100'],
                ['remove-brush', '− Exclude Brush', Eraser, 'bg-amber-500/25 border-amber-400/50 text-amber-100'],
              ] as [AiCutoutManualTool, string, React.ComponentType<{ className?: string }>, string][]
            ).map(([toolId, label, Icon, activeCls]) => (
              <button
                key={toolId}
                onClick={() => patch({ manualTool: toolId })}
                className={`py-2 px-2 rounded-lg border font-semibold flex items-center justify-center gap-1.5 transition ${
                  value.manualTool === toolId
                    ? activeCls
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          {(value.manualTool === 'add-brush' || value.manualTool === 'remove-brush') && (
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-300">Brush Radius</span>
                <span className="font-mono text-cyan-300">{value.brushRadius}px</span>
              </div>
              <input
                type="range"
                min={8}
                max={54}
                value={value.brushRadius}
                onChange={(e) => patch({ brushRadius: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          )}

          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              onClick={onRecalculateMask}
              className="py-1.5 px-2 rounded-lg bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/45 text-violet-100 font-semibold flex items-center justify-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              Recalculate Mask
            </button>
            <button
              onClick={() => patch({ points: [], strokes: [] }, true)}
              disabled={value.points.length === 0 && value.strokes.length === 0}
              className="py-1.5 px-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 disabled:opacity-35 border border-red-400/35 text-red-200 font-semibold flex items-center justify-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              Clear Manual Edits
            </button>
          </div>
        </div>
      )}

      {/* BACKGROUND REPLACEMENT OPTIONS */}
      <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
        <input
          ref={bgImageInputRef}
          data-testid="cutout-bg-image-input"
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            handleUploadBgImage(f);
          }}
        />

        <div className="flex items-center justify-between gap-2">
          <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-cyan-400" />
            Background Selection
          </div>
          <button
            data-testid="cutout-upload-bg-btn"
            onClick={() => bgImageInputRef.current?.click()}
            className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 text-[11px] font-semibold flex items-center gap-1.5 transition"
          >
            <Upload className="w-3 h-3 text-cyan-300" />
            Upload Background Image
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {BG_TYPES.map((t) => {
            const isUploadTile = t.id === 'custom-image';
            return (
              <button
                key={t.id}
                data-testid={`cutout-bg-${t.id}`}
                onClick={() => {
                  if (isUploadTile) {
                    bgImageInputRef.current?.click();
                  } else {
                    patch({ enabled: true, bgType: t.id }, true);
                  }
                }}
                className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition flex items-center justify-center gap-1 ${
                  value.bgType === t.id
                    ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                    : isUploadTile
                      ? 'bg-cyan-950/35 hover:bg-cyan-900/40 border-cyan-400/35 text-cyan-100'
                      : 'bg-black/30 hover:bg-white/10 border-white/10 text-zinc-300'
                }`}
              >
                {isUploadTile && <Upload className="w-3 h-3 text-cyan-300 shrink-0" />}
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {uploadError && (
          <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[11px] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-300" />
            <span>{uploadError}</span>
          </div>
        )}

        {value.bgType === 'transparent' && (
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Background completely removed. Export as <strong className="text-zinc-200">WebM</strong> to keep true alpha transparency, or pick a replacement scene below for <strong className="text-zinc-200">MP4</strong>.
          </p>
        )}

        {value.bgType === 'solid' && (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {SOLID_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  onClick={() => patch({ bgSolidColor: hex }, true)}
                  className={`w-7 h-7 rounded-lg border-2 transition ${
                    value.bgSolidColor.toLowerCase() === hex.toLowerCase()
                      ? 'border-cyan-400 scale-110'
                      : 'border-white/20'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
              <label className="ml-1 inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/40 border border-white/15 cursor-pointer">
                <input
                  type="color"
                  value={value.bgSolidColor}
                  onChange={(e) => patch({ bgSolidColor: e.target.value }, true)}
                  className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono text-[10px] text-zinc-300">{value.bgSolidColor}</span>
              </label>
            </div>
          </div>
        )}

        {value.bgType === 'gradient' && (
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            {CUTOUT_GRADIENT_PRESETS.map((g) => (
              <button
                key={g.id}
                onClick={() => patch({ bgGradientId: g.id }, true)}
                className={`p-2 rounded-lg border text-left transition ${
                  value.bgGradientId === g.id
                    ? 'border-cyan-400 ring-1 ring-cyan-400/50'
                    : 'border-white/15 opacity-85 hover:opacity-100'
                }`}
                style={{
                  background: `linear-gradient(135deg, ${g.stops[0]}, ${g.stops[1]}, ${g.stops[2]})`,
                }}
              >
                <span className="text-[10px] font-bold text-white drop-shadow">{g.name}</span>
              </button>
            ))}
          </div>
        )}

        {value.bgType === 'cinematic' && (
          <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1 pt-1">
            {BACKGROUND_CATALOG.filter((b) => b.sceneKind === 'scene').map((p) => (
              <button
                key={p.id}
                onClick={() => patch({ bgPresetId: p.id }, true)}
                className={`p-2 rounded-lg border text-left transition ${
                  value.bgPresetId === p.id
                    ? 'border-cyan-400 bg-cyan-500/20 text-white'
                    : 'border-white/10 bg-black/35 text-zinc-300 hover:border-white/25'
                }`}
              >
                <div className="font-semibold text-[11px] truncate">{p.name}</div>
                <div className="text-[10px] text-zinc-400 capitalize">{p.category}</div>
              </button>
            ))}
          </div>
        )}

        {value.bgType === 'custom-image' && (
          <div className="space-y-2.5 pt-1" data-testid="cutout-custom-image-controls">
            {value.bgCustomImageUrl ? (
              <>
                <div className="flex items-center gap-2.5 p-2 rounded-xl bg-black/40 border border-white/10">
                  <img
                    src={value.bgCustomImageUrl}
                    alt={value.bgCustomImageName || 'Custom Background'}
                    className="w-14 h-10 rounded-lg object-cover border border-white/15 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-white truncate">
                      {value.bgCustomImageName || 'Uploaded Background'}
                    </div>
                    <div className="text-[10px] text-emerald-300/90">
                      Placed behind person · Full quality preserved
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    data-testid="cutout-bg-replace-image"
                    onClick={() => bgImageInputRef.current?.click()}
                    className="py-1.5 px-2.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Replace Picture
                  </button>
                  <button
                    data-testid="cutout-bg-remove-image"
                    onClick={handleRemoveCustomBgImage}
                    className="py-1.5 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Background Image
                  </button>
                </div>

                {/* Fill Frame vs Fit to Screen */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    data-testid="cutout-bg-fill-btn"
                    onClick={() =>
                      patch({ bgFitMode: 'fill', bgScale: 1.0, bgOffsetX: 0, bgOffsetY: 0 }, true)
                    }
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                      (value.bgFitMode ?? 'fill') === 'fill'
                        ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                        : 'bg-black/30 hover:bg-white/10 border-white/10 text-zinc-300'
                    }`}
                  >
                    <Maximize2 className="w-3 h-3" />
                    Fill Video Frame
                  </button>
                  <button
                    data-testid="cutout-bg-fit-btn"
                    onClick={() =>
                      patch({ bgFitMode: 'fit', bgScale: 1.0, bgOffsetX: 0, bgOffsetY: 0 }, true)
                    }
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                      value.bgFitMode === 'fit'
                        ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                        : 'bg-black/30 hover:bg-white/10 border-white/10 text-zinc-300'
                    }`}
                  >
                    <Minimize2 className="w-3 h-3" />
                    Fit to Screen
                  </button>
                </div>

                {/* Background Zoom In/Out & Reposition */}
                <div className="p-2.5 rounded-xl bg-black/30 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-zinc-200 flex items-center gap-1">
                      <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                      Resize &amp; Reposition Background
                    </span>
                    <button
                      onClick={() =>
                        patch({ bgFitMode: 'fill', bgScale: 1.0, bgOffsetX: 0, bgOffsetY: 0 }, true)
                      }
                      className="text-[10px] text-cyan-300 hover:underline flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset BG
                    </button>
                  </div>

                  <label className="block space-y-1">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-zinc-300">Zoom In / Out</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            patch({ bgScale: Math.max(0.4, +(value.bgScale - 0.1).toFixed(2)) }, true)
                          }
                          title="Zoom Out Background"
                          className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 flex items-center justify-center"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono text-cyan-300 w-10 text-center">
                          {value.bgScale.toFixed(2)}x
                        </span>
                        <button
                          onClick={() =>
                            patch({ bgScale: Math.min(3.0, +(value.bgScale + 0.1).toFixed(2)) }, true)
                          }
                          title="Zoom In Background"
                          className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 flex items-center justify-center"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      data-testid="cutout-bg-zoom-slider"
                      type="range"
                      min={0.4}
                      max={3.0}
                      step={0.05}
                      value={value.bgScale}
                      onChange={(e) => patch({ bgScale: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-zinc-300">Move Left / Right</span>
                        <span className="font-mono text-cyan-300">{value.bgOffsetX ?? 0}%</span>
                      </div>
                      <input
                        data-testid="cutout-bg-x-slider"
                        type="range"
                        min={-100}
                        max={100}
                        value={value.bgOffsetX ?? 0}
                        onChange={(e) => patch({ bgOffsetX: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-zinc-300">Move Up / Down</span>
                        <span className="font-mono text-cyan-300">{value.bgOffsetY ?? 0}%</span>
                      </div>
                      <input
                        data-testid="cutout-bg-y-slider"
                        type="range"
                        min={-100}
                        max={100}
                        value={value.bgOffsetY ?? 0}
                        onChange={(e) => patch({ bgOffsetY: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                  </div>

                  {value.mode === 'auto' && (
                    <div className="text-[10px] text-zinc-400">
                      Tip: Drag directly on the video preview canvas to move your background picture.
                    </div>
                  )}
                </div>
              </>
            ) : (
              <button
                onClick={() => bgImageInputRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-300" />
                Choose JPG, PNG or WEBP from Computer
              </button>
            )}
          </div>
        )}

        {value.bgType === 'custom-video' && (
          <div className="space-y-2 pt-1">
            <input
              ref={bgVideoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                handleUploadBgVideo(f);
              }}
            />
            <button
              onClick={() => bgVideoInputRef.current?.click()}
              className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-zinc-100 font-semibold flex items-center justify-center gap-1.5"
            >
              <Film className="w-3.5 h-3.5 text-violet-400" />
              <Upload className="w-3 h-3" />
              {value.bgCustomVideoName ? `BG Video: ${value.bgCustomVideoName}` : 'Upload Background Video'}
            </button>
          </div>
        )}

        {value.bgType !== 'transparent' && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            {(value.bgType === 'blur' ||
              value.bgType === 'cinematic' ||
              value.bgType === 'custom-image' ||
              value.bgType === 'custom-video') && (
              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-300">
                  <span>BG Blur</span>
                  <span className="font-mono text-cyan-300">
                    {value.bgType === 'blur' ? value.bgBlurIntensity : value.bgCustomBlur ?? 0}px
                  </span>
                </div>
                <input
                  type="range"
                  min={value.bgType === 'blur' ? 4 : 0}
                  max={36}
                  value={value.bgType === 'blur' ? value.bgBlurIntensity : value.bgCustomBlur ?? 0}
                  onChange={(e) =>
                    value.bgType === 'blur'
                      ? patch({ bgBlurIntensity: Number(e.target.value) })
                      : patch({ bgCustomBlur: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </label>
            )}
            <label className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-300">
                <span>BG Brightness</span>
                <span className="font-mono text-cyan-300">{value.bgBrightness}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={160}
                value={value.bgBrightness}
                onChange={(e) => patch({ bgBrightness: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>
        )}
      </div>

      {/* SUBJECT TRANSFORM & EDGE REFINEMENT */}
      <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
            <Move className="w-3.5 h-3.5 text-violet-400" />
            Subject Position &amp; Scale
          </span>
          <button
            onClick={() =>
              patch(
                {
                  subjectScale: 1,
                  subjectX: 0,
                  subjectY: 0,
                  subjectDropShadow: 18,
                },
                true
              )
            }
            className="text-[11px] text-cyan-300 hover:underline flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-300">Zoom / Size</span>
              <span className="font-mono text-cyan-300">{value.subjectScale.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.4}
              step={0.05}
              value={value.subjectScale}
              onChange={(e) => patch({ subjectScale: parseFloat(e.target.value) })}
              className="w-full"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-300">Depth Shadow</span>
              <span className="font-mono text-cyan-300">{value.subjectDropShadow}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={value.subjectDropShadow}
              onChange={(e) => patch({ subjectDropShadow: Number(e.target.value) })}
              className="w-full"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-300">Move Left / Right</span>
              <span className="font-mono text-cyan-300">{value.subjectX}%</span>
            </div>
            <input
              type="range"
              min={-60}
              max={60}
              value={value.subjectX}
              onChange={(e) => patch({ subjectX: Number(e.target.value) })}
              className="w-full"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-300">Move Up / Down</span>
              <span className="font-mono text-cyan-300">{value.subjectY}%</span>
            </div>
            <input
              type="range"
              min={-60}
              max={60}
              value={value.subjectY}
              onChange={(e) => patch({ subjectY: Number(e.target.value) })}
              className="w-full"
            />
          </label>
        </div>
      </div>

      {/* EDGE & HAIR REFINEMENT */}
      <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-emerald-400" />
            Mask Edge &amp; Hair Refinement
          </span>
          <button
            onClick={() =>
              patch(
                {
                  edgeFeather: DEFAULT_AI_CUTOUT_CONFIG.edgeFeather,
                  edgeSmooth: DEFAULT_AI_CUTOUT_CONFIG.edgeSmooth,
                  edgeShift: DEFAULT_AI_CUTOUT_CONFIG.edgeShift,
                  hairDetailBoost: DEFAULT_AI_CUTOUT_CONFIG.hairDetailBoost,
                },
                true
              )
            }
            className="text-[11px] text-zinc-400 hover:text-white"
          >
            Reset
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-300">Edge Feather</span>
              <span className="font-mono text-cyan-300">{value.edgeFeather}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={value.edgeFeather}
              onChange={(e) => patch({ edgeFeather: Number(e.target.value) })}
              className="w-full"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-300">Edge Smooth</span>
              <span className="font-mono text-cyan-300">{value.edgeSmooth}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={value.edgeSmooth}
              onChange={(e) => patch({ edgeSmooth: Number(e.target.value) })}
              className="w-full"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-300">Expand / Shrink</span>
              <span className="font-mono text-cyan-300">{value.edgeShift > 0 ? `+${value.edgeShift}` : value.edgeShift}</span>
            </div>
            <input
              type="range"
              min={-15}
              max={15}
              value={value.edgeShift}
              onChange={(e) => patch({ edgeShift: Number(e.target.value) })}
              className="w-full"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-300">Hair Strand Boost</span>
              <span className="font-mono text-cyan-300">{value.hairDetailBoost}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={value.hairDetailBoost}
              onChange={(e) => patch({ hairDetailBoost: Number(e.target.value) })}
              className="w-full"
            />
          </label>
        </div>

        <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
          <span className="flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-cyan-400" /> Layers: Background → Subject
          </span>
        </div>
      </div>

      {/* Quick Export Action */}
      <button
        onClick={onOpenExport}
        disabled={!hasClip}
        className="w-full py-2.5 px-3 rounded-xl neon-gradient-btn disabled:opacity-40 text-white font-bold flex items-center justify-center gap-2 shadow-neon"
      >
        <Download className="w-4 h-4" />
        Export Cutout Video (MP4 / WebM)
      </button>
    </div>
  );
};

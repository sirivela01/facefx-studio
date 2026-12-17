import React from 'react';
import { Crosshair, Glasses, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_SPECTACLES_CONFIG,
  SpectaclesConfig,
} from '@/types/studio';
import {
  FRAME_COLOR_PRESETS,
  LENS_TINT_SPECS,
  SPECTACLES_CATALOG,
} from '@/spectacles/spectaclesCatalog';

interface SpectaclesStudioPanelProps {
  config: SpectaclesConfig;
  onChange: (next: SpectaclesConfig) => void;
  onAutoCalibrate?: () => void;
  onClose?: () => void;
}

export const SpectaclesStudioPanel: React.FC<SpectaclesStudioPanelProps> = ({
  config,
  onChange,
  onAutoCalibrate,
  onClose,
}) => {
  const selectStyle = (styleId: SpectaclesConfig['styleId']) => {
    const spec = SPECTACLES_CATALOG.find((s) => s.id === styleId);
    onChange({
      ...config,
      enabled: true,
      styleId,
      frameColor: spec?.defaultColor ?? config.frameColor,
      lensTint: spec?.defaultLensTint ?? config.lensTint,
    });
  };

  const resetPosition = () => {
    onChange({
      ...config,
      sizeScale: 1.0,
      widthScale: 1.0,
      heightScale: 1.0,
      thicknessScale: 1.0,
      offsetX: 0,
      offsetY: 0,
      bridgeOffsetY: 0,
      rotationOffsetDeg: 0,
      depthOffset: 0,
      calibrated: false,
    });
  };

  return (
    <div
      data-testid="spectacles-studio-panel"
      className="bg-surface-900/95 backdrop-blur-xl border border-white/10 rounded-2xl p-4 space-y-4 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
            <Glasses className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white">3D Virtual Spectacles</h3>
              <button
                type="button"
                data-testid="spectacles-toggle-btn"
                onClick={() => onChange({ ...config, enabled: !config.enabled })}
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border transition ${
                  config.enabled
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : 'bg-white/5 text-zinc-400 border-white/10'
                }`}
              >
                {config.enabled ? 'ON' : 'OFF'}
              </button>
            </div>
            <p className="text-[11px] text-zinc-400">
              3D nose-bridge &amp; temple-tracked glasses
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_SPECTACLES_CONFIG })}
            title="Reset All Spectacles"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Panel"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 13 Frame Styles Grid */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
          Frame Collection (13 Styles)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pr-1">
          {SPECTACLES_CATALOG.map((item) => {
            const active = config.enabled && config.styleId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`spectacles-style-${item.id}`}
                onClick={() => selectStyle(item.id)}
                className={`px-2.5 py-2 rounded-xl border text-left transition ${
                  active
                    ? 'bg-amber-500/20 border-amber-400/60 text-white'
                    : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold truncate">{item.name}</span>
                  <svg viewBox="0 0 48 18" className="w-8 h-3.5 shrink-0" aria-hidden="true">
                    {item.lensShape === 'round' ? (
                      <>
                        <circle cx="13" cy="9" r="6.5" fill="rgba(186,230,253,0.16)" stroke={item.defaultColor} strokeWidth="1.6" />
                        <circle cx="35" cy="9" r="6.5" fill="rgba(186,230,253,0.16)" stroke={item.defaultColor} strokeWidth="1.6" />
                        <path d="M19.5 8 Q24 5.5 28.5 8" fill="none" stroke={item.defaultColor} strokeWidth="1.4" />
                      </>
                    ) : item.lensShape === 'aviator' ? (
                      <>
                        <path d="M5 4 H20 L18.5 13 Q12 16.5 6.5 12 Z" fill="rgba(186,230,253,0.16)" stroke={item.defaultColor} strokeWidth="1.4" />
                        <path d="M28 4 H43 L41.5 12 Q36 16.5 29.5 13 Z" fill="rgba(186,230,253,0.16)" stroke={item.defaultColor} strokeWidth="1.4" />
                        <path d="M19 4 H29 M20 7.5 Q24 6 28 7.5" fill="none" stroke={item.defaultColor} strokeWidth="1.2" />
                      </>
                    ) : (
                      <>
                        <rect
                          x="5"
                          y="3.5"
                          width="15"
                          height="11"
                          rx={item.lensShape === 'square' ? '2.5' : '3.5'}
                          fill="rgba(186,230,253,0.16)"
                          stroke={item.defaultColor}
                          strokeWidth={item.materialKind === 'frameless' ? '0.7' : '1.7'}
                          strokeDasharray={item.materialKind === 'frameless' ? '2 1.5' : undefined}
                        />
                        <rect
                          x="28"
                          y="3.5"
                          width="15"
                          height="11"
                          rx={item.lensShape === 'square' ? '2.5' : '3.5'}
                          fill="rgba(186,230,253,0.16)"
                          stroke={item.defaultColor}
                          strokeWidth={item.materialKind === 'frameless' ? '0.7' : '1.7'}
                          strokeDasharray={item.materialKind === 'frameless' ? '2 1.5' : undefined}
                        />
                        <path d="M20 7.5 Q24 5.5 28 7.5" fill="none" stroke={item.defaultColor} strokeWidth="1.4" />
                      </>
                    )}
                  </svg>
                </div>
                <div className="text-[9px] text-zinc-400 mt-0.5">{item.category}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Frame Color */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-zinc-300 uppercase tracking-wider">Frame Colour</span>
          <span className="font-mono text-zinc-400">{config.frameColor}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {FRAME_COLOR_PRESETS.map((c) => (
            <button
              key={c.hex}
              type="button"
              title={c.label}
              onClick={() => onChange({ ...config, frameColor: c.hex })}
              className={`w-6 h-6 rounded-full border transition ${
                config.frameColor.toLowerCase() === c.hex.toLowerCase()
                  ? 'border-cyan-300 scale-110 ring-2 ring-cyan-400/40'
                  : 'border-white/25 hover:scale-105'
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
          <label
            title="Custom Frame Color"
            className="ml-auto flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] text-zinc-300 cursor-pointer"
          >
            <span>Custom</span>
            <input
              type="color"
              value={config.frameColor}
              onChange={(e) => onChange({ ...config, frameColor: e.target.value })}
              className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Lens Tint & Transparency */}
      <div className="space-y-2 pt-1 border-t border-white/10">
        <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
          Lens Tint &amp; Clarity
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {LENS_TINT_SPECS.map((t) => {
            const active = config.lensTint === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`lens-tint-${t.id}`}
                onClick={() => onChange({ ...config, lensTint: t.id })}
                className={`px-1.5 py-1.5 rounded-lg border text-[10px] font-medium text-center transition ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-400/55 text-cyan-200'
                    : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-zinc-300">Lens Transparency</span>
            <span className="font-mono text-cyan-300">{config.lensTransparency}%</span>
          </div>
          <input
            type="range"
            min={35}
            max={100}
            step={1}
            data-testid="lens-transparency-slider"
            value={config.lensTransparency}
            onChange={(e) =>
              onChange({ ...config, lensTransparency: Number(e.target.value) })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>
      </div>

      {/* Size & Position Adjustments */}
      <div className="space-y-2 pt-1 border-t border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
            Calibration &amp; Fine-Tuning
          </span>
          <div className="flex items-center gap-2">
            {onAutoCalibrate && (
              <button
                type="button"
                data-testid="spectacles-auto-calibrate-btn"
                onClick={onAutoCalibrate}
                className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 text-[10px] font-semibold flex items-center gap-1 transition"
              >
                <Sparkles className="w-3 h-3" />
                {config.calibrated ? 'Re-Calibrate' : 'Auto Calibrate'}
              </button>
            )}
            <button
              type="button"
              data-testid="spectacles-debug-btn"
              onClick={() => onChange({ ...config, debugOverlay: !config.debugOverlay })}
              className={`px-2 py-1 rounded-lg border text-[10px] font-semibold flex items-center gap-1 transition ${
                config.debugOverlay
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-white/5 border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              <Crosshair className="w-3 h-3" /> Debug
            </button>
            <button
              type="button"
              data-testid="spectacles-reset-calib-btn"
              onClick={resetPosition}
              className="text-[10px] text-cyan-300 hover:underline flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Reset Calibration
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[11px]">
          <label className="space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Frame Size</span>
              <span className="font-mono text-amber-300">{Math.round(config.sizeScale * 100)}%</span>
            </div>
            <input
              type="range"
              min={75}
              max={135}
              step={1}
              value={Math.round(config.sizeScale * 100)}
              onChange={(e) =>
                onChange({ ...config, sizeScale: Number(e.target.value) / 100 })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Frame Width</span>
              <span className="font-mono text-amber-300">{Math.round((config.widthScale ?? 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min={80}
              max={125}
              step={1}
              value={Math.round((config.widthScale ?? 1) * 100)}
              onChange={(e) =>
                onChange({ ...config, widthScale: Number(e.target.value) / 100 })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Frame Height</span>
              <span className="font-mono text-amber-300">{Math.round((config.heightScale ?? 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min={75}
              max={135}
              step={1}
              value={Math.round((config.heightScale ?? 1) * 100)}
              onChange={(e) =>
                onChange({ ...config, heightScale: Number(e.target.value) / 100 })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Bridge Position</span>
              <span className="font-mono text-zinc-400">{Math.round((config.bridgeOffsetY ?? 0) * 100)}</span>
            </div>
            <input
              type="range"
              min={-20}
              max={20}
              step={1}
              value={Math.round((config.bridgeOffsetY ?? 0) * 100)}
              onChange={(e) =>
                onChange({ ...config, bridgeOffsetY: Number(e.target.value) / 100 })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Rotation</span>
              <span className="font-mono text-zinc-400">{config.rotationOffsetDeg ?? 0}°</span>
            </div>
            <input
              type="range"
              min={-15}
              max={15}
              step={0.5}
              value={config.rotationOffsetDeg ?? 0}
              onChange={(e) =>
                onChange({ ...config, rotationOffsetDeg: Number(e.target.value) })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Frame Thickness</span>
              <span className="font-mono text-zinc-300">{Math.round((config.thicknessScale ?? 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min={60}
              max={180}
              step={1}
              value={Math.round((config.thicknessScale ?? 1) * 100)}
              onChange={(e) =>
                onChange({ ...config, thicknessScale: Number(e.target.value) / 100 })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Vertical</span>
              <span className="font-mono text-zinc-400">{Math.round(config.offsetY * 100)}</span>
            </div>
            <input
              type="range"
              min={-25}
              max={25}
              step={1}
              value={Math.round(config.offsetY * 100)}
              onChange={(e) =>
                onChange({ ...config, offsetY: Number(e.target.value) / 100 })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Horizontal</span>
              <span className="font-mono text-zinc-400">{Math.round(config.offsetX * 100)}</span>
            </div>
            <input
              type="range"
              min={-25}
              max={25}
              step={1}
              value={Math.round(config.offsetX * 100)}
              onChange={(e) =>
                onChange({ ...config, offsetX: Number(e.target.value) / 100 })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-zinc-300">
              <span>Nose Depth</span>
              <span className="font-mono text-zinc-400">{Math.round(config.depthOffset * 100)}</span>
            </div>
            <input
              type="range"
              min={-20}
              max={20}
              step={1}
              value={Math.round(config.depthOffset * 100)}
              onChange={(e) =>
                onChange({ ...config, depthOffset: Number(e.target.value) / 100 })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>
        </div>
      </div>
    </div>
  );
};

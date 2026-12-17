import React from 'react';
import { Crosshair, Eye, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_EYE_CONTACT_CONFIG,
  EyeContactConfig,
  EyeContactPreset,
} from '@/types/studio';
import {
  EYE_CONTACT_PRESET_STRENGTH,
  IRIS_STYLE_CATALOG,
} from '@/eye-contact/eyeContactEngine';

interface EyeContactPanelProps {
  config: EyeContactConfig;
  onChange: (next: EyeContactConfig) => void;
  onClose?: () => void;
}

const PRESET_ITEMS: Array<{ id: Exclude<EyeContactPreset, 'custom'>; label: string; desc: string }> = [
  { id: 'off', label: 'OFF', desc: 'Original gaze' },
  { id: 'low', label: 'LOW', desc: 'Subtle pull' },
  { id: 'medium', label: 'MEDIUM', desc: 'Balanced' },
  { id: 'high', label: 'HIGH', desc: 'Strong lock' },
];

export const EyeContactPanel: React.FC<EyeContactPanelProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const selectPreset = (preset: Exclude<EyeContactPreset, 'custom'>) => {
    const strength = EYE_CONTACT_PRESET_STRENGTH[preset];
    onChange({
      ...config,
      preset,
      enabled: preset !== 'off',
      strength,
    });
  };

  return (
    <div
      data-testid="eye-contact-panel"
      className="bg-surface-900/95 backdrop-blur-xl border border-white/10 rounded-2xl p-4 space-y-4 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
            <Eye className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white">AI Eye Contact</h3>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                  config.enabled
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'bg-white/5 text-zinc-400 border border-white/10'
                }`}
              >
                {config.enabled ? config.preset : 'OFF'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              Natural camera-lens gaze while reading scripts
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_EYE_CONTACT_CONFIG })}
            title="Reset Eye Contact"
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

      {/* Intensity Presets */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
          Gaze Correction Mode
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {PRESET_ITEMS.map((item) => {
            const active = config.preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`eye-contact-preset-${item.id}`}
                onClick={() => selectPreset(item.id)}
                className={`px-2 py-2 rounded-xl border text-center transition ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200 shadow-sm'
                    : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                }`}
              >
                <div className="text-xs font-bold">{item.label}</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">{item.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fine Strength Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-300 font-medium">Correction Strength</span>
          <span className="font-mono text-cyan-300 font-semibold">{config.strength}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          data-testid="eye-contact-strength-slider"
          value={config.strength}
          onChange={(e) => {
            const val = Number(e.target.value);
            onChange({
              ...config,
              strength: val,
              enabled: val > 0,
              preset:
                val === 0
                  ? 'off'
                  : val === EYE_CONTACT_PRESET_STRENGTH.low
                    ? 'low'
                    : val === EYE_CONTACT_PRESET_STRENGTH.medium
                      ? 'medium'
                      : val === EYE_CONTACT_PRESET_STRENGTH.high
                        ? 'high'
                        : 'custom',
            });
          }}
          className="w-full accent-cyan-400 cursor-pointer"
        />
      </div>

      {/* Natural Eye Behavior Toggles */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() =>
            onChange({ ...config, preserveBlinking: !config.preserveBlinking })
          }
          className={`px-2.5 py-2 rounded-xl border text-left text-xs transition ${
            config.preserveBlinking
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : 'bg-white/[0.03] border-white/10 text-zinc-400'
          }`}
        >
          <div className="font-semibold">Natural Blinking</div>
          <div className="text-[10px] opacity-80">
            {config.preserveBlinking ? 'Preserved' : 'Relaxed'}
          </div>
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({ ...config, naturalCatchlight: !config.naturalCatchlight })
          }
          className={`px-2.5 py-2 rounded-xl border text-left text-xs transition ${
            config.naturalCatchlight
              ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
              : 'bg-white/[0.03] border-white/10 text-zinc-400'
          }`}
        >
          <div className="font-semibold">Eye Catchlight</div>
          <div className="text-[10px] opacity-80">
            {config.naturalCatchlight ? 'Natural reflection' : 'Disabled'}
          </div>
        </button>
      </div>

      {/* Optional Iris Appearance Styles (9 Realistic Iris Options + Original) */}
      <div className="space-y-2 pt-1 border-t border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
            Optional Iris Style
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="iris-debug-btn"
              onClick={() =>
                onChange({ ...config, irisDebugOverlay: !config.irisDebugOverlay })
              }
              title="Toggle Iris Alignment Debug Overlay"
              className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold flex items-center gap-1 transition ${
                config.irisDebugOverlay
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              <Crosshair className="w-3 h-3" /> Debug
            </button>
            {config.irisStyle !== 'original' && (
              <button
                type="button"
                data-testid="iris-reset-original-btn"
                onClick={() =>
                  onChange({ ...config, irisStyle: 'original', irisSizeScale: 1.0 })
                }
                className="text-[10px] text-cyan-300 hover:underline"
              >
                Reset to Original
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {IRIS_STYLE_CATALOG.map((style) => {
            const selected = config.irisStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                data-testid={`iris-style-${style.id}`}
                onClick={() => onChange({ ...config, irisStyle: style.id })}
                title={style.label}
                className={`group flex flex-col items-center gap-1 p-1.5 rounded-xl border transition ${
                  selected
                    ? 'bg-cyan-500/20 border-cyan-400/60'
                    : 'bg-white/[0.02] border-white/10 hover:bg-white/[0.06]'
                }`}
              >
                {style.imageUrl ? (
                  <img
                    src={style.imageUrl}
                    alt={style.label}
                    className="w-7 h-7 rounded-full border border-white/25 object-cover shadow-inner"
                  />
                ) : (
                  <span
                    className="w-7 h-7 rounded-full border border-white/25 shadow-inner block"
                    style={{ background: style.swatchGradient }}
                  />
                )}
                <span className="text-[9px] text-zinc-300 truncate max-w-full leading-tight">
                  {style.label.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>

        {config.irisStyle !== 'original' && (
          <div className="space-y-2.5 pt-1">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-300">Iris Blend Intensity</span>
                <span className="font-mono text-cyan-300">{config.irisIntensity}%</span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                step={1}
                value={config.irisIntensity}
                onChange={(e) =>
                  onChange({ ...config, irisIntensity: Number(e.target.value) })
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-300">Iris Size Match</span>
                <span className="font-mono text-cyan-300">
                  {Math.round((config.irisSizeScale ?? 1.0) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={80}
                max={130}
                step={1}
                data-testid="iris-size-slider"
                value={Math.round((config.irisSizeScale ?? 1.0) * 100)}
                onChange={(e) =>
                  onChange({ ...config, irisSizeScale: Number(e.target.value) / 100 })
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import {
  CheckCircle2,
  Crosshair,
  Eye,
  EyeOff,
  RotateCcw,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  CharacterHeadCustomization,
  CharacterRenderQuality,
  DEFAULT_CHARACTER_CUSTOMIZATION,
} from '@/types/studio';
import { CHARACTER_CATALOG } from '@/characters/characterCatalog';

interface Props {
  activeCharacterId: string | null;
  onSelectCharacter: (id: string | null) => void;
  value: CharacterHeadCustomization;
  onChange: (next: CharacterHeadCustomization) => void;
  mouthState?: {
    isOpen: boolean;
    aperture: number;
    calibrated: boolean;
    calibrating: boolean;
    calibProgress: number;
    calibTotal: number;
  };
  onCalibrateNeutralMouth?: () => void;
  onResetCalibration?: () => void;
}

export const CharacterCustomizationPanel: React.FC<Props> = ({
  activeCharacterId,
  onSelectCharacter,
  value,
  onChange,
  mouthState,
  onCalibrateNeutralMouth,
  onResetCalibration,
}) => {
  const set = <K extends keyof CharacterHeadCustomization>(
    key: K,
    val: CharacterHeadCustomization[K]
  ) => {
    onChange({ ...value, [key]: val });
  };

  return (
    <div data-testid="character-customization-panel" className="glass-panel rounded-2xl p-4 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 font-semibold text-sm text-white">
          <Sliders className="w-4 h-4 text-violet-400" />
          <span>3D Head Transformation Studio</span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => set('mouthEnabled', !value.mouthEnabled)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
              value.mouthEnabled
                ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-200'
                : 'bg-white/5 border-white/10 text-zinc-400'
            }`}
          >
            {value.mouthEnabled ? 'Speech Sync: ON' : 'Speech Sync: OFF'}
          </button>
          <button
            onClick={() => set('visible', !value.visible)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 border transition ${
              value.visible
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-white/5 border-white/10 text-zinc-400'
            }`}
          >
            {value.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {value.visible ? 'Visible' : 'Hidden'}
          </button>
          <button
            data-testid="reset-character-pos-btn"
            onClick={() => onChange({ ...DEFAULT_CHARACTER_CUSTOMIZATION })}
            className="px-2.5 py-1 rounded-lg text-xs bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Character Quick Switch & Remove */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          data-testid="character-quick-select"
          value={activeCharacterId ?? ''}
          onChange={(e) => onSelectCharacter(e.target.value || null)}
          className="flex-1 min-w-[180px] bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-zinc-100 outline-none"
        >
          <option value="" className="bg-zinc-900">
            No 3D Character (Real Head)
          </option>
          {CHARACTER_CATALOG.map((c) => (
            <option key={c.id} value={c.id} className="bg-zinc-900">
              {c.name}
            </option>
          ))}
        </select>
        {activeCharacterId && (
          <button
            data-testid="remove-character-btn"
            onClick={() => onSelectCharacter(null)}
            className="px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 font-semibold flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove
          </button>
        )}
      </div>

      {/* Neutral Mouth Calibration */}
      {(onCalibrateNeutralMouth || mouthState) && (
        <div className="rounded-xl p-2.5 bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            {onCalibrateNeutralMouth && (
              <button
                onClick={onCalibrateNeutralMouth}
                className="px-2.5 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-100 font-semibold flex items-center gap-1.5"
              >
                <Crosshair className="w-3.5 h-3.5 text-violet-300" />
                {mouthState?.calibrating
                  ? `Calibrating (${mouthState.calibProgress}/${mouthState.calibTotal})...`
                  : 'Calibrate Neutral Mouth'}
              </button>
            )}
            {onResetCalibration && (
              <button
                onClick={onResetCalibration}
                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300"
              >
                Reset Calib
              </button>
            )}
          </div>
          {mouthState && (
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span
                className={`px-2 py-0.5 rounded-md font-semibold border ${
                  mouthState.isOpen
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                    : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                }`}
              >
                Mouth: {mouthState.isOpen ? 'OPEN' : 'CLOSED'}
              </span>
              {mouthState.calibrated && (
                <span className="text-emerald-300 flex items-center gap-0.5">
                  <CheckCircle2 className="w-3 h-3" /> Calibrated
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Transform, Neck & Lighting Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <div className="flex justify-between text-zinc-300">
            <span>Head Size</span>
            <span className="font-mono text-zinc-400">{Math.round(value.size * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.6}
            max={1.8}
            step={0.02}
            value={value.size}
            onChange={(e) => set('size', Number(e.target.value))}
            className="w-full accent-violet-500"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between text-zinc-300">
            <span>Neck Alignment</span>
            <span className="font-mono text-zinc-400">{value.neckAlignment.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={-0.35}
            max={0.35}
            step={0.01}
            value={value.neckAlignment}
            onChange={(e) => set('neckAlignment', Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between text-zinc-300">
            <span>Horizontal Position (X)</span>
            <span className="font-mono text-zinc-400">{value.offsetX.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={-0.5}
            max={0.5}
            step={0.01}
            value={value.offsetX}
            onChange={(e) => set('offsetX', Number(e.target.value))}
            className="w-full accent-violet-500"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between text-zinc-300">
            <span>Vertical Position (Y)</span>
            <span className="font-mono text-zinc-400">{value.offsetY.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={-0.5}
            max={0.5}
            step={0.01}
            value={value.offsetY}
            onChange={(e) => set('offsetY', Number(e.target.value))}
            className="w-full accent-violet-500"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between text-zinc-300">
            <span>Head Rotation (Yaw / Roll)</span>
            <span className="font-mono text-zinc-400">
              {value.rotationY}° / {value.rotationZ}°
            </span>
          </div>
          <input
            type="range"
            min={-45}
            max={45}
            step={1}
            value={value.rotationY}
            onChange={(e) => set('rotationY', Number(e.target.value))}
            className="w-full accent-cyan-500"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between text-zinc-300">
            <span>3D Lighting Intensity</span>
            <span className="font-mono text-zinc-400">{Math.round(value.lightingIntensity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.4}
            max={2.0}
            step={0.05}
            value={value.lightingIntensity}
            onChange={(e) => set('lightingIntensity', Number(e.target.value))}
            className="w-full accent-amber-500"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between text-zinc-300">
            <span>Expression &amp; Speech Gain</span>
            <span className="font-mono text-zinc-400">{Math.round(value.expressionIntensity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={2.0}
            step={0.05}
            value={value.expressionIntensity}
            onChange={(e) => set('expressionIntensity', Number(e.target.value))}
            className="w-full accent-cyan-500"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between text-zinc-300">
            <span>Rendering Quality</span>
            <span className="font-mono text-violet-300 uppercase">{value.renderQuality}</span>
          </div>
          <select
            value={value.renderQuality}
            onChange={(e) => set('renderQuality', e.target.value as CharacterRenderQuality)}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-zinc-200 outline-none"
          >
            <option value="standard" className="bg-zinc-900">Standard (Fast)</option>
            <option value="high" className="bg-zinc-900">High (Balanced)</option>
            <option value="ultra" className="bg-zinc-900">Ultra (1280px 3D)</option>
          </select>
        </label>
      </div>
    </div>
  );
};

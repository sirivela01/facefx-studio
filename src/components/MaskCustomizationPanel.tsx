import React from 'react';
import { CheckCircle2, Crosshair, Eye, EyeOff, RotateCcw, Sliders } from 'lucide-react';
import { DEFAULT_MASK_CUSTOMIZATION, MaskCustomization } from '@/types/studio';

interface Props {
  value: MaskCustomization;
  onChange: (next: MaskCustomization) => void;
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

const PRESET_COLORS = ['#ffffff', '#8b5cf6', '#3b82f6', '#22d3ee', '#f59e0b', '#ef4444', '#10b981', '#ec4899'];

export const MaskCustomizationPanel: React.FC<Props> = ({
  value,
  onChange,
  mouthState,
  onCalibrateNeutralMouth,
  onResetCalibration,
}) => {
  const set = <K extends keyof MaskCustomization>(key: K, val: MaskCustomization[K]) => {
    onChange({ ...value, [key]: val });
  };
  const mouthEnabled = value.mouthEnabled !== false;
  const fullHeadMode = value.fullHeadMode !== false;

  return (
    <div className="glass-panel rounded-2xl p-4 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 font-semibold text-sm text-white">
          <Sliders className="w-4 h-4 text-violet-400" />
          <span>Mask Customization Studio</span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            data-testid="full-head-toggle-panel"
            onClick={() => set('fullHeadMode', !fullHeadMode)}
            title="Toggle 360-degree Full-Head Character Helmet Mode"
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
              fullHeadMode
                ? 'bg-violet-500/20 border-violet-400/45 text-violet-100'
                : 'bg-white/5 border-white/10 text-zinc-400'
            }`}
          >
            {fullHeadMode ? 'Full-Head 360°: ON' : 'Full-Head 360°: OFF'}
          </button>
          <button
            onClick={() => set('mouthEnabled', !mouthEnabled)}
            title="Enable or Disable Mouth Animation"
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
              mouthEnabled
                ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-200'
                : 'bg-white/5 border-white/10 text-zinc-400'
            }`}
          >
            {mouthEnabled ? 'Mouth Anim: ON' : 'Mouth Anim: OFF'}
          </button>
          <button
            onClick={() => set('visible', !value.visible)}
            title="Toggle Mask Visibility"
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
            onClick={() => onChange({ ...DEFAULT_MASK_CUSTOMIZATION })}
            title="Reset Position & Settings"
            className="px-2.5 py-1 rounded-lg text-xs bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Neutral Mouth Calibration & Live Closed/Open Verification Bar */}
      {(onCalibrateNeutralMouth || mouthState) && (
        <div className="rounded-xl p-2.5 bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            {onCalibrateNeutralMouth && (
              <button
                onClick={onCalibrateNeutralMouth}
                className="px-2.5 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-100 font-semibold flex items-center gap-1.5 transition"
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
                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 font-medium transition"
              >
                Reset Calibration
              </button>
            )}
          </div>
          {mouthState && (
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span
                data-testid="mouth-tracking-status"
                className={`px-2 py-0.5 rounded-md font-semibold border ${
                  mouthState.isOpen
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                    : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                }`}
              >
                Mouth: {mouthState.isOpen ? 'OPEN' : 'CLOSED'}
              </span>
              <span className="text-zinc-400">Gap {mouthState.aperture.toFixed(3)}</span>
              {mouthState.calibrated && (
                <span className="text-emerald-300 flex items-center gap-0.5">
                  <CheckCircle2 className="w-3 h-3" /> Calibrated
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
        <SliderRow label="Mask Size" value={value.size} min={0.5} max={1.8} step={0.02} display={`${Math.round(value.size * 100)}%`} onChange={(v) => set('size', v)} />
        <SliderRow label="Rotation" value={value.rotation} min={-45} max={45} step={1} display={`${value.rotation}°`} onChange={(v) => set('rotation', v)} />
        <SliderRow label="Horizontal Pos" value={value.offsetX} min={-0.5} max={0.5} step={0.01} display={value.offsetX.toFixed(2)} onChange={(v) => set('offsetX', v)} />
        <SliderRow label="Vertical Pos" value={value.offsetY} min={-0.5} max={0.5} step={0.01} display={value.offsetY.toFixed(2)} onChange={(v) => set('offsetY', v)} />
        <SliderRow label="Depth (Z)" value={value.depthOffset ?? 0} min={-0.5} max={0.5} step={0.01} display={(value.depthOffset ?? 0).toFixed(2)} onChange={(v) => set('depthOffset', v)} />
        <SliderRow label="Eye Align (Y)" value={value.eyeAlignY ?? 0} min={-0.25} max={0.25} step={0.005} display={(value.eyeAlignY ?? 0).toFixed(3)} onChange={(v) => set('eyeAlignY', v)} />
        <SliderRow label="Opacity" value={value.opacity} min={0.1} max={1.0} step={0.02} display={`${Math.round(value.opacity * 100)}%`} onChange={(v) => set('opacity', v)} />
        <SliderRow label="Brightness" value={value.brightness} min={0.4} max={1.8} step={0.05} display={`${Math.round(value.brightness * 100)}%`} onChange={(v) => set('brightness', v)} />
        <SliderRow label="Eye Anim Intensity" value={value.eyeIntensity} min={0} max={2.0} step={0.05} display={`${Math.round(value.eyeIntensity * 100)}%`} onChange={(v) => set('eyeIntensity', v)} />
        <SliderRow label="Eye Glow" value={value.eyeGlow} min={0} max={2.0} step={0.05} display={`${Math.round(value.eyeGlow * 100)}%`} onChange={(v) => set('eyeGlow', v)} />
        <SliderRow label="Mouth Sensitivity" value={value.mouthIntensity} min={0} max={2.0} step={0.05} display={`${Math.round(value.mouthIntensity * 100)}%`} onChange={(v) => set('mouthIntensity', v)} />
        <SliderRow label="Mouth Open Threshold" value={value.mouthThreshold ?? 0.06} min={0.01} max={0.22} step={0.005} display={(value.mouthThreshold ?? 0.06).toFixed(3)} onChange={(v) => set('mouthThreshold', v)} />
        <SliderRow label="Lip Sensitivity" value={value.lipSensitivity ?? 1.0} min={0} max={2.0} step={0.05} display={`${Math.round((value.lipSensitivity ?? 1.0) * 100)}%`} onChange={(v) => set('lipSensitivity', v)} />
        <SliderRow label="Jaw Sensitivity" value={value.jawSensitivity ?? 1.0} min={0} max={2.0} step={0.05} display={`${Math.round((value.jawSensitivity ?? 1.0) * 100)}%`} onChange={(v) => set('jawSensitivity', v)} />

        {/* Color Tint */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-zinc-300">
            <span>Mask Color Tint</span>
            <span className="font-mono text-[11px] text-zinc-400">{value.tintColor}</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {PRESET_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => set('tintColor', c)}
                className={`w-5 h-5 rounded-full border transition ${
                  value.tintColor.toLowerCase() === c ? 'border-white scale-110' : 'border-white/20'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
            <input
              type="color"
              value={value.tintColor}
              onChange={(e) => set('tintColor', e.target.value)}
              className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step, display, onChange }) => (
  <label className="space-y-1 block">
    <div className="flex justify-between text-zinc-300">
      <span>{label}</span>
      <span className="font-mono text-violet-300">{display}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 rounded-lg bg-white/10 cursor-pointer"
    />
  </label>
);

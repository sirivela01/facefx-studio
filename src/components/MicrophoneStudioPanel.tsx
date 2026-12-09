import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Headphones,
  Lock,
  Mic,
  MicOff,
  Minus,
  Move,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sliders,
  Sparkles,
  Trash2,
  Unlock,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_MICROPHONE_CONFIG,
  MicrophoneConfig,
  MicrophoneFinishMode,
  MicrophoneJointStyle,
  SavedMicrophoneLayout,
} from '@/types/studio';
import {
  loadSavedMicrophoneLayouts,
  MICROPHONE_BODY_COLORS,
  MICROPHONE_CATALOG,
  MICROPHONE_GRILLE_COLORS,
  MICROPHONE_POSITION_PRESETS,
  MICROPHONE_RGB_MODES,
  saveMicrophoneLayouts,
} from '@/microphone/microphoneCatalog';
import { renderMicrophoneThumbnail } from '@/microphone/microphoneRenderer';

const MicThumbCanvas: React.FC<{
  styleId: MicrophoneConfig['styleId'];
  bodyColor: string;
  grilleColor: string;
  finishMode: MicrophoneFinishMode;
  rgbMode: MicrophoneConfig['rgbMode'];
}> = ({ styleId, bodyColor, grilleColor, finishMode, rgbMode }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    renderMicrophoneThumbnail(ref.current, styleId, bodyColor, grilleColor, finishMode, rgbMode, 1.8);
  }, [styleId, bodyColor, grilleColor, finishMode, rgbMode]);

  return <canvas ref={ref} width={140} height={110} className="w-full h-24 object-contain" />;
};

const ROD_JOINT_SWATCHES = [
  { label: 'Obsidian', color: '#272730' },
  { label: 'Silver', color: '#cbd5e1' },
  { label: 'Gold', color: '#eab308' },
  { label: 'Rose Gold', color: '#e5989b' },
  { label: 'Crimson', color: '#dc2626' },
  { label: 'Royal Blue', color: '#2563eb' },
];

interface Props {
  config: MicrophoneConfig;
  onChange: (next: MicrophoneConfig) => void;
  microphones: MediaDeviceInfo[];
  selectedMicId: string;
  onSelectMicDevice: (deviceId: string) => void;
  onRefreshDevices?: () => void;
  audioLevel: number;
  micTesting: boolean;
  onToggleMicTest: () => void;
  monitoring: boolean;
  onToggleMonitoring: () => void;
  compact?: boolean;
}

export const MicrophoneStudioPanel: React.FC<Props> = ({
  config,
  onChange,
  microphones,
  selectedMicId,
  onSelectMicDevice,
  onRefreshDevices,
  audioLevel,
  micTesting,
  onToggleMicTest,
  monitoring,
  onToggleMonitoring,
  compact = false,
}) => {
  const [activeTab, setActiveTab] = useState<'designs' | 'articulation' | 'colors' | 'rgb' | 'audio'>('designs');
  const [savedLayouts, setSavedLayouts] = useState<SavedMicrophoneLayout[]>(() =>
    loadSavedMicrophoneLayouts()
  );
  const [layoutName, setLayoutName] = useState('');

  const patch = (partial: Partial<MicrophoneConfig>) => {
    onChange({ ...config, ...partial });
  };

  const clampAngle = (deg: number) => {
    if (config.full360Angle) {
      let a = deg;
      while (a > 180) a -= 360;
      while (a < -180) a += 360;
      return Math.round(a);
    }
    return Math.max(-90, Math.min(90, Math.round(deg)));
  };

  const clampScale = (s: number) => Math.max(0.5, Math.min(3.0, Number(s.toFixed(2))));

  const handleSaveLayout = () => {
    const label = layoutName.trim() || `Layout ${savedLayouts.length + 1}`;
    const entry: SavedMicrophoneLayout = {
      id: `mic_layout_${Date.now()}`,
      name: label,
      createdAt: Date.now(),
      config: { ...config },
    };
    const next = [entry, ...savedLayouts].slice(0, 12);
    setSavedLayouts(next);
    saveMicrophoneLayouts(next);
    setLayoutName('');
  };

  const handleDeleteLayout = (id: string) => {
    const next = savedLayouts.filter((l) => l.id !== id);
    setSavedLayouts(next);
    saveMicrophoneLayouts(next);
  };

  const handleResetMicrophone = () => {
    patch({
      rotation: DEFAULT_MICROPHONE_CONFIG.rotation,
      scale: DEFAULT_MICROPHONE_CONFIG.scale,
      x: DEFAULT_MICROPHONE_CONFIG.x,
      y: DEFAULT_MICROPHONE_CONFIG.y,
      bodyColor: DEFAULT_MICROPHONE_CONFIG.bodyColor,
      grilleColor: DEFAULT_MICROPHONE_CONFIG.grilleColor,
      finishMode: DEFAULT_MICROPHONE_CONFIG.finishMode,
      positionPreset: 'podcast',
    });
  };

  const handleResetRod = () => {
    patch({
      rodAngle: config.side === 'right' ? 138 : DEFAULT_MICROPHONE_CONFIG.rodAngle,
      rodLength: DEFAULT_MICROPHONE_CONFIG.rodLength,
      rodThickness: DEFAULT_MICROPHONE_CONFIG.rodThickness,
      rodColor: DEFAULT_MICROPHONE_CONFIG.rodColor,
      rodOffsetX: 0,
      rodOffsetY: 0,
      jointColor: DEFAULT_MICROPHONE_CONFIG.jointColor,
      jointSize: DEFAULT_MICROPHONE_CONFIG.jointSize,
      jointStyle: DEFAULT_MICROPHONE_CONFIG.jointStyle,
    });
  };

  const vuPct = Math.round(Math.min(1, audioLevel) * 100);
  const minAngle = config.full360Angle ? -180 : -90;
  const maxAngle = config.full360Angle ? 180 : 90;

  return (
    <div className="glass-panel rounded-2xl p-4 space-y-4 border border-white/10 bg-[#10101a]/95">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600/35 to-cyan-500/25 border border-violet-400/35 flex items-center justify-center">
            <Mic className="w-4 h-4 text-cyan-300" />
          </div>
          <div>
            <h3 className="font-display font-bold text-sm text-white">
              Professional Microphone Studio
            </h3>
            <p className="text-[11px] text-zinc-400">
              Articulated hinge angle, 50%–300% resize, independent rod &amp; hardware Web Audio
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => patch({ enabled: !config.enabled })}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
              config.enabled
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-neon'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            {config.enabled ? 'On-Camera Mic: ON' : 'On-Camera Mic: OFF'}
          </button>

          <button
            onClick={() => patch({ locked: !config.locked })}
            title={config.locked ? 'Unlock microphone handles' : 'Lock microphone against accidental drags'}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
              config.locked
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            {config.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            {config.locked ? 'Locked' : 'Unlocked'}
          </button>

          <button
            onClick={() => patch({ audioMuted: !config.audioMuted })}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
              config.audioMuted
                ? 'bg-red-500/25 border-red-400/50 text-red-200'
                : 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200'
            }`}
          >
            {config.audioMuted ? <MicOff className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            {config.audioMuted ? 'Mic Muted' : 'Mic Live'}
          </button>

          <button
            onClick={() => onChange({ ...DEFAULT_MICROPHONE_CONFIG, enabled: config.enabled })}
            title="Reset All Microphone & Rod Settings"
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All
          </button>
        </div>
      </div>

      {/* Real-Time VU Meter Strip */}
      <div className="flex flex-wrap items-center gap-3 bg-[#090910] border border-white/10 rounded-xl px-3 py-2 text-xs">
        <span className="text-zinc-400 font-medium shrink-0 flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full ${
              config.audioMuted ? 'bg-red-500' : vuPct > 4 ? 'bg-emerald-400' : 'bg-zinc-500'
            }`}
          />
          Input Level
        </span>
        <div className="flex-1 min-w-[120px] h-2.5 rounded-full bg-zinc-900 overflow-hidden border border-white/5 flex items-center p-0.5">
          <div
            className="h-full rounded-full transition-all duration-75"
            style={{
              width: `${config.audioMuted ? 0 : vuPct}%`,
              background:
                vuPct > 82
                  ? 'linear-gradient(90deg,#22c55e,#eab308,#ef4444)'
                  : vuPct > 52
                    ? 'linear-gradient(90deg,#22c55e,#eab308)'
                    : '#22c55e',
            }}
          />
        </div>
        <span className="font-mono text-[11px] text-zinc-300 w-10 text-right">
          {config.audioMuted ? 'MUTE' : `${vuPct}%`}
        </span>
        <button
          onClick={onToggleMicTest}
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
            micTesting
              ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
              : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-200'
          }`}
        >
          {micTesting ? 'Stop Mic Test' : 'Test Mic'}
        </button>
      </div>

      {/* Studio Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['designs', 'Microphones (8)', Mic],
            ['articulation', 'Angle, Size, Joint & Rod', Move],
            ['colors', 'Colors & Grille', Palette],
            ['rgb', 'RGB Lighting', Sparkles],
            ['audio', 'Audio Input & DSP', Sliders],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border transition ${
              activeTab === id
                ? 'bg-gradient-to-r from-violet-600/30 to-cyan-500/20 border-cyan-400/50 text-white'
                : 'bg-white/5 border-white/10 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: 8 MICROPHONE DESIGNS */}
      {activeTab === 'designs' && (
        <div className={`grid grid-cols-2 sm:grid-cols-4 ${compact ? 'gap-2.5' : 'gap-3.5'}`}>
          {MICROPHONE_CATALOG.map((mic) => {
            const selected = config.styleId === mic.id;
            return (
              <button
                key={mic.id}
                onClick={() =>
                  patch({
                    enabled: true,
                    styleId: mic.id,
                    bodyColor: mic.defaultBodyColor,
                    grilleColor: mic.defaultGrilleColor,
                    finishMode: mic.defaultFinish,
                    scale: mic.recommendedScale,
                  })
                }
                className={`rounded-2xl p-2.5 text-left border transition flex flex-col justify-between ${
                  selected && config.enabled
                    ? 'border-cyan-400 bg-cyan-500/15 shadow-neon'
                    : selected
                      ? 'border-violet-400/60 bg-violet-500/10'
                      : 'border-white/10 bg-[#151522] hover:border-white/25'
                }`}
              >
                <div className="rounded-xl bg-[#090910] border border-white/5 mb-2 flex items-center justify-center relative overflow-hidden">
                  <MicThumbCanvas
                    styleId={mic.id}
                    bodyColor={selected ? config.bodyColor : mic.defaultBodyColor}
                    grilleColor={selected ? config.grilleColor : mic.defaultGrilleColor}
                    finishMode={selected ? config.finishMode : mic.defaultFinish}
                    rgbMode={selected ? config.rgbMode : 'rgb-cycle'}
                  />
                  {selected && config.enabled && (
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-cyan-500 text-[9px] font-bold text-black flex items-center gap-0.5">
                      <Check className="w-2.5 h-2.5" /> Active
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-xs font-semibold text-white leading-tight">{mic.name}</div>
                  <div className="text-[10px] text-zinc-400 mt-0.5 line-clamp-2">{mic.description}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 2: INDEPENDENT ANGLE, 50-300% SIZE, ROD & ARTICULATED JOINT */}
      {activeTab === 'articulation' && (
        <div className="space-y-4 text-xs">
          {/* Row 1: Microphone Body Controls & Independent Rod Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Microphone Controls */}
            <div className="bg-[#0b0b14] border border-cyan-500/25 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-cyan-200 flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5" />
                  Microphone Controls (Rod Stays Stationary)
                </span>
                <button
                  onClick={handleResetMicrophone}
                  className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Mic
                </button>
              </div>

              {/* Independent Mic Angle */}
              <div className="space-y-2 p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-zinc-200 font-medium">
                    Microphone Angle: <span className="font-mono text-cyan-300">{Math.round(config.rotation)}°</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex items-center gap-1 text-[10px] text-zinc-300 cursor-pointer mr-1">
                      <input
                        type="checkbox"
                        checked={Boolean(config.full360Angle)}
                        onChange={(e) => patch({ full360Angle: e.target.checked })}
                        className="accent-cyan-400"
                      />
                      360° Mode
                    </label>
                    <input
                      type="number"
                      aria-label="Microphone angle degrees"
                      min={minAngle}
                      max={maxAngle}
                      value={Math.round(config.rotation)}
                      onChange={(e) => {
                        const n = parseFloat(e.target.value);
                        if (!Number.isNaN(n)) patch({ enabled: true, rotation: clampAngle(n) });
                      }}
                      className="w-16 bg-zinc-900 border border-white/15 rounded-lg px-2 py-0.5 font-mono text-cyan-300 text-right outline-none"
                    />
                  </div>
                </div>

                <input
                  type="range"
                  aria-label="Microphone angle slider"
                  min={minAngle}
                  max={maxAngle}
                  step={1}
                  value={Math.max(minAngle, Math.min(maxAngle, Math.round(config.rotation)))}
                  onChange={(e) => patch({ enabled: true, rotation: clampAngle(parseFloat(e.target.value)) })}
                  className="w-full h-1.5 rounded-lg bg-white/10 cursor-pointer"
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => patch({ enabled: true, rotation: clampAngle(config.rotation - 5) })}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-100 flex items-center gap-1 font-medium"
                  >
                    <RotateCcw className="w-3 h-3" /> -5° CCW
                  </button>
                  <button
                    onClick={() => patch({ enabled: true, rotation: clampAngle(config.rotation + 5) })}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-100 flex items-center gap-1 font-medium"
                  >
                    <RotateCw className="w-3 h-3" /> +5° CW
                  </button>
                  <button
                    onClick={() => patch({ enabled: true, rotation: 0 })}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-semibold"
                  >
                    Reset Angle (0°)
                  </button>
                  {[-45, 30, 45, 90].map((ang) => (
                    <button
                      key={ang}
                      onClick={() => patch({ enabled: true, rotation: ang })}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-mono ${
                        Math.round(config.rotation) === ang
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-zinc-300'
                      }`}
                    >
                      {ang}°
                    </button>
                  ))}
                </div>
              </div>

              {/* Independent Mic Size (50% - 300%) */}
              <div className="space-y-2 p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-200 font-medium">
                    Microphone Size: <span className="font-mono text-cyan-300">{Math.round(config.scale * 100)}%</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => patch({ enabled: true, scale: clampScale(config.scale - 0.1) })}
                      aria-label="Decrease microphone size"
                      className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => patch({ enabled: true, scale: clampScale(config.scale + 0.1) })}
                      aria-label="Increase microphone size"
                      className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    {[1.0, 2.0, 3.0].map((sVal) => (
                      <button
                        key={sVal}
                        onClick={() => patch({ enabled: true, scale: sVal })}
                        className={`px-2 py-0.5 rounded-lg border text-[11px] font-mono ${
                          Math.abs(config.scale - sVal) < 0.04
                            ? 'border-cyan-400 bg-cyan-500/20 text-white'
                            : 'border-white/10 bg-white/5 text-zinc-300'
                        }`}
                      >
                        {Math.round(sVal * 100)}%
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Microphone size slider"
                  min={0.5}
                  max={3.0}
                  step={0.02}
                  value={config.scale}
                  onChange={(e) => patch({ enabled: true, scale: clampScale(parseFloat(e.target.value)) })}
                  className="w-full h-1.5 rounded-lg bg-white/10 cursor-pointer"
                />
              </div>

              {/* Joint / Microphone Stage Position */}
              <div className="grid grid-cols-2 gap-3">
                <SliderField
                  label="Pivot Horizontal (X)"
                  value={config.x}
                  min={0.08}
                  max={0.92}
                  step={0.01}
                  display={`${Math.round(config.x * 100)}%`}
                  onChange={(v) => patch({ enabled: true, positionPreset: 'custom', followFace: false, x: v })}
                />
                <SliderField
                  label="Pivot Vertical (Y)"
                  value={config.y}
                  min={0.14}
                  max={0.95}
                  step={0.01}
                  display={`${Math.round(config.y * 100)}%`}
                  onChange={(v) => patch({ enabled: true, positionPreset: 'custom', followFace: false, y: v })}
                />
              </div>
            </div>

            {/* Independent Rod Controls + Joint Controls */}
            <div className="space-y-4">
              <div className="bg-[#0b0b14] border border-amber-500/25 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-amber-200 flex items-center gap-1.5">
                    Rod Controls (Independent of Mic)
                  </span>
                  <button
                    onClick={handleResetRod}
                    className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset Rod
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <SliderField
                    label="Rod Angle"
                    value={config.rodAngle ?? -138}
                    min={-180}
                    max={180}
                    step={1}
                    display={`${Math.round(config.rodAngle ?? -138)}°`}
                    onChange={(v) => patch({ enabled: true, rodAngle: v })}
                  />
                  <SliderField
                    label="Rod Length"
                    value={config.rodLength ?? 1.0}
                    min={0.4}
                    max={2.2}
                    step={0.05}
                    display={`${Math.round((config.rodLength ?? 1.0) * 100)}%`}
                    onChange={(v) => patch({ enabled: true, rodLength: v })}
                  />
                  <SliderField
                    label="Rod Thickness"
                    value={config.rodThickness ?? 1.0}
                    min={0.5}
                    max={2.2}
                    step={0.05}
                    display={`${Math.round((config.rodThickness ?? 1.0) * 100)}%`}
                    onChange={(v) => patch({ enabled: true, rodThickness: v })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <SliderField
                    label="Rod Offset X"
                    value={config.rodOffsetX ?? 0}
                    min={-0.15}
                    max={0.15}
                    step={0.005}
                    display={(config.rodOffsetX ?? 0).toFixed(3)}
                    onChange={(v) => patch({ enabled: true, rodOffsetX: v })}
                  />
                  <SliderField
                    label="Rod Offset Y"
                    value={config.rodOffsetY ?? 0}
                    min={-0.15}
                    max={0.15}
                    step={0.005}
                    display={(config.rodOffsetY ?? 0).toFixed(3)}
                    onChange={(v) => patch({ enabled: true, rodOffsetY: v })}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-zinc-400">Rod Color</span>
                  <div className="flex items-center gap-1.5">
                    {ROD_JOINT_SWATCHES.map((s) => (
                      <button
                        key={s.label}
                        onClick={() => patch({ enabled: true, rodColor: s.color })}
                        title={s.label}
                        className={`w-5 h-5 rounded-full border ${
                          (config.rodColor ?? '#272730').toLowerCase() === s.color
                            ? 'border-amber-300 scale-110'
                            : 'border-white/25'
                        }`}
                        style={{ backgroundColor: s.color }}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom rod color"
                      value={config.rodColor ?? '#272730'}
                      onChange={(e) => patch({ enabled: true, rodColor: e.target.value })}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Joint Controls */}
              <div className="bg-[#0b0b14] border border-violet-500/25 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-violet-200">Joint / Hinge Controls</span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.allowJointReposition !== false}
                      onChange={(e) => patch({ allowJointReposition: e.target.checked })}
                      className="accent-violet-400"
                    />
                    Allow Joint Dragging
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SliderField
                    label="Joint Size"
                    value={config.jointSize ?? 1.0}
                    min={0.6}
                    max={1.8}
                    step={0.05}
                    display={`${Math.round((config.jointSize ?? 1.0) * 100)}%`}
                    onChange={(v) => patch({ enabled: true, jointSize: v })}
                  />
                  <div className="space-y-1">
                    <div className="text-zinc-300">Joint Appearance</div>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          ['knurled-clamp', 'Clamp'],
                          ['studio-yoke', 'Yoke'],
                          ['ball-swivel', 'Swivel'],
                        ] as [MicrophoneJointStyle, string][]
                      ).map(([js, label]) => (
                        <button
                          key={js}
                          onClick={() => patch({ enabled: true, jointStyle: js })}
                          className={`flex-1 py-1 rounded-lg border text-[11px] font-medium ${
                            (config.jointStyle ?? 'knurled-clamp') === js
                              ? 'border-violet-400 bg-violet-500/25 text-white'
                              : 'border-white/10 bg-white/5 text-zinc-400'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-zinc-400">Joint Color</span>
                  <div className="flex items-center gap-1.5">
                    {ROD_JOINT_SWATCHES.map((s) => (
                      <button
                        key={s.label}
                        onClick={() => patch({ enabled: true, jointColor: s.color })}
                        title={s.label}
                        className={`w-5 h-5 rounded-full border ${
                          (config.jointColor ?? '#52525b').toLowerCase() === s.color
                            ? 'border-violet-300 scale-110'
                            : 'border-white/25'
                        }`}
                        style={{ backgroundColor: s.color }}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom joint color"
                      value={config.jointColor ?? '#52525b'}
                      onChange={(e) => patch({ enabled: true, jointColor: e.target.value })}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Position Presets & Saved Layouts */}
          <div className="bg-[#0b0b14] border border-white/10 rounded-2xl p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {MICROPHONE_POSITION_PRESETS.map((pos) => (
                <button
                  key={pos.id}
                  onClick={() =>
                    patch({
                      enabled: true,
                      positionPreset: pos.id,
                      followFace: false,
                      ...(pos.id !== 'custom'
                        ? {
                            x: pos.x,
                            y: pos.y,
                            rotation: pos.rotation,
                            rodAngle: pos.rodAngle,
                            scale: pos.scale,
                            side: pos.side,
                          }
                        : {}),
                    })
                  }
                  className={`px-3 py-1.5 rounded-xl border font-medium transition ${
                    config.positionPreset === pos.id
                      ? 'border-cyan-400 bg-cyan-500/15 text-white'
                      : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                onClick={() => patch({ enabled: true, followFace: !config.followFace })}
                className={`px-2.5 py-1 rounded-lg border transition ${
                  config.followFace
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-white/5 text-zinc-300'
                }`}
              >
                {config.followFace ? 'Follow Face: ON' : 'Follow Face: OFF'}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={layoutName}
                  onChange={(e) => setLayoutName(e.target.value)}
                  placeholder="Layout name..."
                  className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-xs text-white outline-none w-32"
                />
                <button
                  onClick={handleSaveLayout}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-semibold flex items-center gap-1"
                >
                  <Bookmark className="w-3 h-3" /> Save Layout
                </button>
              </div>
            </div>

            {savedLayouts.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-zinc-400">Saved Layouts:</span>
                {savedLayouts.map((layout) => (
                  <div
                    key={layout.id}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/5 border border-white/10 px-2 py-1 text-[11px]"
                  >
                    <button
                      onClick={() => onChange({ ...layout.config, enabled: true })}
                      className="text-cyan-300 hover:text-white font-medium"
                    >
                      {layout.name}
                    </button>
                    <button
                      onClick={() => handleDeleteLayout(layout.id)}
                      title="Delete saved layout"
                      className="text-zinc-500 hover:text-red-400 ml-1"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COLORS & FINISH */}
      {activeTab === 'colors' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-[#0b0b14] border border-white/10 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-200">Microphone Body Color</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-400">{config.bodyColor}</span>
                <input
                  type="color"
                  aria-label="Custom microphone body color"
                  value={config.bodyColor}
                  onChange={(e) => patch({ enabled: true, bodyColor: e.target.value })}
                  className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {MICROPHONE_BODY_COLORS.map((c) => {
                const active = config.bodyColor.toLowerCase() === c.color.toLowerCase();
                return (
                  <button
                    key={c.id}
                    onClick={() => patch({ enabled: true, bodyColor: c.color, finishMode: c.finish })}
                    className={`px-2 py-1.5 rounded-xl border text-[11px] font-medium flex items-center gap-1.5 transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 text-white'
                        : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25"
                      style={{ backgroundColor: c.color }}
                    />
                    <span className="truncate">{c.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-zinc-400">Body Finish</span>
              <div className="flex items-center gap-1.5">
                {(['matte', 'glossy', 'metallic'] as MicrophoneFinishMode[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => patch({ enabled: true, finishMode: f })}
                    className={`px-2.5 py-1 rounded-lg capitalize border transition ${
                      config.finishMode === f
                        ? 'border-violet-400 bg-violet-500/20 text-white'
                        : 'border-white/10 bg-white/5 text-zinc-400'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-[#0b0b14] border border-white/10 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-200">Microphone Grille / Windscreen Color</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-400">{config.grilleColor}</span>
                <input
                  type="color"
                  aria-label="Custom microphone grille color"
                  value={config.grilleColor}
                  onChange={(e) => patch({ enabled: true, grilleColor: e.target.value })}
                  className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MICROPHONE_GRILLE_COLORS.map((g) => {
                const active = config.grilleColor.toLowerCase() === g.color.toLowerCase();
                return (
                  <button
                    key={g.id}
                    onClick={() => patch({ enabled: true, grilleColor: g.color })}
                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-medium flex items-center gap-2 transition ${
                      active
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0 border border-white/25"
                      style={{ backgroundColor: g.color }}
                    />
                    <span>{g.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: RGB LIGHTING EFFECTS */}
      {activeTab === 'rgb' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {MICROPHONE_RGB_MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => patch({ enabled: true, rgbMode: m.id })}
                className={`px-3 py-2 rounded-xl border font-medium flex items-center gap-2 transition ${
                  config.rgbMode === m.id
                    ? 'border-cyan-400 bg-cyan-500/15 text-white shadow-neon'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25'
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white/30"
                  style={{ background: m.swatch }}
                />
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#0b0b14] border border-white/10 rounded-2xl p-3.5">
            <SliderField
              label="Light Intensity"
              value={config.rgbIntensity}
              min={0}
              max={100}
              step={1}
              display={`${config.rgbIntensity}%`}
              onChange={(v) => patch({ rgbIntensity: v })}
            />
            <SliderField
              label="Glow Strength"
              value={config.glowStrength}
              min={0}
              max={100}
              step={1}
              display={`${config.glowStrength}%`}
              onChange={(v) => patch({ glowStrength: v })}
            />
            <SliderField
              label="RGB Speed"
              value={config.rgbSpeed}
              min={0.2}
              max={3.0}
              step={0.1}
              display={`${config.rgbSpeed.toFixed(1)}x`}
              onChange={(v) => patch({ rgbSpeed: v })}
            />
            <SliderField
              label="Lighting Brightness"
              value={config.lightBrightness}
              min={20}
              max={180}
              step={5}
              display={`${config.lightBrightness}%`}
              onChange={(v) => patch({ lightBrightness: v })}
            />
          </div>
        </div>
      )}

      {/* TAB 5: MICROPHONE AUDIO SETTINGS & DSP */}
      {activeTab === 'audio' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-[#0b0b14] border border-white/10 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-200">Hardware Audio Input Device</span>
              {onRefreshDevices && (
                <button
                  onClick={onRefreshDevices}
                  className="text-cyan-300 hover:text-white flex items-center gap-1 text-[11px]"
                >
                  <RefreshCw className="w-3 h-3" /> Refresh
                </button>
              )}
            </div>

            <select
              value={selectedMicId}
              onChange={(e) => onSelectMicDevice(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-zinc-200 outline-none"
            >
              <option value="" className="bg-zinc-900">
                System Default Microphone
              </option>
              {microphones.map((m, idx) => (
                <option key={m.deviceId} value={m.deviceId} className="bg-zinc-900">
                  {m.label || `Microphone ${idx + 1}`}
                </option>
              ))}
            </select>

            <SliderField
              label="Microphone Recording Volume"
              value={config.volume}
              min={0}
              max={200}
              step={5}
              display={`${config.volume}%`}
              onChange={(v) => patch({ volume: v })}
            />

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                onClick={onToggleMicTest}
                className={`px-3 py-1.5 rounded-xl border font-semibold ${
                  micTesting
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200'
                }`}
              >
                {micTesting ? 'Stop Mic Test' : 'Test Microphone'}
              </button>

              <button
                onClick={onToggleMonitoring}
                className={`px-3 py-1.5 rounded-xl border font-semibold flex items-center gap-1.5 ${
                  monitoring
                    ? 'bg-violet-500/25 border-violet-400/50 text-violet-200'
                    : 'bg-white/5 border-white/10 text-zinc-300'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                {monitoring ? 'Monitor: ON' : 'Headphone Monitor'}
              </button>
            </div>
          </div>

          <div className="bg-[#0b0b14] border border-white/10 rounded-2xl p-3.5 space-y-2.5">
            <div className="font-semibold text-zinc-200 mb-1">WebRTC Audio Processing</div>
            {(
              [
                ['noiseSuppression', 'AI / Browser Noise Suppression', 'Filters fan hum & room noise'],
                ['echoCancellation', 'Acoustic Echo Cancellation', 'Prevents speaker echo loops'],
                ['autoGainControl', 'Automatic Gain Control (AGC)', 'Levels quiet & loud speech automatically'],
              ] as const
            ).map(([key, title, sub]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-3 p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer"
              >
                <div>
                  <div className="text-zinc-100 font-medium">{title}</div>
                  <div className="text-[10px] text-zinc-400">{sub}</div>
                </div>
                <input
                  type="checkbox"
                  checked={config[key]}
                  onChange={(e) => patch({ [key]: e.target.checked })}
                  className="w-4 h-4 accent-cyan-400 cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const SliderField: React.FC<{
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
      <span className="font-mono text-cyan-300">{display}</span>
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

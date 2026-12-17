import React from 'react';
import { Camera, Check, Eye, Glasses, Sparkles } from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import { DEFAULT_EYE_CONTACT_CONFIG, DEFAULT_SPECTACLES_CONFIG } from '@/types/studio';
import { EyeContactPanel } from '@/components/EyeContactPanel';
import { SpectaclesStudioPanel } from '@/components/SpectaclesStudioPanel';
import { IRIS_STYLE_CATALOG } from '@/eye-contact/eyeContactEngine';
import { getSpectaclesById } from '@/spectacles/spectaclesCatalog';

export const IrisStudioPage: React.FC = () => {
  const { project, updateProject, setNav, showToast } = useStudio();
  const eyeConfig = project.eyeContactConfig ?? DEFAULT_EYE_CONTACT_CONFIG;
  const spectaclesConfig = project.spectaclesConfig ?? DEFAULT_SPECTACLES_CONFIG;
  const activeIris =
    IRIS_STYLE_CATALOG.find((s) => s.id === eyeConfig.irisStyle) ?? IRIS_STYLE_CATALOG[0];
  const activeSpectacles = getSpectaclesById(spectaclesConfig.styleId);

  const handleOpenCamera = () => {
    setNav('camera');
    showToast(
      eyeConfig.enabled
        ? `AI Eye Contact active (${eyeConfig.strength}%)`
        : `Iris Studio: ${activeIris.label}`
    );
  };

  return (
    <div
      data-testid="iris-studio-page"
      className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <Eye className="w-6 h-6 text-cyan-400" />
            IRIS STUDIO – AI EYE CONTACT
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Look directly into the camera while reading scripts, and optionally customize your iris appearance using 9 photorealistic eye styles.
          </p>
        </div>

        <button
          onClick={handleOpenCamera}
          className="px-4 py-2.5 rounded-xl neon-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shrink-0 shadow-neon self-start md:self-auto"
        >
          <Camera className="w-4 h-4" />
          Apply &amp; Open Live Camera
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Iris & Gaze Showcase */}
        <div className="lg:col-span-7 space-y-5">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-300" />
                <span className="text-sm font-bold text-white">
                  Selected Eye Appearance: {activeIris.label}
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  eyeConfig.enabled
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-zinc-400'
                }`}
              >
                {eyeConfig.enabled
                  ? `Gaze Lock ${eyeConfig.strength}% (${eyeConfig.preset.toUpperCase()})`
                  : 'Gaze Correction OFF'}
              </span>
            </div>

            {/* Dual-Eye Live Preview Card */}
            <div className="relative rounded-2xl bg-gradient-to-b from-[#0b1020] to-[#060912] border border-white/10 p-6 flex flex-col items-center justify-center gap-4">
              <div className="flex items-center justify-center gap-10 sm:gap-14">
                {[0, 1].map((eyeIdx) => (
                  <div
                    key={eyeIdx}
                    className="relative w-24 h-16 sm:w-28 sm:h-20 rounded-[50%] bg-gradient-to-b from-[#dcd7d4] to-[#c4bebb] border-2 border-white/20 shadow-[inset_0_6px_12px_rgba(0,0,0,0.45)] flex items-center justify-center overflow-hidden"
                  >
                    {activeIris.imageUrl ? (
                      <img
                        src={activeIris.imageUrl}
                        alt={activeIris.label}
                        className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover shadow-md"
                        style={{
                          opacity:
                            eyeConfig.irisStyle === 'original'
                              ? 0.85
                              : Math.max(0.35, eyeConfig.irisIntensity / 100),
                        }}
                      />
                    ) : (
                      <div
                        className="w-14 h-14 sm:w-16 sm:h-16 rounded-full shadow-md"
                        style={{ background: activeIris.swatchGradient }}
                      />
                    )}
                    {eyeConfig.naturalCatchlight && (
                      <span className="absolute top-3 left-8 w-2.5 h-2.5 rounded-full bg-white/80 blur-[0.5px]" />
                    )}
                  </div>
                ))}
              </div>
              <div className="text-center text-xs text-zinc-400 max-w-md">
                {eyeConfig.enabled
                  ? 'MediaPipe 478-landmark iris tracking redirects off-camera reading gaze smoothly toward the camera lens while preserving natural blinks and eyelid shadows.'
                  : 'Select LOW, MEDIUM, or HIGH on the right to enable AI Eye Contact Correction during live camera recording and video export.'}
              </div>
            </div>

            {/* All 9 Iris Styles Quick Grid */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                9 Realistic Iris &amp; Pupil Styles
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {IRIS_STYLE_CATALOG.map((style) => {
                  const selected = eyeConfig.irisStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() =>
                        updateProject((p) => ({
                          ...p,
                          eyeContactConfig: {
                            ...(p.eyeContactConfig ?? DEFAULT_EYE_CONTACT_CONFIG),
                            irisStyle: style.id,
                          },
                        }))
                      }
                      className={`relative flex flex-col items-center gap-1.5 p-2.5 rounded-xl border text-center transition ${
                        selected
                          ? 'bg-cyan-500/20 border-cyan-400/60 text-white shadow-neon'
                          : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                      }`}
                    >
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-cyan-400 text-black flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                      {style.imageUrl ? (
                        <img
                          src={style.imageUrl}
                          alt={style.label}
                          className="w-11 h-11 rounded-full border border-white/25 object-cover"
                        />
                      ) : (
                        <span
                          className="w-11 h-11 rounded-full border border-white/25 block"
                          style={{ background: style.swatchGradient }}
                        />
                      )}
                      <span className="text-[11px] font-medium leading-tight">
                        {style.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right: AI Eye Contact & Virtual Spectacles Controls */}
        <div className="lg:col-span-5 space-y-5">
          <EyeContactPanel
            config={eyeConfig}
            onChange={(next) => updateProject((p) => ({ ...p, eyeContactConfig: next }))}
          />
          <SpectaclesStudioPanel
            config={spectaclesConfig}
            onChange={(next) => updateProject((p) => ({ ...p, spectaclesConfig: next }))}
          />
          {spectaclesConfig.enabled && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200 flex items-center gap-2">
              <Glasses className="w-4 h-4 shrink-0" />
              <span>
                Active 3D Spectacles: <strong>{activeSpectacles.name}</strong> ({spectaclesConfig.lensTint})
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

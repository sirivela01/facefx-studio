import React, { useState } from 'react';
import { Camera, Check, Maximize2, Shield, Sparkles, X } from 'lucide-react';
import { GOLDEN_WARRIOR_MASK } from '@/masks/maskCatalog';
import { MaskDefinition } from '@/types/studio';
import { useStudio } from '@/hooks/useStudioState';
import { MaskCustomizationPanel } from '@/components/MaskCustomizationPanel';
import { MaskThumbnailImage } from '@/components/MaskThumbnailImage';
import { MaskPreviewModal } from '@/components/MaskPreviewModal';

export const MaskGalleryPage: React.FC = () => {
  const { project, updateProject, setNav, showToast } = useStudio();
  const [previewMask, setPreviewMask] = useState<MaskDefinition | null>(null);

  const mask = GOLDEN_WARRIOR_MASK;
  const isApplied = project.activeMaskId === mask.id;

  const handleApplyAndLaunchCamera = (target: MaskDefinition) => {
    updateProject((p) => ({ ...p, activeMaskId: target.id }));
    setPreviewMask(null);
    setNav('camera');
    showToast(`Applied ${target.name} — click Start Camera to try it live!`);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-amber-400" />
            Golden Warrior 3D AR Mask
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Original antique gold &amp; bronze engraved warrior armor mask with real-time 3D face alignment and head-pose tracking.
          </p>
        </div>

        <button
          onClick={() => setNav('camera')}
          className="px-4 py-2.5 rounded-xl neon-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shrink-0 shadow-neon self-start md:self-auto"
        >
          <Camera className="w-4 h-4" />
          Open Live Camera
        </button>
      </div>

      {/* Single Golden Warrior Mask Showcase + Customization Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`lg:col-span-5 glass-card rounded-3xl p-5 flex flex-col justify-between transition-all border group ${
            isApplied
              ? 'border-amber-400/70 shadow-neon bg-gradient-to-b from-amber-950/30 to-[#12121d]'
              : 'border-white/10 hover:border-amber-400/50'
          }`}
        >
          <div>
            <div
              onClick={() => setPreviewMask(mask)}
              className="aspect-square rounded-2xl overflow-hidden bg-[radial-gradient(circle_at_50%_40%,rgba(245,158,11,0.16),rgba(9,9,15,0.92))] border border-white/10 relative mb-4 cursor-pointer"
            >
              <MaskThumbnailImage
                mask={mask}
                className="w-full h-full object-contain p-4 group-hover:scale-105 transition-transform duration-300"
              />

              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                <span className="text-[11px] px-2.5 py-1 rounded-full bg-amber-500/20 backdrop-blur-md text-amber-200 border border-amber-400/35 flex items-center gap-1.5 font-medium">
                  <Shield className="w-3.5 h-3.5" /> 3D Eye &amp; Nose Aligned
                </span>
              </div>
            </div>

            <h3 className="font-display font-bold text-lg text-white">{mask.name}</h3>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{mask.tagline}</p>
          </div>

          <div className="flex items-center gap-2.5 mt-5">
            <button
              onClick={() => setPreviewMask(mask)}
              className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
              Preview 3D
            </button>

            <button
              onClick={() => handleApplyAndLaunchCamera(mask)}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                isApplied
                  ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                  : 'neon-gradient-btn text-white shadow-neon'
              }`}
            >
              {isApplied ? <Check className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
              {isApplied ? 'Applied to Camera' : 'Apply Mask'}
            </button>

            {isApplied && (
              <button
                onClick={() => {
                  updateProject((p) => ({ ...p, activeMaskId: null }));
                  showToast('Mask temporarily hidden');
                }}
                title="Hide Mask"
                className="p-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 transition"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <MaskCustomizationPanel
            value={project.maskCustomization}
            onChange={(next) => updateProject((p) => ({ ...p, maskCustomization: next }))}
          />
        </div>
      </div>

      {/* Interactive 360° 3D Preview Modal */}
      <MaskPreviewModal
        mask={previewMask}
        onClose={() => setPreviewMask(null)}
        onApply={handleApplyAndLaunchCamera}
      />
    </div>
  );
};

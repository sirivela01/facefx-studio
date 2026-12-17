import React, { useState } from 'react';
import { Camera, Check, Eye, Maximize2, Shield, Smile, Sparkles, X } from 'lucide-react';
import { MASK_CATALOG, MASK_CATEGORIES } from '@/masks/maskCatalog';
import { MaskCategory, MaskDefinition } from '@/types/studio';
import { useStudio } from '@/hooks/useStudioState';
import { MaskCustomizationPanel } from '@/components/MaskCustomizationPanel';
import { MaskThumbnailImage } from '@/components/MaskThumbnailImage';
import { MaskPreviewModal } from '@/components/MaskPreviewModal';

export const MaskGalleryPage: React.FC = () => {
  const { project, updateProject, setNav, showToast } = useStudio();
  const [category, setCategory] = useState<MaskCategory | 'all'>('all');
  const [previewMask, setPreviewMask] = useState<MaskDefinition | null>(null);

  const filtered = MASK_CATALOG.filter((m) => category === 'all' || m.category === category);

  const handleApplyMask = (target: MaskDefinition) => {
    updateProject((p) => ({ ...p, activeMaskId: target.id }));
    setPreviewMask(null);
    showToast(`Applied ${target.name} to Live Camera`);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-cyan-400" />
            3D AR Face Mask Gallery
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Custom high-detail Golden Warrior, Cyber AI, Golden Cyber AI, Red Demon Cyber AI &amp; Farmer Guardian Cyber AI masks with real-time 3D face tracking, eye blink, brow &amp; mouth synchronization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start md:self-auto">
          <button
            data-testid="masks-open-iris-studio-btn"
            onClick={() => setNav('iris')}
            className="px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-sm font-semibold flex items-center gap-2 transition"
          >
            <Eye className="w-4 h-4 text-cyan-300" />
            Iris Studio – AI Eye Contact
          </button>
          <button
            onClick={() => setNav('camera')}
            className="px-4 py-2.5 rounded-xl neon-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shadow-neon"
          >
            <Camera className="w-4 h-4" />
            Open Live Camera
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {MASK_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setCategory(cat.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition border ${
              category === cat.id
                ? 'bg-cyan-600/25 border-cyan-400/50 text-white shadow-neon'
                : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Active Mask Customization Studio */}
      <MaskCustomizationPanel
        value={project.maskCustomization}
        onChange={(next) => updateProject((p) => ({ ...p, maskCustomization: next }))}
      />

      {/* Custom AR Masks Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((mask) => {
          const isApplied = project.activeMaskId === mask.id;
          const isFarmer = mask.id === 'farmer-guardian-cyber-ai';
          const isRedDemon = mask.id === 'red-demon-cyber-ai-mask';
          const isCyber =
            mask.id === 'cyber-ai-mask' || mask.id === 'golden-cyber-ai-mask';

          return (
            <div
              key={mask.id}
              className={`glass-card rounded-3xl p-5 flex flex-col justify-between transition-all border group ${
                isApplied
                  ? isFarmer
                    ? 'border-emerald-500/80 shadow-neon bg-gradient-to-b from-emerald-950/35 to-[#12121d]'
                    : isRedDemon
                      ? 'border-red-500/80 shadow-neon bg-gradient-to-b from-red-950/35 to-[#12121d]'
                      : isCyber
                        ? 'border-cyan-400/80 shadow-neon bg-gradient-to-b from-cyan-950/35 to-[#12121d]'
                        : 'border-amber-400/70 shadow-neon bg-gradient-to-b from-amber-950/30 to-[#12121d]'
                  : 'border-white/10 hover:border-cyan-400/45 hover:-translate-y-0.5'
              }`}
            >
              <div>
                <div
                  onClick={() => setPreviewMask(mask)}
                  className={`aspect-square rounded-2xl overflow-hidden border border-white/10 relative mb-4 cursor-pointer ${
                    isFarmer
                      ? 'bg-[radial-gradient(circle_at_50%_40%,rgba(16,185,129,0.24),rgba(7,14,10,0.95))]'
                      : isRedDemon
                        ? 'bg-[radial-gradient(circle_at_50%_40%,rgba(239,68,68,0.22),rgba(7,9,18,0.95))]'
                        : isCyber
                          ? 'bg-[radial-gradient(circle_at_50%_40%,rgba(6,182,212,0.22),rgba(7,9,18,0.95))]'
                          : 'bg-[radial-gradient(circle_at_50%_40%,rgba(245,158,11,0.16),rgba(9,9,15,0.92))]'
                  }`}
                >
                  <MaskThumbnailImage
                    mask={mask}
                    className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300"
                  />

                  <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center gap-1.5">
                    {mask.supportsEyeSync ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 backdrop-blur-md text-cyan-200 border border-cyan-400/35 flex items-center gap-1 font-medium">
                        <Eye className="w-3 h-3" /> Eye &amp; Brow Sync
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 backdrop-blur-md text-amber-200 border border-amber-400/35 flex items-center gap-1 font-medium">
                        <Shield className="w-3 h-3" /> 3D Eye &amp; Nose Aligned
                      </span>
                    )}
                    {mask.supportsMouthSync && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/20 backdrop-blur-md text-violet-200 border border-violet-400/35 flex items-center gap-1 font-medium">
                        <Smile className="w-3 h-3" /> Mouth Sync
                      </span>
                    )}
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
                  <Maximize2 className="w-3.5 h-3.5 text-cyan-400" />
                  Preview 3D
                </button>

                <button
                  onClick={() => handleApplyMask(mask)}
                  className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    isApplied
                      ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                      : 'neon-gradient-btn text-white shadow-neon'
                  }`}
                >
                  {isApplied ? <Check className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                  {isApplied ? 'Applied' : 'Apply Mask'}
                </button>

                {isApplied && (
                  <button
                    onClick={() => {
                      updateProject((p) => ({ ...p, activeMaskId: null }));
                      showToast('Mask removed');
                    }}
                    title="Remove Mask"
                    className="p-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive 360° 3D Preview Modal */}
      <MaskPreviewModal
        mask={previewMask}
        onClose={() => setPreviewMask(null)}
        onApply={handleApplyMask}
      />
    </div>
  );
};

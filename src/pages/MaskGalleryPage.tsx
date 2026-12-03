import React, { useMemo, useState } from 'react';
import { Camera, Check, Eye, Maximize2, Search, Smile, Sparkles, X } from 'lucide-react';
import { MASK_CATALOG, MASK_CATEGORIES } from '@/masks/maskCatalog';
import { MaskCategory, MaskDefinition } from '@/types/studio';
import { useStudio } from '@/hooks/useStudioState';
import { MaskCustomizationPanel } from '@/components/MaskCustomizationPanel';
import { MaskThumbnailImage } from '@/components/MaskThumbnailImage';
import { MaskPreviewModal } from '@/components/MaskPreviewModal';

export const MaskGalleryPage: React.FC = () => {
  const { project, updateProject, setNav, showToast } = useStudio();
  const [category, setCategory] = useState<MaskCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [previewMask, setPreviewMask] = useState<MaskDefinition | null>(null);

  const filtered = useMemo(() => {
    return MASK_CATALOG.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.tagline.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.features.textureKind.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [category, search]);

  const handleApplyAndLaunchCamera = (mask: MaskDefinition) => {
    updateProject((p) => ({ ...p, activeMaskId: mask.id }));
    setPreviewMask(null);
    setNav('camera');
    showToast(`Applied ${mask.name} 3D mask — click Start Camera to try it live!`);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-violet-400" />
            Realistic 3D AR Mask Gallery
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            PBR-textured wearable 3D superhero helmets, anime cowls, cybernetic robots &amp; realistic animal masks with real-time eye sync.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search King, Ninja, Spider-Man, Shiva, LED, Lion..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-violet-500/50"
            />
          </div>
          <button
            onClick={() => setNav('camera')}
            className="px-4 py-2 rounded-xl neon-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shrink-0 shadow-neon"
          >
            <Camera className="w-4 h-4" />
            Live Camera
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
                ? 'bg-violet-600/25 border-violet-400/50 text-white shadow-neon'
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

      {/* 3D Masks Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {filtered.map((mask) => {
          const isApplied = project.activeMaskId === mask.id;
          return (
            <div
              key={mask.id}
              className={`glass-card rounded-3xl p-4 flex flex-col justify-between transition-all border group ${
                isApplied
                  ? 'border-violet-400 shadow-neon bg-gradient-to-b from-violet-950/35 to-[#12121d]'
                  : 'border-white/10 hover:border-violet-500/45 hover:-translate-y-0.5'
              }`}
            >
              <div>
                {/* Large Realistic 3D Transparent Preview */}
                <div
                  onClick={() => setPreviewMask(mask)}
                  className="aspect-square rounded-2xl overflow-hidden bg-[radial-gradient(circle_at_50%_40%,rgba(139,92,246,0.18),rgba(9,9,15,0.92))] border border-white/10 relative mb-3.5 cursor-pointer"
                >
                  <MaskThumbnailImage
                    mask={mask}
                    className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                  />

                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-black/75 backdrop-blur-md text-zinc-200 uppercase tracking-wider font-semibold border border-white/10">
                      {mask.category}
                    </span>
                  </div>

                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1">
                    {mask.supportsEyeSync && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 backdrop-blur-md text-cyan-200 border border-cyan-400/30 flex items-center gap-1 font-medium">
                        <Eye className="w-3 h-3" /> Eye Sync
                      </span>
                    )}
                    {mask.supportsMouthSync && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/20 backdrop-blur-md text-violet-200 border border-violet-400/30 flex items-center gap-1 font-medium">
                        <Smile className="w-3 h-3" /> Jaw Sync
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="font-display font-bold text-base text-white">{mask.name}</h3>
                <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                  {mask.tagline}
                </p>
              </div>

              <div className="flex items-center gap-2 mt-4">
                <button
                  onClick={() => setPreviewMask(mask)}
                  className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-cyan-400" />
                  Preview
                </button>

                <button
                  onClick={() => handleApplyAndLaunchCamera(mask)}
                  className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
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

      {/* Interactive 360° 3D Preview & Expression Inspector Modal */}
      <MaskPreviewModal
        mask={previewMask}
        onClose={() => setPreviewMask(null)}
        onApply={handleApplyAndLaunchCamera}
      />
    </div>
  );
};

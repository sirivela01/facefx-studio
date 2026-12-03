import React, { useMemo, useState } from 'react';
import { Camera, Check, Eye, Search, Sparkles, X } from 'lucide-react';
import { MASK_CATALOG, MASK_CATEGORIES } from '@/masks/maskCatalog';
import { getMaskThumbnail } from '@/masks/maskThumbnailGenerator';
import { MaskCategory } from '@/types/studio';
import { useStudio } from '@/hooks/useStudioState';
import { MaskCustomizationPanel } from '@/components/MaskCustomizationPanel';

export const MaskGalleryPage: React.FC = () => {
  const { project, updateProject, setNav, showToast } = useStudio();
  const [category, setCategory] = useState<MaskCategory | 'all'>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    return MASK_CATALOG.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.tagline.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [category, search]);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-violet-400" />
            AI Face Mask Gallery
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            3D rigged masks with independent eye blink, wink, pupil gaze, eyebrow &amp; mouth synchronization.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Lion, Anime, Robot..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-violet-500/50"
            />
          </div>
          <button
            onClick={() => setNav('camera')}
            className="px-4 py-2 rounded-xl neon-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shrink-0"
          >
            <Camera className="w-4 h-4" />
            Test Live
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

      {/* Active Mask Customization Panel */}
      <MaskCustomizationPanel
        value={project.maskCustomization}
        onChange={(next) => updateProject((p) => ({ ...p, maskCustomization: next }))}
      />

      {/* Masks Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {filtered.map((mask) => {
          const isApplied = project.activeMaskId === mask.id;
          return (
            <div
              key={mask.id}
              className={`glass-card rounded-2xl p-3.5 flex flex-col justify-between transition border ${
                isApplied ? 'border-violet-500/70 shadow-neon' : 'border-white/10 hover:border-white/20'
              }`}
            >
              <div>
                <div className="aspect-square rounded-xl overflow-hidden bg-[#09090f] border border-white/5 relative mb-3">
                  <img
                    src={getMaskThumbnail(mask)}
                    alt={mask.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 left-2 flex gap-1">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/75 text-zinc-200 capitalize border border-white/10">
                      {mask.category}
                    </span>
                  </div>
                  {mask.supportsEyeSync && (
                    <span className="absolute bottom-2 right-2 text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 flex items-center gap-1">
                      <Eye className="w-3 h-3" /> Eye Sync
                    </span>
                  )}
                </div>

                <h3 className="font-display font-bold text-base text-white">{mask.name}</h3>
                <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{mask.tagline}</p>
              </div>

              <div className="flex items-center gap-2 mt-4">
                <button
                  onClick={() => {
                    updateProject((p) => ({ ...p, activeMaskId: mask.id }));
                    showToast(`Applied ${mask.name} mask`);
                  }}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    isApplied
                      ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                      : 'neon-gradient-btn text-white'
                  }`}
                >
                  {isApplied ? <Check className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {isApplied ? 'Applied' : 'Apply Mask'}
                </button>

                {isApplied && (
                  <button
                    onClick={() => {
                      updateProject((p) => ({ ...p, activeMaskId: null }));
                      showToast('Mask removed');
                    }}
                    title="Remove Mask"
                    className="p-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

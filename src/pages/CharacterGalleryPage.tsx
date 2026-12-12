import React, { useState } from 'react';
import { Check, Eye, RotateCcw, Sparkles, Video } from 'lucide-react';
import { CHARACTER_CATALOG, CHARACTER_CATEGORIES } from '@/characters/characterCatalog';
import { CharacterCategory, CharacterHeadDefinition } from '@/types/studio';
import { useStudio } from '@/hooks/useStudioState';
import { CharacterCustomizationPanel } from '@/components/CharacterCustomizationPanel';
import { CharacterThumbnail3D } from '@/components/CharacterThumbnail3D';
import { CharacterPreviewModal } from '@/components/CharacterPreviewModal';

export const CharacterGalleryPage: React.FC = () => {
  const { project, updateProject, setNav, showToast } = useStudio();
  const [category, setCategory] = useState<CharacterCategory | 'all'>('all');
  const [previewCharacter, setPreviewCharacter] = useState<CharacterHeadDefinition | null>(null);

  const items =
    category === 'all'
      ? CHARACTER_CATALOG
      : CHARACTER_CATALOG.filter((c) => c.category === category);

  const handleApplyCharacter = (target: CharacterHeadDefinition) => {
    updateProject((p) => ({ ...p, activeCharacterId: target.id }));
    showToast(`Applied 3D Head: ${target.name}`);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-white flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-violet-400" />
            Full Head Characters
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Complete 360° 3D character head replacement with real-time speech sync, eye blinking &amp; neck integration.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {project.activeCharacterId && (
            <button
              onClick={() => {
                updateProject((p) => ({ ...p, activeCharacterId: null }));
                showToast('3D Character removed');
              }}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-300 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Remove Character
            </button>
          )}
          <button
            onClick={() => setNav('camera')}
            className="px-5 py-2.5 rounded-xl neon-gradient-btn text-white text-sm font-semibold flex items-center gap-2 shadow-neon"
          >
            <Video className="w-4 h-4" />
            Open in Live Camera
          </button>
        </div>
      </div>

      {/* Category Filter Pills (All 10 Categories) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CHARACTER_CATEGORIES.map((c) => (
          <button
            key={c.id}
            data-testid={`char-cat-${c.id}`}
            onClick={() => setCategory(c.id)}
            className={`shrink-0 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition ${
              category === c.id
                ? 'bg-violet-500/20 border-violet-400/50 text-white shadow-neon'
                : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Live 3D Head Customization */}
      <CharacterCustomizationPanel
        activeCharacterId={project.activeCharacterId}
        onSelectCharacter={(id) => updateProject((p) => ({ ...p, activeCharacterId: id }))}
        value={project.characterCustomization}
        onChange={(next) =>
          updateProject((p) => ({ ...p, characterCustomization: next }))
        }
      />

      {/* Character Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {items.map((charDef) => {
          const isApplied = project.activeCharacterId === charDef.id;
          return (
            <div
              key={charDef.id}
              data-testid={`character-card-${charDef.id}`}
              className={`glass-panel rounded-2xl p-4 flex flex-col justify-between transition hover:-translate-y-0.5 ${
                isApplied ? 'border-violet-500/70 shadow-neon' : 'hover:border-white/25'
              }`}
            >
              <div>
                <div className="aspect-square rounded-xl bg-gradient-to-b from-white/[0.06] to-black/55 border border-white/10 flex items-center justify-center relative overflow-hidden p-3 mb-3">
                  <CharacterThumbnail3D
                    character={charDef}
                    className="w-full h-full object-contain drop-shadow-[0_10px_22px_rgba(0,0,0,0.85)]"
                  />
                  {charDef.popular && (
                    <span className="absolute top-2.5 left-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                      3D PRO
                    </span>
                  )}
                  {isApplied && (
                    <span className="absolute top-2.5 right-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 flex items-center gap-1">
                      <Check className="w-3 h-3" /> Active
                    </span>
                  )}
                </div>

                <div className="font-semibold text-base text-white">{charDef.name}</div>
                <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{charDef.tagline}</p>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {charDef.supportsEyeSync && (
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                      Eye &amp; Blink Sync
                    </span>
                  )}
                  {charDef.supportsMouthSync && (
                    <span className="px-2 py-0.5 rounded bg-pink-500/15 text-pink-300 border border-pink-500/25">
                      3D Speech Jaw
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/25">
                    360° Full Head
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => setPreviewCharacter(charDef)}
                    className="py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    3D Preview
                  </button>
                  <button
                    onClick={() => {
                      if (isApplied) {
                        updateProject((p) => ({ ...p, activeCharacterId: null }));
                        showToast('3D Character removed');
                      } else {
                        handleApplyCharacter(charDef);
                      }
                    }}
                    className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      isApplied
                        ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                        : 'neon-gradient-btn text-white'
                    }`}
                  >
                    {isApplied ? 'Active ✓' : 'Apply 3D Head'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <CharacterPreviewModal
        character={previewCharacter}
        onClose={() => setPreviewCharacter(null)}
        onApply={handleApplyCharacter}
      />
    </div>
  );
};

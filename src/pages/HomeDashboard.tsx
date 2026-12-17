import React, { useRef } from 'react';
import {
  Camera,
  Eye,
  Film,
  Layers,
  Mic,
  Play,
  Plus,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import { MASK_CATALOG } from '@/masks/maskCatalog';
import { MaskThumbnailImage } from '@/components/MaskThumbnailImage';
import { FILTER_PRESETS } from '@/filters/filterPresets';

const FEATURED_TEMPLATES = [
  {
    id: 'neon-cyber-reel',
    name: 'Cyber AI Neon Reel',
    aspect: '9:16' as const,
    maskId: 'cyber-ai-mask',
    filterId: 'neon',
    frameId: 'neon' as const,
    tag: '9:16 Vertical',
  },
  {
    id: 'vintage-warrior-film',
    name: 'Ancient Warrior Cinema',
    aspect: '16:9' as const,
    maskId: 'golden-warrior',
    filterId: '1970s-vintage',
    frameId: 'vintage-35mm' as const,
    tag: '16:9 Cinema',
  },
  {
    id: 'teal-warrior-vlog',
    name: 'Golden Warrior Social Cut',
    aspect: '1:1' as const,
    maskId: 'golden-warrior',
    filterId: 'teal-orange',
    frameId: 'instagram' as const,
    tag: '1:1 Social',
  },
];

export const HomeDashboard: React.FC = () => {
  const {
    setNav,
    uploadVideoFile,
    createNewProject,
    projectsList,
    openProjectById,
    updateProject,
    showToast,
  } = useStudio();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const popularMasks = MASK_CATALOG.filter((m) => m.popular).slice(0, 6);
  const trendingFilters = FILTER_PRESETS.filter((f) => f.trending);

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadVideoFile(file, true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload video.');
    }
    e.target.value = '';
  };

  const applyTemplate = (tpl: (typeof FEATURED_TEMPLATES)[number]) => {
    updateProject((p) => ({
      ...p,
      name: tpl.name,
      aspectRatio: tpl.aspect,
      activeMaskId: tpl.maskId,
      activeFilterId: tpl.filterId,
      frameConfig: { ...p.frameConfig, id: tpl.frameId },
    }));
    showToast(`Applied "${tpl.name}" template!`);
    setNav('camera');
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        className="hidden"
        onChange={handleUploadChange}
      />

      {/* Hero Action Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#16142a] via-[#101322] to-[#0b0e18] p-6 sm:p-8 lg:p-10 shadow-2xl">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-violet-600/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-cyan-500/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-300 text-xs font-semibold">
              <Eye className="w-3.5 h-3.5 text-cyan-400" />
              Real-Time 3D Face Tracking &amp; Independent Eye Synchronization
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
              Create Next-Gen <span className="gradient-text">AI Face Masks</span> &amp; Pro Videos
            </h1>
            <p className="text-zinc-300 text-sm sm:text-base leading-relaxed">
              Transform your face with animated 3D Lion, Tiger, Anime, Superhero, and Robot masks
              that blink, wink, and track your eyes in real time. Record, edit on a multi-track
              timeline, clean background noise with AI, and download HD video.
            </p>

            {/* Primary CTA Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => setNav('camera')}
                className="flex items-center gap-2.5 px-6 py-3.5 rounded-2xl neon-gradient-btn text-white font-semibold text-sm sm:text-base shadow-neon transition active:scale-95"
              >
                <Camera className="w-5 h-5" />
                <span>Start Camera</span>
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm sm:text-base transition"
              >
                <Upload className="w-4 h-4 text-cyan-400" />
                <span>Upload Video</span>
              </button>

              <button
                onClick={() => createNewProject('camera')}
                className="flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 font-medium text-sm sm:text-base transition"
              >
                <Plus className="w-4 h-4 text-violet-400" />
                <span>Create New Project</span>
              </button>
            </div>
          </div>

          {/* Quick Studio Modules */}
          <div className="grid grid-cols-2 gap-3 shrink-0 lg:w-80">
            <button
              onClick={() => setNav('editor')}
              className="glass-card rounded-2xl p-4 text-left hover:border-violet-500/40 transition group"
            >
              <Film className="w-6 h-6 text-blue-400 mb-2 group-hover:scale-110 transition-transform" />
              <div className="font-semibold text-sm text-white">AI Video Editor</div>
              <div className="text-xs text-zinc-400 mt-0.5">Trim, split, filters &amp; frames</div>
            </button>

            <button
              onClick={() => setNav('audio')}
              className="glass-card rounded-2xl p-4 text-left hover:border-cyan-500/40 transition group"
            >
              <Mic className="w-6 h-6 text-cyan-400 mb-2 group-hover:scale-110 transition-transform" />
              <div className="font-semibold text-sm text-white">AI Audio Cleaner</div>
              <div className="text-xs text-zinc-400 mt-0.5">Remove fan, wind &amp; hiss</div>
            </button>

            <button
              onClick={() => setNav('masks')}
              className="glass-card rounded-2xl p-4 text-left hover:border-purple-500/40 transition group"
            >
              <Sparkles className="w-6 h-6 text-violet-400 mb-2 group-hover:scale-110 transition-transform" />
              <div className="font-semibold text-sm text-white">32+ AI Masks</div>
              <div className="text-xs text-zinc-400 mt-0.5">Animals, Anime &amp; Robots</div>
            </button>

            <button
              onClick={() => setNav('backgrounds')}
              className="glass-card rounded-2xl p-4 text-left hover:border-emerald-500/40 transition group"
            >
              <Layers className="w-6 h-6 text-emerald-400 mb-2 group-hover:scale-110 transition-transform" />
              <div className="font-semibold text-sm text-white">AI Backgrounds</div>
              <div className="text-xs text-zinc-400 mt-0.5">Space, Palace, Neon &amp; Studio</div>
            </button>
          </div>
        </div>
      </section>

      {/* Featured Custom 3D AR Masks */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              Featured 3D AI Face Masks
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Click any mask to launch Live Camera with real-time 3D face alignment
            </p>
          </div>
          <button
            onClick={() => setNav('masks')}
            className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20"
          >
            Open Mask Gallery ({MASK_CATALOG.length})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {popularMasks.map((mask) => (
            <button
              key={mask.id}
              onClick={() => {
                updateProject((p) => ({ ...p, activeMaskId: mask.id }));
                setNav('camera');
                showToast(`Selected ${mask.name}`);
              }}
              className="glass-card rounded-2xl p-3 text-left hover:border-cyan-500/50 hover:-translate-y-0.5 transition-all group flex items-center gap-3.5"
            >
              <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#0b0b12] border border-white/5 shrink-0">
                <MaskThumbnailImage
                  mask={mask}
                  className="w-full h-full object-contain p-1.5 group-hover:scale-105 transition-transform"
                />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm text-white truncate">{mask.name}</div>
                <div className="text-[11px] text-cyan-300 mt-0.5">
                  {mask.supportsEyeSync ? 'Eye, Brow & Mouth Sync' : '3D Eye & Nose Aligned'}
                </div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">Open in Live Camera →</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Iris Studio – AI Eye Contact Quick Access */}
      <section className="glass-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-cyan-400/25 bg-gradient-to-r from-cyan-950/35 via-surface-900/80 to-violet-950/30">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              IRIS STUDIO – AI EYE CONTACT
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300">
              Keep direct camera eye contact while reading scripts + explore 9 realistic iris &amp; pupil styles.
            </p>
          </div>
        </div>
        <button
          data-testid="home-open-iris-studio-btn"
          onClick={() => setNav('iris')}
          className="px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 text-sm font-semibold flex items-center gap-2 shrink-0 transition self-start sm:self-auto"
        >
          <Eye className="w-4 h-4 text-cyan-300" />
          Open Iris Studio →
        </button>
      </section>

      {/* Trending Filters & Featured Templates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Trending Filters */}
        <section className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Wand2 className="w-5 h-5 text-blue-400" />
              Trending Filters
            </h2>
            <button
              onClick={() => setNav('editor')}
              className="text-xs text-blue-300 hover:underline"
            >
              Open Filter Studio
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {trendingFilters.map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  updateProject((p) => ({ ...p, activeFilterId: f.id }), true);
                  showToast(`Applied ${f.name} filter`);
                  setNav('editor');
                }}
                className="rounded-xl p-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-left transition"
              >
                <div
                  className="h-12 rounded-lg mb-2"
                  style={{ background: f.previewGradient }}
                />
                <div className="text-xs font-semibold text-white truncate">{f.name}</div>
                <div className="text-[10px] text-zinc-400 capitalize">{f.category}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Featured Templates */}
        <section className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-cyan-400" />
              Featured Studio Templates
            </h2>
          </div>
          <div className="space-y-2.5">
            {FEATURED_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/5 border border-white/10 hover:border-cyan-500/30 transition"
              >
                <div>
                  <div className="font-semibold text-sm text-white">{tpl.name}</div>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    {tpl.tag} • Mask + Filter + Frame Preset
                  </div>
                </div>
                <button
                  onClick={() => applyTemplate(tpl)}
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/30 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  Use
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Projects */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-white">Recent Projects</h2>
          <button
            onClick={() => setNav('projects')}
            className="text-xs font-medium text-zinc-300 hover:text-white"
          >
            View All Projects →
          </button>
        </div>

        {projectsList.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-zinc-400">
              No saved projects yet. Start your camera or upload a video to begin editing!
            </p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setNav('camera')}
                className="px-4 py-2 rounded-xl neon-gradient-btn text-xs font-semibold text-white"
              >
                Start Camera
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white"
              >
                Upload Video
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {projectsList.slice(0, 4).map((p) => (
              <div
                key={p.id}
                onClick={() => openProjectById(p.id, p.clips.length > 0 ? 'editor' : 'camera')}
                className="glass-card rounded-2xl overflow-hidden cursor-pointer hover:border-violet-500/40 transition group"
              >
                <div className="aspect-video bg-[#0b0b12] relative flex items-center justify-center">
                  {p.thumbnailDataUrl ? (
                    <img
                      src={p.thumbnailDataUrl}
                      alt={p.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <Film className="w-8 h-8 text-zinc-600" />
                  )}
                  <span className="absolute top-2 right-2 text-[10px] px-2 py-0.5 rounded-full bg-black/70 text-violet-300 capitalize border border-white/10">
                    {p.status}
                  </span>
                </div>
                <div className="p-3.5">
                  <div className="font-semibold text-sm text-white truncate">{p.name}</div>
                  <div className="text-xs text-zinc-400 mt-1 flex justify-between">
                    <span>{p.clips.length} clips</span>
                    <span>{new Date(p.updatedAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

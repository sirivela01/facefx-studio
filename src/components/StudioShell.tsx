import React, { useState } from 'react';
import {
  Camera,
  Captions,
  FolderKanban,
  Home,
  Image as ImageIcon,
  Languages,
  LayoutTemplate,
  Mic,
  Palette,
  Redo2,
  Save,
  Settings,
  Sliders,
  Sparkles,
  Undo2,
  Video,
  Volume2,
} from 'lucide-react';
import { NavSection } from '@/types/studio';
import { useStudio } from '@/hooks/useStudioState';

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'camera', label: 'Live Camera', icon: Camera },
  { id: 'masks', label: 'AI Masks', icon: Sparkles },
  { id: 'backgrounds', label: 'AI Backgrounds', icon: ImageIcon },
  { id: 'mic', label: 'Mic Studio', icon: Mic },
  { id: 'editor', label: 'Video Editor', icon: Video },
  { id: 'subtitles', label: 'Telugu Subtitles', icon: Captions },
  { id: 'cover', label: 'AI Cover Studio', icon: LayoutTemplate },
  { id: 'audio', label: 'Audio Studio', icon: Volume2 },
  { id: 'translate', label: 'AI Dubbing', icon: Languages },
  { id: 'projects', label: 'My Projects', icon: FolderKanban },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const StudioShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    nav,
    setNav,
    project,
    updateProject,
    saveCurrentProject,
    canUndo,
    canRedo,
    undo,
    redo,
    toastMessage,
  } = useStudio();

  const [editingTitle, setEditingTitle] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#09090f] text-zinc-100">
      {/* Top Studio Header */}
      <header className="h-14 shrink-0 border-b border-white/10 bg-[#0d0d16]/90 backdrop-blur-xl px-3 sm:px-5 flex items-center justify-between gap-3 z-40 sticky top-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setNav('home')}
            className="flex items-center gap-2.5 group shrink-0"
          >
            <div className="w-9 h-9 rounded-xl neon-gradient-btn flex items-center justify-center shadow-neon transition-transform group-hover:scale-105">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div className="hidden sm:block text-left">
              <div className="font-display font-bold text-base leading-none tracking-tight">
                FaceFX <span className="gradient-text">Studio</span>
              </div>
              <div className="text-[10px] text-zinc-400 font-medium tracking-wider uppercase mt-0.5">
                AI AR &amp; Pro Editor
              </div>
            </div>
          </button>

          <div className="h-5 w-px bg-white/10 hidden md:block" />

          {/* Project Title */}
          <div className="hidden md:flex items-center gap-2 min-w-0">
            {editingTitle ? (
              <input
                autoFocus
                value={project.name}
                onChange={(e) => updateProject((p) => ({ ...p, name: e.target.value }))}
                onBlur={() => setEditingTitle(false)}
                onKeyDown={(e) => e.key === 'Enter' && setEditingTitle(false)}
                className="bg-white/5 border border-violet-500/50 rounded-lg px-2.5 py-1 text-sm text-white outline-none w-52"
              />
            ) : (
              <button
                onClick={() => setEditingTitle(true)}
                title="Click to rename project"
                className="text-sm font-medium text-zinc-200 hover:text-white truncate max-w-[220px] px-2 py-1 rounded-lg hover:bg-white/5 transition"
              >
                {project.name}
              </button>
            )}
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-400">
              {project.clips.length} {project.clips.length === 1 ? 'clip' : 'clips'}
            </span>
          </div>
        </div>

        {/* Right Action Controls */}
        <div className="flex items-center gap-2">
          {nav === 'editor' && (
            <div className="hidden sm:flex items-center gap-1 mr-1">
              <button
                onClick={undo}
                disabled={!canUndo}
                title="Undo"
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                onClick={redo}
                disabled={!canRedo}
                title="Redo"
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            onClick={() => saveCurrentProject()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm font-medium text-zinc-200 transition"
          >
            <Save className="w-4 h-4 text-violet-400" />
            <span className="hidden sm:inline">Save</span>
          </button>
        </div>
      </header>

      {/* Main Body: Left Rail + Active Studio Workspace */}
      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar Rail */}
        <aside className="hidden lg:flex flex-col w-56 shrink-0 border-r border-white/10 bg-[#0c0c14] p-3 justify-between">
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = nav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setNav(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? 'bg-gradient-to-r from-violet-600/25 via-blue-600/20 to-cyan-500/10 text-white border border-violet-500/35 shadow-neon'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-violet-400' : 'text-zinc-400'}`} />
                  <span>{item.label}</span>
                  {item.id === 'audio' && project.noiseRemoval.enabled && (
                    <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                      AI
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Active Mask Status Pill */}
          <div className="glass-card rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                Active Mask
              </span>
              <span className="text-violet-300 font-semibold capitalize">
                {project.activeMaskId ? project.activeMaskId.replace(/-/g, ' ') : 'None'}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-blue-400" />
                Aspect
              </span>
              <span className="text-zinc-200 font-mono">{project.aspectRatio}</span>
            </div>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 pb-20 lg:pb-6 overflow-y-auto">{children}</main>
      </div>

      {/* Mobile / Tablet Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-[#0d0d16]/95 backdrop-blur-xl px-1.5 py-1.5 flex items-center justify-around overflow-x-auto gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = nav === item.id;
          const shortLabel =
            item.id === 'backgrounds'
              ? 'BG'
              : item.id === 'masks'
                ? 'Masks'
                : item.id === 'camera'
                  ? 'Camera'
                  : item.id === 'mic'
                    ? 'Mic'
                    : item.id === 'editor'
                    ? 'Editor'
                    : item.id === 'subtitles'
                      ? 'Subtitles'
                      : item.id === 'cover'
                        ? 'Cover'
                        : item.id === 'audio'
                      ? 'Audio'
                      : item.id === 'translate'
                        ? 'Dubbing'
                        : item.id === 'projects'
                          ? 'Projects'
                          : item.id === 'settings'
                            ? 'Settings'
                            : 'Home';
          return (
            <button
              key={item.id}
              onClick={() => setNav(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium shrink-0 transition ${
                active ? 'text-violet-300' : 'text-zinc-400'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-violet-400' : ''}`} />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Global Toast */}
      {toastMessage && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl bg-zinc-900/95 border border-violet-500/40 shadow-neon text-sm text-white flex items-center gap-2 animate-fade-in">
          <Sparkles className="w-4 h-4 text-violet-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};

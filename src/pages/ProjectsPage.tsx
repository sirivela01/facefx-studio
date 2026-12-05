import React, { useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  Film,
  FolderKanban,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';

export const ProjectsPage: React.FC = () => {
  const {
    projectsList,
    openProjectById,
    createNewProject,
    renameProjectById,
    deleteProjectById,
    saveCurrentProject,
    setExportModalOpen,
  } = useStudio();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const handleRenameSubmit = async (id: string) => {
    if (draftName.trim()) {
      await renameProjectById(id, draftName.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <FolderKanban className="w-6 h-6 text-violet-400" />
            My Projects
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Locally persisted in IndexedDB — private media never leaves your device.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => saveCurrentProject()}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-semibold text-white"
          >
            Save Current Project
          </button>
          <button
            onClick={() => createNewProject('camera')}
            className="px-4 py-2.5 rounded-xl neon-gradient-btn text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-neon"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>
      </div>

      {projectsList.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
          <Film className="w-12 h-12 text-zinc-600 mx-auto" />
          <div className="font-display text-lg font-bold text-white">No Saved Projects Yet</div>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            Record a video with AI masks or upload footage into the Video Editor, then click Save to store your project here.
          </p>
          <button
            onClick={() => createNewProject('camera')}
            className="px-5 py-2.5 rounded-xl neon-gradient-btn text-white text-sm font-semibold"
          >
            Start Creating
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {projectsList.map((p) => (
            <div
              key={p.id}
              className="glass-card rounded-2xl overflow-hidden flex flex-col justify-between border border-white/10 hover:border-violet-500/40 transition"
            >
              <div>
                <div
                  onClick={() => openProjectById(p.id, p.clips.length > 0 ? 'editor' : 'camera')}
                  className="aspect-video bg-[#08080e] relative cursor-pointer flex items-center justify-center group"
                >
                  {p.thumbnailDataUrl ? (
                    <img
                      src={p.thumbnailDataUrl}
                      alt={p.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <Film className="w-10 h-10 text-zinc-600" />
                  )}
                  <span className="absolute top-2.5 right-2.5 text-[10px] px-2.5 py-0.5 rounded-full bg-black/75 text-violet-300 capitalize border border-white/10">
                    {p.status}
                  </span>
                </div>

                <div className="p-4 space-y-2">
                  {editingId === p.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        autoFocus
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit(p.id)}
                        className="flex-1 bg-white/10 border border-violet-500 rounded-lg px-2.5 py-1 text-sm text-white outline-none"
                      />
                      <button
                        onClick={() => handleRenameSubmit(p.id)}
                        className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-white truncate">{p.name}</h3>
                      <button
                        onClick={() => {
                          setEditingId(p.id);
                          setDraftName(p.name);
                        }}
                        title="Rename Project"
                        className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="text-xs text-zinc-400 flex items-center justify-between">
                    <span>{p.clips.length} clips • {p.aspectRatio}</span>
                    <span>{new Date(p.updatedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                  </div>
                </div>
              </div>

              <div className="px-4 pb-4 flex items-center gap-2">
                <button
                  onClick={() => openProjectById(p.id, 'editor')}
                  className="flex-1 py-2 rounded-xl neon-gradient-btn text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  Continue Editing
                </button>
                <button
                  onClick={async () => {
                    await openProjectById(p.id, 'editor');
                    setExportModalOpen(true);
                  }}
                  title="Download Video"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-cyan-300"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  onClick={() => deleteProjectById(p.id)}
                  title="Delete Project"
                  className="p-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

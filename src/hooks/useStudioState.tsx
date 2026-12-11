import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AiCutoutConfig,
  AspectRatio,
  AudioTrack,
  ColorAdjustments,
  DEFAULT_AI_CUTOUT_CONFIG,
  DEFAULT_CAMERA_ENHANCE_CONFIG,
  DEFAULT_COLOR_ADJUSTMENTS,
  DEFAULT_COVER_DESIGN_CONFIG,
  DEFAULT_FRAME_CONFIG,
  DEFAULT_MASK_CUSTOMIZATION,
  DEFAULT_MICROPHONE_CONFIG,
  DEFAULT_NOISE_REMOVAL,
  DEFAULT_SUBTITLE_CONFIG,
  DEFAULT_VIRTUAL_BACKGROUND,
  DEFAULT_VISUAL_EFFECTS,
  EditorOverlay,
  FrameConfig,
  NavSection,
  NoiseRemovalConfig,
  StudioProject,
  StudioSettings,
  VideoClip,
  VisualEffectsState,
} from '@/types/studio';
import {
  deleteProject,
  listProjects,
  loadProjectWithMedia,
  loadSettings,
  renameProject,
  saveMediaBlob,
  saveProject,
  saveSettings,
} from '@/storage/indexedDb';
import { captureVideoThumbnail, readVideoMetadata } from '@/video-editor/timelineUtils';
import { CleanedAudioResult } from '@/noise-removal/aiNoiseRemover';

interface EditorSnapshot {
  clips: VideoClip[];
  aspectRatio: AspectRatio;
  aiCutout?: AiCutoutConfig;
  activeFilterId: string | null;
  colorAdjustments: ColorAdjustments;
  frameConfig: FrameConfig;
  visualEffects: VisualEffectsState;
  overlays: EditorOverlay[];
  audioTracks: AudioTrack[];
  noiseRemoval: NoiseRemovalConfig;
  muteOriginalVideoAudio: boolean;
}

function createBlankProject(name = 'Untitled Studio Project'): StudioProject {
  const now = Date.now();
  return {
    id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    aspectRatio: '16:9',
    clips: [],
    audioTracks: [],
    activeMaskId: 'golden-warrior',
    maskCustomization: { ...DEFAULT_MASK_CUSTOMIZATION },
    backgroundConfig: { ...DEFAULT_VIRTUAL_BACKGROUND },
    aiCutout: JSON.parse(JSON.stringify(DEFAULT_AI_CUTOUT_CONFIG)),
    microphoneConfig: { ...DEFAULT_MICROPHONE_CONFIG },
    cameraEnhance: { ...DEFAULT_CAMERA_ENHANCE_CONFIG },
    activeFilterId: null,
    colorAdjustments: { ...DEFAULT_COLOR_ADJUSTMENTS },
    frameConfig: { ...DEFAULT_FRAME_CONFIG },
    visualEffects: JSON.parse(JSON.stringify(DEFAULT_VISUAL_EFFECTS)),
    overlays: [],
    subtitles: { ...DEFAULT_SUBTITLE_CONFIG },
    subtitleCues: [],
    coverDesign: JSON.parse(JSON.stringify(DEFAULT_COVER_DESIGN_CONFIG)),
    savedCovers: [],
    noiseRemoval: { ...DEFAULT_NOISE_REMOVAL },
    muteOriginalVideoAudio: false,
  };
}

interface StudioContextValue {
  nav: NavSection;
  setNav: (nav: NavSection) => void;
  project: StudioProject;
  updateProject: (updater: (prev: StudioProject) => StudioProject, recordUndo?: boolean) => void;
  projectsList: StudioProject[];
  refreshProjects: () => Promise<void>;
  saveCurrentProject: (status?: StudioProject['status']) => Promise<void>;
  openProjectById: (id: string, targetNav?: NavSection) => Promise<void>;
  createNewProject: (targetNav?: NavSection) => void;
  deleteProjectById: (id: string) => Promise<void>;
  renameProjectById: (id: string, name: string) => Promise<void>;
  uploadVideoFile: (file: File, openEditor?: boolean) => Promise<VideoClip>;
  addRecordedClip: (blob: Blob, durationSec: number, maskId: string | null, openEditor?: boolean) => Promise<VideoClip>;
  settings: StudioSettings;
  updateSettings: (next: Partial<StudioSettings>) => void;
  cleanedAudio: CleanedAudioResult | null;
  setCleanedAudio: (res: CleanedAudioResult | null) => void;
  exportModalOpen: boolean;
  setExportModalOpen: (open: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [nav, setNav] = useState<NavSection>('home');
  const [project, setProject] = useState<StudioProject>(() => createBlankProject());
  const [projectsList, setProjectsList] = useState<StudioProject[]>([]);
  const [settings, setSettings] = useState<StudioSettings>(() => loadSettings());
  const [cleanedAudio, setCleanedAudio] = useState<CleanedAudioResult | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  const refreshProjects = useCallback(async () => {
    try {
      const list = await listProjects();
      setProjectsList(list);
    } catch {
      // ignore IndexedDB unavailable
    }
  }, []);

  useEffect(() => {
    refreshProjects();
  }, [refreshProjects]);

  const toSnapshot = (p: StudioProject): EditorSnapshot => ({
    clips: p.clips,
    aspectRatio: p.aspectRatio,
    aiCutout: p.aiCutout ? JSON.parse(JSON.stringify(p.aiCutout)) : JSON.parse(JSON.stringify(DEFAULT_AI_CUTOUT_CONFIG)),
    activeFilterId: p.activeFilterId,
    colorAdjustments: p.colorAdjustments,
    frameConfig: p.frameConfig,
    visualEffects: p.visualEffects,
    overlays: p.overlays,
    audioTracks: p.audioTracks,
    noiseRemoval: p.noiseRemoval,
    muteOriginalVideoAudio: p.muteOriginalVideoAudio,
  });

  const updateProject = useCallback(
    (updater: (prev: StudioProject) => StudioProject, recordUndo = false) => {
      setProject((prev) => {
        if (recordUndo) {
          setUndoStack((u) => [...u.slice(-24), toSnapshot(prev)]);
          setRedoStack([]);
        }
        return updater({ ...prev, updatedAt: Date.now() });
      });
    },
    []
  );

  const undo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const snap = u[u.length - 1];
      setProject((cur) => {
        setRedoStack((r) => [...r, toSnapshot(cur)]);
        return { ...cur, ...snap, updatedAt: Date.now() };
      });
      return u.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const snap = r[r.length - 1];
      setProject((cur) => {
        setUndoStack((u) => [...u, toSnapshot(cur)]);
        return { ...cur, ...snap, updatedAt: Date.now() };
      });
      return r.slice(0, -1);
    });
  }, []);

  const saveCurrentProject = useCallback(
    async (status?: StudioProject['status']) => {
      const toSave: StudioProject = {
        ...project,
        status: status ?? (project.clips.length > 0 ? 'editing' : project.status),
        updatedAt: Date.now(),
      };
      await saveProject(toSave);
      setProject(toSave);
      await refreshProjects();
      showToast(`Saved "${toSave.name}" to My Projects`);
    },
    [project, refreshProjects, showToast]
  );

  const openProjectById = useCallback(
    async (id: string, targetNav: NavSection = 'editor') => {
      const loaded = await loadProjectWithMedia(id);
      if (!loaded) {
        showToast('Project could not be found.');
        return;
      }
      setProject({
        ...loaded,
        activeMaskId:
          loaded.activeMaskId === 'cyber-ai-mask' ||
          loaded.activeMaskId === 'golden-cyber-ai-mask' ||
          loaded.activeMaskId === 'red-demon-cyber-ai-mask' ||
          loaded.activeMaskId === 'farmer-guardian-cyber-ai'
            ? loaded.activeMaskId
            : loaded.activeMaskId
              ? 'golden-warrior'
              : null,
      });
      setUndoStack([]);
      setRedoStack([]);
      setCleanedAudio(null);
      setNav(targetNav);
      showToast(`Opened "${loaded.name}"`);
    },
    [showToast]
  );

  const createNewProject = useCallback(
    (targetNav: NavSection = 'camera') => {
      const fresh = createBlankProject(`Studio Project ${projectsList.length + 1}`);
      setProject(fresh);
      setUndoStack([]);
      setRedoStack([]);
      setCleanedAudio(null);
      setNav(targetNav);
    },
    [projectsList.length]
  );

  const deleteProjectById = useCallback(
    async (id: string) => {
      await deleteProject(id);
      await refreshProjects();
      showToast('Project deleted');
    },
    [refreshProjects, showToast]
  );

  const renameProjectById = useCallback(
    async (id: string, name: string) => {
      await renameProject(id, name);
      if (project.id === id) {
        setProject((p) => ({ ...p, name }));
      }
      await refreshProjects();
      showToast('Project renamed');
    },
    [project.id, refreshProjects, showToast]
  );

  const ingestVideoBlob = useCallback(
    async (
      blob: Blob,
      name: string,
      hintDuration?: number,
      appliedMaskId?: string | null,
      openEditor = true
    ): Promise<VideoClip> => {
      const mediaKey = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      try {
        await saveMediaBlob(mediaKey, blob);
      } catch (err) {
        console.warn('IndexedDB media save fallback:', err);
      }
      const objectUrl = URL.createObjectURL(blob);
      let duration = hintDuration ?? 5;
      try {
        const meta = await readVideoMetadata(objectUrl);
        if (meta.duration > 0 && Number.isFinite(meta.duration)) {
          duration = meta.duration;
        }
      } catch {
        // fallback to hintDuration
      }
      const thumb = await captureVideoThumbnail(objectUrl);

      const newClip: VideoClip = {
        id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        mediaKey,
        objectUrl,
        mimeType: blob.type || 'video/webm',
        sourceDuration: duration,
        trimStart: 0,
        trimEnd: duration,
        speed: 1,
        rotate: 0,
        flipH: false,
        reversed: false,
        crop: { x: 0, y: 0, width: 1, height: 1 },
        volume: 1,
        muted: false,
        layer: 0,
        opacity: 1,
        transitionIn: 'none',
        transitionDuration: 0.5,
        appliedMaskId: appliedMaskId ?? null,
      };

      let savedProject: StudioProject | null = null;
      setProject((prev) => {
        const nextProj: StudioProject = {
          ...prev,
          status: 'editing',
          thumbnailDataUrl: prev.thumbnailDataUrl || thumb,
          clips: [...prev.clips, newClip],
          updatedAt: Date.now(),
        };
        savedProject = nextProj;
        return nextProj;
      });

      if (savedProject && settings.autoSaveProjects) {
        try {
          await saveProject(savedProject);
          await refreshProjects();
        } catch (err) {
          console.warn('Auto-save project warning:', err);
        }
      }

      if (openEditor) setNav('editor');
      return newClip;
    },
    [refreshProjects, settings.autoSaveProjects]
  );

  const uploadVideoFile = useCallback(
    async (file: File, openEditor = true) => {
      const clip = await ingestVideoBlob(file, file.name, undefined, null, openEditor);
      showToast(`Imported "${file.name}" into Video Editor`);
      return clip;
    },
    [ingestVideoBlob, showToast]
  );

  const addRecordedClip = useCallback(
    async (blob: Blob, durationSec: number, maskId: string | null, openEditor = true) => {
      const name = `FaceFX Recording ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      const clip = await ingestVideoBlob(blob, name, durationSec, maskId, openEditor);
      showToast('Recording added to project!');
      return clip;
    },
    [ingestVideoBlob, showToast]
  );

  const updateSettings = useCallback((next: Partial<StudioSettings>) => {
    setSettings((prev) => {
      const merged = { ...prev, ...next };
      saveSettings(merged);
      return merged;
    });
  }, []);

  return (
    <StudioContext.Provider
      value={{
        nav,
        setNav,
        project,
        updateProject,
        projectsList,
        refreshProjects,
        saveCurrentProject,
        openProjectById,
        createNewProject,
        deleteProjectById,
        renameProjectById,
        uploadVideoFile,
        addRecordedClip,
        settings,
        updateSettings,
        cleanedAudio,
        setCleanedAudio,
        exportModalOpen,
        setExportModalOpen,
        canUndo: undoStack.length > 0,
        canRedo: redoStack.length > 0,
        undo,
        redo,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}

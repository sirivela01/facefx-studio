import { DEFAULT_STUDIO_SETTINGS, StudioProject, StudioSettings } from '@/types/studio';

const DB_NAME = 'facefx_studio_db';
const DB_VERSION = 1;
const PROJECTS_STORE = 'projects';
const MEDIA_STORE = 'media';
const SETTINGS_KEY = 'facefx_studio_settings_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaBlob(key: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    tx.objectStore(MEDIA_STORE).put({ key, blob, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaBlob(key: string): Promise<Blob | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, 'readonly');
    const req = tx.objectStore(MEDIA_STORE).get(key);
    req.onsuccess = () => resolve(req.result?.blob ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteMediaBlob(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    tx.objectStore(MEDIA_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function cleanupClipResources(
  mediaKey?: string,
  ...objectUrls: (string | undefined)[]
): Promise<void> {
  for (const url of objectUrls) {
    if (!url) continue;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore invalid or already-revoked object URLs
    }
  }
  if (mediaKey) {
    await deleteMediaBlob(mediaKey).catch(() => {});
  }
}

export async function saveProject(project: StudioProject): Promise<void> {
  const db = await openDb();
  // Strip transient blob objectUrls before persisting; they are rehydrated on load
  const serializable: StudioProject = {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.map((c) => ({ ...c, objectUrl: '' })),
    audioTracks: project.audioTracks.map((a) => ({ ...a, objectUrl: '' })),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).put(serializable);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listProjects(): Promise<StudioProject[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    const req = tx.objectStore(PROJECTS_STORE).getAll();
    req.onsuccess = () => {
      const items = (req.result as StudioProject[]) ?? [];
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function loadProjectWithMedia(id: string): Promise<StudioProject | null> {
  const db = await openDb();
  const project = await new Promise<StudioProject | null>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    const req = tx.objectStore(PROJECTS_STORE).get(id);
    req.onsuccess = () => resolve((req.result as StudioProject) ?? null);
    req.onerror = () => reject(req.error);
  });
  if (!project) return null;

  const rehydratedClips = await Promise.all(
    project.clips.map(async (c) => {
      const blob = c.mediaKey ? await getMediaBlob(c.mediaKey) : null;
      return {
        ...c,
        objectUrl: blob ? URL.createObjectURL(blob) : c.objectUrl,
      };
    })
  );

  const rehydratedAudio = await Promise.all(
    project.audioTracks.map(async (a) => {
      const blob = a.mediaKey ? await getMediaBlob(a.mediaKey) : null;
      return {
        ...a,
        objectUrl: blob ? URL.createObjectURL(blob) : a.objectUrl,
      };
    })
  );

  const cleanedBlob = project.cleanedAudioMediaKey
    ? await getMediaBlob(project.cleanedAudioMediaKey)
    : null;

  return {
    ...project,
    clips: rehydratedClips,
    audioTracks: rehydratedAudio,
    cleanedAudioUrl: cleanedBlob ? URL.createObjectURL(cleanedBlob) : project.cleanedAudioUrl,
  };
}

export async function deleteProject(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function renameProject(id: string, name: string): Promise<void> {
  const all = await listProjects();
  const target = all.find((p) => p.id === id);
  if (!target) return;
  await saveProject({ ...target, name, updatedAt: Date.now() });
}

export async function getStorageStats(): Promise<{ projectsCount: number; mediaCount: number; totalBytes: number }> {
  const db = await openDb();
  const projects = await listProjects();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, 'readonly');
    const req = tx.objectStore(MEDIA_STORE).getAll();
    req.onsuccess = () => {
      const entries = (req.result as { key: string; blob: Blob }[]) ?? [];
      const totalBytes = entries.reduce((acc, e) => acc + (e.blob?.size ?? 0), 0);
      resolve({ projectsCount: projects.length, mediaCount: entries.length, totalBytes });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearOrphanedMedia(): Promise<number> {
  const db = await openDb();
  const projects = await listProjects();
  const usedKeys = new Set<string>();
  for (const p of projects) {
    for (const c of p.clips) if (c.mediaKey) usedKeys.add(c.mediaKey);
    for (const a of p.audioTracks) if (a.mediaKey) usedKeys.add(a.mediaKey);
  }
  const allMedia = await new Promise<{ key: string }[]>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, 'readonly');
    const req = tx.objectStore(MEDIA_STORE).getAll();
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error);
  });
  let removed = 0;
  for (const m of allMedia) {
    if (!usedKeys.has(m.key)) {
      await deleteMediaBlob(m.key);
      removed++;
    }
  }
  return removed;
}

export async function clearAllStorage(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([PROJECTS_STORE, MEDIA_STORE], 'readwrite');
    tx.objectStore(PROJECTS_STORE).clear();
    tx.objectStore(MEDIA_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_STUDIO_SETTINGS;
    return { ...DEFAULT_STUDIO_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STUDIO_SETTINGS;
  }
}

export function saveSettings(settings: StudioSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

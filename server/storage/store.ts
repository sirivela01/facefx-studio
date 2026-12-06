import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SERVER_CONFIG } from '../config.js';
import { TranslationJobState, VideoTranslationMetadata } from '../types.js';

const VIDEOS_DIR = path.join(SERVER_CONFIG.storageDir, 'videos');
const TMP_DIR = path.join(SERVER_CONFIG.storageDir, 'tmp');
const CACHE_DIR = path.join(SERVER_CONFIG.storageDir, 'cache');
const INDEX_FILE = path.join(SERVER_CONFIG.storageDir, 'store.json');

interface PersistedStore {
  videos: Record<string, VideoTranslationMetadata>;
  jobs: Record<string, TranslationJobState>;
  translationCache: Record<string, string>;
}

let memoryStore: PersistedStore = {
  videos: {},
  jobs: {},
  translationCache: {},
};

export function initStorage(): void {
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  if (fs.existsSync(INDEX_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8')) as Partial<PersistedStore>;
      memoryStore = {
        videos: parsed.videos ?? {},
        jobs: parsed.jobs ?? {},
        translationCache: parsed.translationCache ?? {},
      };
      // Any job stuck in queued/processing from a prior crash becomes failed so user can retry
      for (const job of Object.values(memoryStore.jobs)) {
        if (job.status === 'queued' || job.status === 'processing') {
          job.status = 'failed';
          job.stage = 'Interrupted by server restart — ready to retry';
          job.error = 'Server restarted while job was running. Click Retry to resume cleanly.';
          job.updatedAt = Date.now();
        }
      }
      persistStore();
    } catch {
      memoryStore = { videos: {}, jobs: {}, translationCache: {} };
    }
  }
}

function persistStore(): void {
  const tmpPath = `${INDEX_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(memoryStore, null, 2), 'utf8');
  fs.renameSync(tmpPath, INDEX_FILE);
}

export function getVideoDir(videoId: string): string {
  const dir = path.join(VIDEOS_DIR, videoId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getTmpDir(): string {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  return TMP_DIR;
}

export function saveVideoMeta(meta: VideoTranslationMetadata): void {
  memoryStore.videos[meta.videoId] = { ...meta, updatedAt: Date.now() };
  persistStore();
}

export function getVideoMeta(videoId: string): VideoTranslationMetadata | undefined {
  return memoryStore.videos[videoId];
}

export function listVideoMetas(): VideoTranslationMetadata[] {
  return Object.values(memoryStore.videos).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveJobState(job: TranslationJobState): void {
  memoryStore.jobs[job.jobId] = { ...job, updatedAt: Date.now() };
  persistStore();
}

export function getJobState(jobId: string): TranslationJobState | undefined {
  return memoryStore.jobs[jobId];
}

export function getCachedTranslation(
  sourceText: string,
  srcLang: string,
  targetLang: string
): string | undefined {
  const key = crypto
    .createHash('sha256')
    .update(`${srcLang}=>${targetLang}:${sourceText.trim()}`)
    .digest('hex');
  return memoryStore.translationCache[key];
}

export function setCachedTranslation(
  sourceText: string,
  srcLang: string,
  targetLang: string,
  translated: string
): void {
  const key = crypto
    .createHash('sha256')
    .update(`${srcLang}=>${targetLang}:${sourceText.trim()}`)
    .digest('hex');
  memoryStore.translationCache[key] = translated;
  persistStore();
}

export function cleanupExpiredFiles(): void {
  const now = Date.now();
  // Clean scratch files inside tmp older than 2 hours
  if (fs.existsSync(TMP_DIR)) {
    for (const entry of fs.readdirSync(TMP_DIR)) {
      const full = path.join(TMP_DIR, entry);
      try {
        const stat = fs.statSync(full);
        if (now - stat.mtimeMs > 2 * 3600 * 1000) {
          fs.rmSync(full, { recursive: true, force: true });
        }
      } catch {
        // ignore cleanup race
      }
    }
  }

  // Clean unpublished / expired videos older than CLEANUP_MAX_AGE_HOURS
  let changed = false;
  for (const [videoId, meta] of Object.entries(memoryStore.videos)) {
    if (!meta.published && now - meta.updatedAt > SERVER_CONFIG.cleanupMaxAgeMs) {
      try {
        fs.rmSync(path.join(VIDEOS_DIR, videoId), { recursive: true, force: true });
      } catch {
        // ignore
      }
      delete memoryStore.videos[videoId];
      changed = true;
    }
  }
  if (changed) persistStore();
}

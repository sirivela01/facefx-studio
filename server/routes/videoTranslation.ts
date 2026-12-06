import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response } from 'express';
import multer from 'multer';
import { getCapabilities, SERVER_CONFIG } from '../config.js';
import { probeMedia } from '../ffmpeg/ffmpegRunner.js';
import { getLanguageByCode, SUPPORTED_LANGUAGES } from '../languages.js';
import { buildMultiAudioContainer, buildSingleLanguageMp4 } from '../pipeline/mediaPackager.js';
import { startTranslationJobAsync } from '../pipeline/translationJobRunner.js';
import {
  getJobState,
  getTmpDir,
  getVideoDir,
  getVideoMeta,
  listVideoMetas,
  saveJobState,
  saveVideoMeta,
} from '../storage/store.js';
import { TranslationJobState, VideoTranslationMetadata } from '../types.js';

export const videoTranslationRouter = express.Router();

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, getTmpDir());
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.mp4';
    cb(null, `upload_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: {
    fileSize: SERVER_CONFIG.maxUploadMb * 1024 * 1024,
  },
});

function sendRangeFile(req: Request, res: Response, filePath: string, contentType: string, downloadName?: string): void {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }
  const stat = fs.statSync(filePath);
  const total = stat.size;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  if (downloadName) {
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName.replace(/"/g, '')}"`);
  }

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = Number.parseInt(parts[0], 10) || 0;
    const end = parts[1] ? Math.min(total - 1, Number.parseInt(parts[1], 10)) : total - 1;
    if (start >= total || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(total));
  fs.createReadStream(filePath).pipe(res);
}

/**
 * Capability & language catalog discovery (never exposes API keys).
 */
videoTranslationRouter.get('/capabilities', (_req, res) => {
  res.json({
    capabilities: getCapabilities(),
    languages: SUPPORTED_LANGUAGES,
  });
});

/**
 * List uploaded / published multi-language videos.
 */
videoTranslationRouter.get('/videos', (_req, res) => {
  const list = listVideoMetas().map((v) => ({
    videoId: v.videoId,
    filename: v.filename,
    durationSec: v.durationSec,
    width: v.width,
    height: v.height,
    originalLanguage: v.originalLanguage,
    originalLanguageName: v.originalLanguageName,
    published: v.published,
    hlsReady: v.hlsReady,
    trackCount: v.tracks.length,
    tracks: v.tracks.map((t) => ({
      code: t.code,
      label: t.label,
      type: t.type,
      isDefault: t.isDefault,
    })),
    streamUrl: `/api/video-translation/stream/${v.videoId}`,
    sourcePreviewUrl: `/api/video-translation/source/${v.videoId}`,
    updatedAt: v.updatedAt,
  }));
  res.json({ videos: list });
});

/**
 * POST /api/video-translation/upload
 */
videoTranslationRouter.post('/upload', upload.single('video'), async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Missing multipart "video" file field.' });
    return;
  }

  try {
    const videoId = `vid_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const videoDir = getVideoDir(videoId);
    const ext = path.extname(file.originalname).toLowerCase() || '.mp4';
    const destPath = path.join(videoDir, `source${ext}`);
    fs.renameSync(file.path, destPath);

    const probe = await probeMedia(destPath);
    const meta: VideoTranslationMetadata = {
      videoId,
      filename: file.originalname,
      originalPath: destPath,
      durationSec: probe.durationSec,
      width: probe.width,
      height: probe.height,
      videoCodec: probe.videoCodec,
      hasAudio: probe.hasAudio,
      originalLanguage: 'und',
      originalLanguageName: 'Detecting...',
      published: false,
      hlsReady: false,
      mkvReady: false,
      mp4Ready: false,
      transcriptSegments: [],
      tracks: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    saveVideoMeta(meta);

    res.status(201).json({
      videoId,
      filename: meta.filename,
      durationSec: meta.durationSec,
      width: meta.width,
      height: meta.height,
      videoCodec: meta.videoCodec,
      hasAudio: meta.hasAudio,
      sourcePreviewUrl: `/api/video-translation/source/${videoId}`,
      streamUrl: `/api/video-translation/stream/${videoId}`,
      capabilities: getCapabilities(),
    });
  } catch (err) {
    try {
      if (file.path && fs.existsSync(file.path)) fs.rmSync(file.path, { force: true });
    } catch {
      // ignore
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to inspect uploaded video.',
    });
  }
});

/**
 * Raw source preview before translation completes (supports Range requests).
 */
videoTranslationRouter.get('/source/:video_id', (req, res) => {
  const meta = getVideoMeta(req.params.video_id);
  if (!meta || !fs.existsSync(meta.originalPath)) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  const ext = path.extname(meta.originalPath).toLowerCase();
  const mime = ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4';
  sendRangeFile(req, res, meta.originalPath, mime);
});

/**
 * POST /api/video-translation/generate
 */
videoTranslationRouter.post('/generate', (req, res) => {
  const body = (req.body || {}) as {
    videoId?: string;
    targetLanguages?: string[];
    sourceLanguageHint?: string;
    voiceCloneConsent?: boolean;
    preserveBackgroundMusic?: boolean;
  };

  if (!body.videoId) {
    res.status(400).json({ error: 'videoId is required.' });
    return;
  }
  const meta = getVideoMeta(body.videoId);
  if (!meta) {
    res.status(404).json({ error: `Video ${body.videoId} not found.` });
    return;
  }
  if (!meta.hasAudio) {
    res.status(400).json({ error: 'This video contains no audio stream to translate.' });
    return;
  }

  const targets = Array.isArray(body.targetLanguages)
    ? body.targetLanguages.map((c) => getLanguageByCode(String(c)).code)
    : [];
  if (targets.length === 0) {
    res.status(400).json({ error: 'Select at least one target language to generate.' });
    return;
  }

  const caps = getCapabilities();
  if (!caps.whisperConfigured && !caps.geminiConfigured) {
    res.status(503).json({
      error:
        'Backend AI translation keys are not configured yet. Set OPENAI_API_KEY, GEMINI_API_KEY, and ELEVENLABS_API_KEY in the server environment variables on Render.',
    });
    return;
  }

  const jobId = `job_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const job: TranslationJobState = {
    jobId,
    videoId: meta.videoId,
    status: 'queued',
    stage: 'Queued for processing...',
    progress: 2,
    targetLanguages: targets,
    sourceLanguageHint: body.sourceLanguageHint,
    voiceCloneConsent: Boolean(body.voiceCloneConsent),
    preserveBackgroundMusic: body.preserveBackgroundMusic !== false,
    completedLanguages: [],
    retries: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  saveJobState(job);
  startTranslationJobAsync(jobId);

  res.status(202).json(job);
});

/**
 * Retry a failed job cleanly.
 */
videoTranslationRouter.post('/retry/:job_id', (req, res) => {
  const existing = getJobState(req.params.job_id);
  if (!existing) {
    res.status(404).json({ error: 'Translation job not found.' });
    return;
  }
  const next: TranslationJobState = {
    ...existing,
    status: 'queued',
    progress: 2,
    stage: 'Retrying translation job...',
    error: undefined,
    retries: existing.retries + 1,
    updatedAt: Date.now(),
  };
  saveJobState(next);
  startTranslationJobAsync(next.jobId);
  res.status(202).json(next);
});

/**
 * GET /api/video-translation/status/:job_id
 */
videoTranslationRouter.get('/status/:job_id', (req, res) => {
  const job = getJobState(req.params.job_id);
  if (!job) {
    res.status(404).json({ error: 'Job not found.' });
    return;
  }
  const meta = getVideoMeta(job.videoId);
  res.json({
    ...job,
    tracks: meta?.tracks ?? [],
    hlsReady: meta?.hlsReady ?? false,
    mkvReady: meta?.mkvReady ?? false,
    mp4Ready: meta?.mp4Ready ?? false,
    published: meta?.published ?? false,
  });
});

/**
 * GET /api/video-translation/languages/:video_id
 */
videoTranslationRouter.get('/languages/:video_id', (req, res) => {
  const meta = getVideoMeta(req.params.video_id);
  if (!meta) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  res.json({
    videoId: meta.videoId,
    filename: meta.filename,
    durationSec: meta.durationSec,
    width: meta.width,
    height: meta.height,
    originalLanguage: meta.originalLanguage,
    originalLanguageName: meta.originalLanguageName,
    published: meta.published,
    hlsReady: meta.hlsReady,
    mkvReady: meta.mkvReady,
    mp4Ready: meta.mp4Ready,
    hlsMasterUrl: `/api/video-translation/stream/${meta.videoId}`,
    sourcePreviewUrl: `/api/video-translation/source/${meta.videoId}`,
    downloadAllMkvUrl: `/api/video-translation/download/${meta.videoId}?mode=all&format=mkv`,
    downloadAllMp4Url: `/api/video-translation/download/${meta.videoId}?mode=all&format=mp4`,
    separationReport: meta.separationReport,
    transcriptSegments: meta.transcriptSegments,
    tracks: meta.tracks,
  });
});

/**
 * GET /api/video-translation/stream/:video_id (HLS master.m3u8)
 */
videoTranslationRouter.get('/stream/:video_id', (req, res) => {
  const videoId = req.params.video_id;
  const meta = getVideoMeta(videoId);
  if (!meta) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  const hlsMaster = path.join(getVideoDir(videoId), 'hls', 'master.m3u8');
  if (!meta.hlsReady || !fs.existsSync(hlsMaster)) {
    res.status(409).json({ error: 'HLS multi-audio stream has not been generated yet.' });
    return;
  }

  let content = fs.readFileSync(hlsMaster, 'utf8');
  // If requested without trailing slash, rewrite sub-playlist URIs so relative segment requests resolve under /stream/:video_id/*
  if (!req.path.endsWith('/')) {
    content = content
      .replace(/URI="a_([^"]+)"/g, `URI="${videoId}/a_$1"`)
      .replace(/^v0\/prog\.m3u8$/gm, `${videoId}/v0/prog.m3u8`);
  }

  res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(content);
});

/**
 * GET /api/video-translation/stream/:video_id/*splat (HLS playlists and TS segments)
 */
videoTranslationRouter.get('/stream/:video_id/*splat', (req, res) => {
  const videoId = String(req.params.video_id || '');
  const prefix = `/stream/${videoId}/`;
  const idx = req.path.indexOf(prefix);
  const subPath = idx >= 0 ? decodeURIComponent(req.path.slice(idx + prefix.length)) : '';
  const hlsDir = path.resolve(getVideoDir(videoId), 'hls');
  const requestedPath = path.resolve(hlsDir, subPath);

  if (!requestedPath.startsWith(hlsDir + path.sep) && requestedPath !== hlsDir) {
    res.status(403).json({ error: 'Forbidden path.' });
    return;
  }
  if (!fs.existsSync(requestedPath)) {
    res.status(404).json({ error: 'HLS asset not found.' });
    return;
  }

  const ext = path.extname(requestedPath).toLowerCase();
  const mime =
    ext === '.m3u8'
      ? 'application/vnd.apple.mpegurl'
      : ext === '.ts'
        ? 'video/mp2t'
        : 'application/octet-stream';
  sendRangeFile(req, res, requestedPath, mime);
});

/**
 * GET /api/video-translation/audio/:video_id/:language
 * Streams an individual language track (supports byte-range seeking and standalone audio download).
 */
videoTranslationRouter.get('/audio/:video_id/:language', (req, res) => {
  const meta = getVideoMeta(req.params.video_id);
  if (!meta) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  const langParam = req.params.language.toLowerCase();
  const track = meta.tracks.find(
    (t) => t.code.toLowerCase() === langParam || t.languageCode.toLowerCase() === langParam
  );
  if (!track) {
    res.status(404).json({ error: `Audio track "${req.params.language}" not found.` });
    return;
  }

  const trackPath = path.join(getVideoDir(meta.videoId), 'tracks', track.m4aFileName);
  const asAttachment = req.query.download === '1';
  const baseName = path.basename(meta.filename, path.extname(meta.filename));
  sendRangeFile(
    req,
    res,
    trackPath,
    'audio/mp4',
    asAttachment ? `${baseName}-${track.code}.m4a` : undefined
  );
});

/**
 * GET /api/video-translation/download/:video_id
 * ?mode=all&format=mkv|mp4  -> Multi-audio container with ALL selectable language tracks
 * ?mode=single&language=hi  -> Single selected language MP4
 */
videoTranslationRouter.get('/download/:video_id', async (req, res) => {
  const meta = getVideoMeta(req.params.video_id);
  if (!meta) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }

  const videoDir = getVideoDir(meta.videoId);
  const baseName = path.basename(meta.filename, path.extname(meta.filename)) || 'facefx-video';
  const mode = String(req.query.mode || 'all').toLowerCase();
  const format = String(req.query.format || 'mkv').toLowerCase() === 'mp4' ? 'mp4' : 'mkv';

  if (mode === 'single') {
    const langReq = String(req.query.language || meta.originalLanguage).toLowerCase();
    const track = meta.tracks.find(
      (t) => t.code.toLowerCase() === langReq || t.languageCode.toLowerCase() === langReq
    );
    if (!track) {
      res.status(404).json({ error: `Requested language "${langReq}" is not available.` });
      return;
    }

    const singleOut = path.join(videoDir, `single_${track.code}.mp4`);
    if (!fs.existsSync(singleOut)) {
      const videoOnlyPath = meta.normalizedVideoPath || path.join(videoDir, 'video_only.mp4');
      const m4aPath = path.join(videoDir, 'tracks', track.m4aFileName);
      if (!fs.existsSync(videoOnlyPath) || !fs.existsSync(m4aPath)) {
        res.status(409).json({ error: 'Tracks are not ready yet.' });
        return;
      }
      await buildSingleLanguageMp4({
        videoOnlyPath,
        audioM4aPath: m4aPath,
        iso639_2: getLanguageByCode(track.languageCode).iso639_2,
        label: track.label,
        outPath: singleOut,
        transcodeVideoForMp4: !videoOnlyPath.endsWith('.mp4'),
      });
    }

    sendRangeFile(req, res, singleOut, 'video/mp4', `${baseName}-${track.code}.mp4`);
    return;
  }

  // Multi-audio package containing ALL generated languages
  const targetFile = path.join(videoDir, format === 'mp4' ? 'all_languages.mp4' : 'all_languages.mkv');
  if (!fs.existsSync(targetFile)) {
    const videoOnlyPath = meta.normalizedVideoPath || path.join(videoDir, 'video_only.mkv');
    if (format === 'mp4' && meta.published && meta.tracks.length > 0 && fs.existsSync(videoOnlyPath)) {
      await buildMultiAudioContainer({
        videoOnlyPath,
        tracksDir: path.join(videoDir, 'tracks'),
        tracks: meta.tracks,
        format: 'mp4',
        outPath: targetFile,
        transcodeVideoForMp4: !videoOnlyPath.endsWith('.mp4'),
      });
    } else {
      res.status(409).json({ error: 'Multi-audio video package has not finished generating yet.' });
      return;
    }
  }
  const mime = format === 'mp4' ? 'video/mp4' : 'video/x-matroska';
  sendRangeFile(req, res, targetFile, mime, `${baseName}-multilang.${format}`);
});

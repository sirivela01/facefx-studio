import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { getCapabilities, SERVER_CONFIG } from './config.js';
import { videoTranslationRouter } from './routes/videoTranslation.js';
import { aiStudioRouter } from './routes/aiStudio.js';
import { cleanupExpiredFiles, initStorage } from './storage/store.js';

initStorage();
cleanupExpiredFiles();

// Run background cleanup every 60 minutes
setInterval(() => {
  cleanupExpiredFiles();
}, 60 * 60 * 1000).unref();

const app = express();

app.use(
  cors({
    origin: true,
    credentials: false,
    exposedHeaders: ['Content-Range', 'Content-Length', 'Content-Disposition', 'Accept-Ranges'],
  })
);
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'facefx-studio-api',
    capabilities: getCapabilities(),
  });
});

app.use('/api/video-translation', videoTranslationRouter);
app.use('/api/ai-studio', aiStudioRouter);

// Serve Vite production static build from ./dist when present (Render Web Service mode)
if (fs.existsSync(SERVER_CONFIG.distDir)) {
  app.use(express.static(SERVER_CONFIG.distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(SERVER_CONFIG.distDir, 'index.html'));
  });
}

// Structured JSON error handler (including Multer upload size rejections)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const msg = err instanceof Error ? err.message : 'Unexpected server error';
  const status = msg.includes('File too large') ? 413 : 500;
  res.status(status).json({ error: msg });
});

app.listen(SERVER_CONFIG.port, '0.0.0.0', () => {
  const caps = getCapabilities();
  console.log(
    `[FaceFX Server] Listening on http://0.0.0.0:${SERVER_CONFIG.port} | FFmpeg=${caps.ffmpegReady} Whisper=${caps.whisperConfigured} Gemini=${caps.geminiConfigured} ElevenLabs=${caps.elevenlabsConfigured}`
  );
});

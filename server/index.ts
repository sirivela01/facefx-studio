import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { getCapabilities, SERVER_CONFIG } from './config.js';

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

// Structured JSON error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const msg = err instanceof Error ? err.message : 'Unexpected server error';
  const status = msg.includes('File too large') ? 413 : 500;
  res.status(status).json({ error: msg });
});

app.listen(SERVER_CONFIG.port, '0.0.0.0', () => {
  console.log(`[FaceFX Server] Listening on http://0.0.0.0:${SERVER_CONFIG.port}`);
});

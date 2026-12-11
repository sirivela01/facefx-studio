import path from 'node:path';

export interface ServerCapabilities {
  maxUploadMb: number;
}

export const SERVER_CONFIG = {
  port: Number(process.env.PORT || 3001),
  distDir: path.resolve(process.env.DIST_DIR || path.join(process.cwd(), 'dist')),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 500),
};

export function getCapabilities(): ServerCapabilities {
  return {
    maxUploadMb: SERVER_CONFIG.maxUploadMb,
  };
}

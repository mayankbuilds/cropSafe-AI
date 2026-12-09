import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import express, { type Express } from 'express';
import { HTTP_STATUS, SECURITY_LIMITS } from './domain/constants.js';
import {
  createApiRateLimiter,
  errorHandler,
  requestIdMiddleware,
  securityHeaders,
} from './middleware/security.js';
import { createApiRouter } from './routes/api.js';

function resolvePublicDir(): string {
  const cwdPublic = path.resolve(process.cwd(), 'public');
  if (fs.existsSync(cwdPublic)) {
    return cwdPublic;
  }
  const metaUrl = typeof import.meta !== 'undefined' ? import.meta.url : undefined;
  if (typeof metaUrl === 'string' && metaUrl.length > 0) {
    return path.resolve(path.dirname(fileURLToPath(metaUrl)), '..', 'public');
  }
  return cwdPublic;
}

export function createApp(options?: { rateLimitMax?: number }): Express {
  const app = express();
  app.set('trust proxy', 1);

  app.use(requestIdMiddleware);
  app.use(securityHeaders);
  app.use(compression());
  app.use(express.json({ limit: SECURITY_LIMITS.JSON_BODY_LIMIT }));

  const rateMax =
    options?.rateLimitMax ??
    Number(process.env.RATE_LIMIT_MAX ?? SECURITY_LIMITS.DEFAULT_RATE_LIMIT_MAX);
  app.use('/api', createApiRateLimiter(rateMax), createApiRouter());

  const publicDir = resolvePublicDir();
  app.use(express.static(publicDir, { extensions: ['html'] }));

  app.get('/app', (_req, res) => {
    res.sendFile(path.join(publicDir, 'app.html'));
  });

  app.use((_req, res) => {
    res.status(HTTP_STATUS.NOT_FOUND).sendFile(path.join(publicDir, '404.html'));
  });

  app.use(errorHandler);
  return app;
}

const app = createApp();
export default app;

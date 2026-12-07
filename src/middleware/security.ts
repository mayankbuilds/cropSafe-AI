import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import * as rateLimitNs from 'express-rate-limit';
import * as helmetNs from 'helmet';

function resolveDefault<T>(mod: unknown): T {
  let cur: unknown = mod;
  for (let i = 0; i < 3; i += 1) {
    if (typeof cur === 'function') return cur as T;
    if (cur && typeof cur === 'object' && 'default' in cur) {
      cur = (cur as { default: unknown }).default;
    } else {
      break;
    }
  }
  return cur as T;
}

type HelmetFn = (options?: {
  contentSecurityPolicy?: {
    directives?: Record<string, string[] | null>;
  };
  crossOriginEmbedderPolicy?: boolean;
}) => RequestHandler;

type RateLimitFn = (options?: {
  windowMs?: number;
  max?: number;
  standardHeaders?: boolean;
  legacyHeaders?: boolean;
  message?: { error: string; message: string };
}) => RequestHandler;

const helmet = resolveDefault<HelmetFn>(helmetNs);
const rateLimit = resolveDefault<RateLimitFn>(rateLimitNs);

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const id = req.header('x-request-id') || randomUUID();
  res.setHeader('X-Request-Id', id);
  next();
}

export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: null,
    },
  },
  crossOriginEmbedderPolicy: false,
});

export function createApiRateLimiter(maxPerMinute = 30) {
  return rateLimit({
    windowMs: 60_000,
    max: maxPerMinute,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'rate_limit_exceeded', message: 'Too many requests, please wait a minute.' },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const message =
    process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err instanceof Error
        ? err.message
        : 'Unexpected error';
  res.status(500).json({ error: 'internal_error', message });
}

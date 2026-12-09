import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import * as rateLimitNs from 'express-rate-limit';
import * as helmetNs from 'helmet';
import { HTTP_STATUS, SECURITY_LIMITS, VERIFY_CONFIG } from '../domain/constants.js';

function resolveDefault(mod: unknown): unknown {
  let cur: unknown = mod;
  for (let i = 0; i < VERIFY_CONFIG.RESOLVE_DEFAULT_DEPTH; i += 1) {
    if (typeof cur === 'function') {
      return cur;
    }
    if (cur && typeof cur === 'object' && 'default' in cur) {
      cur = cur.default;
    } else {
      break;
    }
  }
  return cur;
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

const helmet = resolveDefault(helmetNs) as HelmetFn;
const rateLimit = resolveDefault(rateLimitNs) as RateLimitFn;

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const id = req.header('x-request-id') ?? randomUUID();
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

export function createApiRateLimiter(
  maxPerMinute: number = SECURITY_LIMITS.DEFAULT_RATE_LIMIT_MAX,
): RequestHandler {
  return rateLimit({
    windowMs: SECURITY_LIMITS.RATE_LIMIT_WINDOW_MS,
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
  let message = 'Unexpected error';
  if (process.env.NODE_ENV === 'production') {
    message = 'Internal server error';
  } else if (err instanceof Error) {
    message = err.message;
  }
  res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({ error: 'internal_error', message });
}

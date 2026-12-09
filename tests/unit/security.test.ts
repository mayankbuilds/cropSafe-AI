import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler, requestIdMiddleware } from '../../src/middleware/security.js';

describe('security errorHandler', () => {
  it('hides stack/internal message in production and returns 500 JSON', () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });

    errorHandler(
      new Error('sensitive db password leak'),
      {} as unknown as Request,
      { status } as unknown as Response,
      vi.fn() as NextFunction,
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: 'internal_error',
      message: 'Internal server error',
    });
    process.env.NODE_ENV = prev;
  });

  it('exposes error message in non-production and handles non-Error throws + request IDs', () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });

    errorHandler(
      new Error('bad upstream'),
      {} as unknown as Request,
      { status } as unknown as Response,
      vi.fn() as NextFunction,
    );
    expect(json).toHaveBeenCalledWith({ error: 'internal_error', message: 'bad upstream' });

    errorHandler(
      'string-error',
      {} as unknown as Request,
      { status } as unknown as Response,
      vi.fn() as NextFunction,
    );
    expect(json).toHaveBeenCalledWith({ error: 'internal_error', message: 'Unexpected error' });

    const setHeader = vi.fn();
    const next = vi.fn();
    requestIdMiddleware(
      { header: () => 'custom-req-1' } as unknown as Request,
      { setHeader } as unknown as Response,
      next as NextFunction,
    );
    expect(setHeader).toHaveBeenCalledWith('X-Request-Id', 'custom-req-1');
    expect(next).toHaveBeenCalled();
    process.env.NODE_ENV = prev;
  });
});

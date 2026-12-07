import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../../src/middleware/security.js';

describe('security errorHandler', () => {
  it('hides stack/internal message in production and returns 500 JSON', () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });

    errorHandler(
      new Error('sensitive db password leak'),
      {} as Request,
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
});

import type { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS, SCHEMA_LIMITS } from '../domain/constants.js';
import { LocationOverrideSchema } from '../domain/schema.js';
import { searchIndianLocations } from '../services/geocoding.js';
import { fetchCoordinatesWeather } from '../services/weather.js';

/** Search Indian cities, towns, and villages via Open-Meteo Geocoding. */
export async function handleLocationSearch(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
    const q = rawQ.trim();
    if (q.length < 2 || q.length > SCHEMA_LIMITS.MAX_SEARCH_QUERY_CHARS) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({
        error: 'validation_error',
        message: 'Query parameter q must be between 2 and 80 characters.',
      });
      return;
    }
    const locations = await searchIndianLocations(q);
    res.json({ locations });
  } catch (err) {
    next(err);
  }
}

/** Fetch live Open-Meteo weather and hourly spray windows for custom coordinates. */
export async function handleCoordsWeather(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawName = typeof req.query.name === 'string' ? req.query.name : '';
    const parsed = LocationOverrideSchema.safeParse({
      name: rawName || 'Custom Location',
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      latitude: Number(req.query.lat),
      longitude: Number(req.query.lon),
    });
    if (!parsed.success) {
      res
        .status(HTTP_STATUS.BAD_REQUEST)
        .json({ error: 'validation_error', message: 'Invalid lat/lon coordinates.' });
      return;
    }
    const weather = await fetchCoordinatesWeather(parsed.data);
    res.json({ weather });
  } catch (err) {
    next(err);
  }
}

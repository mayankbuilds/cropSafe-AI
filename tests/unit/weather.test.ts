import { describe, expect, it, vi } from 'vitest';
import {
  DISTRICTS,
  fetchCoordinatesWeather,
  fetchDistrictWeather,
  findDistrict,
  searchIndianLocations,
} from '../../src/services/weather.js';

describe('weather service', () => {
  it('parses Open-Meteo live response and classifies hourly spray windows', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          current: { temperature_2m: 38.4, wind_speed_10m: 22.2 },
          hourly: {
            temperature_2m: [38, 35, 31, 29, 28, 27, 26, 25, 24, 23],
            precipitation_probability: [10, 65, 40, 35, 15, 10, 5, 5, 5, 5],
            wind_speed_10m: [22, 18, 16, 15, 12, 10, 8, 8, 7, 7],
          },
        }),
    }) as unknown as typeof fetch;

    const snap = await fetchDistrictWeather('nadia', mockFetch);
    expect(snap.source).toBe('open-meteo');
    expect(snap.temperatureC).toBe(38);
    expect(snap.windSpeedKmh).toBe(22);
    expect(snap.rainProbabilityPct).toBe(65);
    expect(snap.hourlyWindows).toHaveLength(4);
    expect(snap.hourlyWindows?.[0]?.status).toBe('avoid');
    expect(snap.hourlyWindows?.[3]?.status).toBe('safe');
  });

  it('falls back cleanly with hourly windows when Open-Meteo fails', async () => {
    const mockFetch = vi
      .fn()
      .mockRejectedValue(new Error('network down')) as unknown as typeof fetch;
    const snap = await fetchDistrictWeather('nadia', mockFetch);
    expect(snap.source).toBe('offline_fallback');
    expect(snap.districtName).toBe('Nadia');
    expect(snap.hourlyWindows).toHaveLength(4);
  });

  it('defaults to first district when unknown id given', () => {
    expect(findDistrict('unknown-city').id).toBe('nadia');
  });

  it.each(DISTRICTS.map((d) => d.id))(
    'resolves district metadata and fallback for "%s"',
    async (id) => {
      const d = findDistrict(id);
      expect(d.id).toBe(id);
      const mockFetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
      const snap = await fetchDistrictWeather(id, mockFetch);
      expect(snap.districtId).toBe(id);
      expect(snap.hourlyWindows).toHaveLength(4);
    },
  );

  it('searches Indian locations via Open-Meteo Geocoding and falls back locally offline', async () => {
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          results: [
            { id: 101, name: 'Siliguri', admin1: 'West Bengal', latitude: 26.72, longitude: 88.39 },
          ],
        }),
    }) as unknown as typeof fetch;
    const liveRes = await searchIndianLocations('Siliguri', okFetch);
    expect(liveRes[0]?.name).toBe('Siliguri');
    expect(liveRes[0]?.state).toBe('West Bengal');

    const failFetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    const fallbackRes = await searchIndianLocations('Nashik', failFetch);
    expect(fallbackRes[0]?.name).toBe('Nashik');
  });

  it('fetches weather for custom GPS coordinates with fallback', async () => {
    const failFetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    const snap = await fetchCoordinatesWeather(
      { latitude: 26.72, longitude: 88.39, name: 'Siliguri', state: 'West Bengal' },
      failFetch,
    );
    expect(snap.districtName).toBe('Siliguri');
    expect(snap.state).toBe('West Bengal');
    expect(snap.hourlyWindows).toHaveLength(4);
  });

  it('handles short geocode queries, non-OK HTTP responses, invalid entries, and heatwave caution', async () => {
    expect(await searchIndianLocations('a')).toEqual([]);

    const badStatusFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: () => Promise.resolve({}),
    }) as unknown as typeof fetch;
    const fallback = await searchIndianLocations('Nadia', badStatusFetch);
    expect(fallback.some((l) => l.name === 'Nadia')).toBe(true);

    const mixedGeoFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          results: [
            { id: 1, name: 'InvalidCoords' },
            { name: 'Durgapur', latitude: 23.52, longitude: 87.31 },
          ],
        }),
    }) as unknown as typeof fetch;
    const cleaned = await searchIndianLocations('Durgapur', mixedGeoFetch);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0]?.id).toBe('geo-23.52-87.31');

    const hotFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          current: { temperature_2m: 41.2, wind_speed_10m: 8 },
          hourly: {
            temperature_2m: [41, 39, 38, 36, 27, 26, 25, 24, 23, 22],
            precipitation_probability: [5, 10, 20, 35, 5, 5, 5, 5, 5, 5],
            wind_speed_10m: [8, 10, 12, 15, 8, 8, 8, 8, 8, 8],
          },
        }),
    }) as unknown as typeof fetch;
    const hotSnap = await fetchCoordinatesWeather(
      { latitude: 23.52, longitude: 87.31, name: 'Durgapur' },
      hotFetch,
    );
    expect(hotSnap.hourlyWindows?.[0]?.status).toBe('avoid');
    expect(hotSnap.hourlyWindows?.[1]?.status).toBe('caution');

    const cachedSnap = await fetchCoordinatesWeather(
      { latitude: 23.52, longitude: 87.31, name: 'Durgapur' },
      hotFetch,
    );
    expect(cachedSnap.districtName).toBe('Durgapur');
  });
});

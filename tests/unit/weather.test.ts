import { describe, expect, it, vi } from 'vitest';
import { DISTRICTS, fetchDistrictWeather, findDistrict } from '../../src/services/weather.js';

describe('weather service', () => {
  it('parses Open-Meteo live response and classifies hourly spray windows', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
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
});

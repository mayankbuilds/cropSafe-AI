import {
  AI_TIMEOUTS_MS,
  CACHE_CONFIG,
  WEATHER_CONFIG,
  WEATHER_THRESHOLDS,
} from '../domain/constants.js';
import { DISTRICTS, findDistrict, type DistrictInfo } from '../domain/districts.js';
import type { HourlyWindow, WeatherSnapshot } from '../domain/schema.js';
import { LruTtlCache } from './cache.js';
import { searchIndianLocations } from './geocoding.js';

export { DISTRICTS, findDistrict, searchIndianLocations, type DistrictInfo };

const weatherCache = new LruTtlCache<WeatherSnapshot>(
  CACHE_CONFIG.WEATHER_MAX_ENTRIES,
  CACHE_CONFIG.WEATHER_TTL_MS,
);

function describeWeather(tempC: number, rainPct: number, windKmh: number): string {
  const parts: string[] = [];
  if (rainPct >= WEATHER_THRESHOLDS.RAIN_AVOID_PCT) {
    parts.push('High rain probability');
  } else if (rainPct >= WEATHER_THRESHOLDS.RAIN_CAUTION_PCT) {
    parts.push('Possible scattered showers');
  } else {
    parts.push('Dry conditions');
  }

  if (windKmh >= WEATHER_THRESHOLDS.WIND_AVOID_KMH) {
    parts.push('strong wind');
  }
  if (tempC >= WEATHER_THRESHOLDS.HEATWAVE_AVOID_C) {
    parts.push('extreme heatwave');
  }
  return parts.join(', ');
}

function classifySprayWindow(
  tempC: number,
  rainPct: number,
  windKmh: number,
): HourlyWindow['status'] {
  if (
    rainPct >= WEATHER_THRESHOLDS.RAIN_AVOID_PCT ||
    windKmh >= WEATHER_THRESHOLDS.WIND_AVOID_KMH ||
    tempC >= WEATHER_THRESHOLDS.HEATWAVE_AVOID_C
  ) {
    return 'avoid';
  }
  if (
    rainPct >= WEATHER_THRESHOLDS.RAIN_CAUTION_PCT ||
    windKmh >= WEATHER_THRESHOLDS.WIND_CAUTION_KMH ||
    tempC >= WEATHER_THRESHOLDS.HEAT_CAUTION_C
  ) {
    return 'caution';
  }
  return 'safe';
}

function buildFallbackWindows(tempC: number, rainPct: number, windKmh: number): HourlyWindow[] {
  const slots = [
    { label: 'Now', dTemp: 0, dRain: 0, dWind: 0, minT: 15, minW: 4 },
    { label: '+3h', dTemp: 2, dRain: 10, dWind: 2, minT: 15, minW: 4 },
    { label: '+6h', dTemp: 4, dRain: 15, dWind: 4, minT: 14, minW: 4 },
    { label: '+9h', dTemp: 3, dRain: 10, dWind: 3, minT: 14, minW: 5 },
  ];
  return slots.map((s) => {
    const t = Math.max(s.minT, tempC - s.dTemp);
    const r = Math.max(0, rainPct - s.dRain);
    const w = Math.max(s.minW, windKmh - s.dWind);
    return {
      timeLabel: s.label,
      tempC: t,
      rainPct: r,
      windKmh: w,
      status: classifySprayWindow(t, r, w),
    };
  });
}

/** Fetch live Open-Meteo weather and 9h spray windows for custom GPS coordinates. */
export async function fetchCoordinatesWeather(
  params: {
    latitude: number;
    longitude: number;
    name?: string;
    state?: string;
    districtId?: string;
  },
  fetchFn?: typeof fetch,
): Promise<WeatherSnapshot> {
  const customId =
    params.districtId ?? `coords-${params.latitude.toFixed(2)}-${params.longitude.toFixed(2)}`;
  const point: DistrictInfo = {
    id: customId,
    name: params.name?.trim() ?? 'Custom Location',
    state: params.state?.trim() ?? 'India',
    latitude: params.latitude,
    longitude: params.longitude,
    fallbackTempC: 30,
    fallbackRainPct: 20,
    fallbackWindKmh: 12,
  };
  return fetchWeatherForPoint(point, fetchFn);
}

/** Fetch live Open-Meteo weather and 9h spray windows for a preset district. */
export async function fetchDistrictWeather(
  districtId: string,
  fetchFn?: typeof fetch,
): Promise<WeatherSnapshot> {
  return fetchWeatherForPoint(findDistrict(districtId), fetchFn);
}

interface OpenMeteoForecast {
  current?: { temperature_2m?: number; wind_speed_10m?: number };
  hourly?: {
    temperature_2m?: number[];
    precipitation_probability?: number[];
    wind_speed_10m?: number[];
  };
}

function buildHourlySlot(
  offset: number,
  series: { temps: number[]; winds: number[]; probs: number[] },
  defaults: { tempC: number; rainPct: number; windKmh: number },
): HourlyWindow {
  const t = Math.round(series.temps[offset] ?? defaults.tempC);
  const r = Math.round(series.probs[offset] ?? defaults.rainPct);
  const w = Math.round(series.winds[offset] ?? defaults.windKmh);
  return {
    timeLabel: offset === 0 ? 'Now' : `+${offset}h`,
    tempC: t,
    rainPct: r,
    windKmh: w,
    status: classifySprayWindow(t, r, w),
  };
}

function extractHourlySeries(data: OpenMeteoForecast, fallbackRainPct: number) {
  const hourly = data.hourly ?? {};
  const probs = hourly.precipitation_probability ?? [];
  const rainPct =
    probs.length > 0
      ? Math.max(...probs.slice(0, WEATHER_CONFIG.FALLBACK_SLOT_HOURS))
      : fallbackRainPct;
  return {
    temps: hourly.temperature_2m ?? [],
    winds: hourly.wind_speed_10m ?? [],
    probs,
    rainPct,
  };
}

function buildLiveSnapshot(district: DistrictInfo, data: OpenMeteoForecast): WeatherSnapshot {
  const tempC = Math.round(data.current?.temperature_2m ?? district.fallbackTempC);
  const windKmh = Math.round(data.current?.wind_speed_10m ?? district.fallbackWindKmh);
  const { temps, winds, probs, rainPct } = extractHourlySeries(data, district.fallbackRainPct);

  const hourlyWindows = WEATHER_CONFIG.WINDOW_OFFSETS_HOURS.map((offset) =>
    buildHourlySlot(offset, { temps, winds, probs }, { tempC, rainPct, windKmh }),
  );

  return {
    districtId: district.id,
    districtName: district.name,
    state: district.state,
    latitude: district.latitude,
    longitude: district.longitude,
    temperatureC: tempC,
    rainProbabilityPct: rainPct,
    windSpeedKmh: windKmh,
    weatherSummary: describeWeather(tempC, rainPct, windKmh),
    hourlyWindows,
    source: 'open-meteo',
    fetchedAt: new Date().toISOString(),
  };
}

function buildFallbackSnapshot(district: DistrictInfo): WeatherSnapshot {
  return {
    districtId: district.id,
    districtName: district.name,
    state: district.state,
    latitude: district.latitude,
    longitude: district.longitude,
    temperatureC: district.fallbackTempC,
    rainProbabilityPct: district.fallbackRainPct,
    windSpeedKmh: district.fallbackWindKmh,
    weatherSummary: describeWeather(
      district.fallbackTempC,
      district.fallbackRainPct,
      district.fallbackWindKmh,
    ),
    hourlyWindows: buildFallbackWindows(
      district.fallbackTempC,
      district.fallbackRainPct,
      district.fallbackWindKmh,
    ),
    source: 'offline_fallback',
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchWeatherForPoint(
  district: DistrictInfo,
  fetchFn?: typeof fetch,
): Promise<WeatherSnapshot> {
  if (!fetchFn) {
    const cached = weatherCache.get(district.id);
    if (cached) {
      return cached;
    }
  }

  const doFetch = fetchFn ?? fetch;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${district.latitude}&longitude=${district.longitude}` +
    `&current=temperature_2m,wind_speed_10m&hourly=temperature_2m,precipitation_probability,wind_speed_10m&forecast_days=1`;

  try {
    const res = await doFetch(url, {
      signal: AbortSignal.timeout(AI_TIMEOUTS_MS.OPEN_METEO_FORECAST),
    });
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    const data = (await res.json()) as OpenMeteoForecast;
    const snap = buildLiveSnapshot(district, data);
    if (!fetchFn) {
      weatherCache.set(district.id, snap);
    }
    return snap;
  } catch {
    return buildFallbackSnapshot(district);
  }
}

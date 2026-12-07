import type { HourlyWindow, WeatherSnapshot } from '../domain/schema.js';
import { LruTtlCache } from './cache.js';

const weatherCache = new LruTtlCache<WeatherSnapshot>(32, 10 * 60_000);

export interface DistrictInfo {
  id: string;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  fallbackTempC: number;
  fallbackRainPct: number;
  fallbackWindKmh: number;
}

export const DISTRICTS: DistrictInfo[] = [
  {
    id: 'nadia',
    name: 'Nadia',
    state: 'West Bengal',
    latitude: 23.471,
    longitude: 88.5565,
    fallbackTempC: 33,
    fallbackRainPct: 68,
    fallbackWindKmh: 18,
  },
  {
    id: 'hooghly',
    name: 'Hooghly',
    state: 'West Bengal',
    latitude: 22.9089,
    longitude: 88.3967,
    fallbackTempC: 31,
    fallbackRainPct: 62,
    fallbackWindKmh: 16,
  },
  {
    id: 'ludhiana',
    name: 'Ludhiana',
    state: 'Punjab',
    latitude: 30.901,
    longitude: 75.8573,
    fallbackTempC: 29,
    fallbackRainPct: 15,
    fallbackWindKmh: 11,
  },
  {
    id: 'indore',
    name: 'Indore',
    state: 'Madhya Pradesh',
    latitude: 22.7196,
    longitude: 75.8577,
    fallbackTempC: 41,
    fallbackRainPct: 10,
    fallbackWindKmh: 14,
  },
  {
    id: 'nashik',
    name: 'Nashik',
    state: 'Maharashtra',
    latitude: 19.9975,
    longitude: 73.7898,
    fallbackTempC: 31,
    fallbackRainPct: 45,
    fallbackWindKmh: 22,
  },
  {
    id: 'varanasi',
    name: 'Varanasi',
    state: 'Uttar Pradesh',
    latitude: 25.3176,
    longitude: 82.9739,
    fallbackTempC: 34,
    fallbackRainPct: 25,
    fallbackWindKmh: 10,
  },
  {
    id: 'guntur',
    name: 'Guntur',
    state: 'Andhra Pradesh',
    latitude: 16.3067,
    longitude: 80.4365,
    fallbackTempC: 36,
    fallbackRainPct: 55,
    fallbackWindKmh: 19,
  },
  {
    id: 'rajkot',
    name: 'Rajkot',
    state: 'Gujarat',
    latitude: 22.3039,
    longitude: 70.8022,
    fallbackTempC: 42,
    fallbackRainPct: 8,
    fallbackWindKmh: 24,
  },
];

export function findDistrict(districtId: string): DistrictInfo {
  const found = DISTRICTS.find((d) => d.id === districtId.toLowerCase());
  return found ?? DISTRICTS[0]!;
}

function describeWeather(tempC: number, rainPct: number, windKmh: number): string {
  const parts: string[] = [];
  if (rainPct >= 60) parts.push('High rain probability');
  else if (rainPct >= 30) parts.push('Possible scattered showers');
  else parts.push('Dry conditions');

  if (windKmh >= 20) parts.push('strong wind');
  if (tempC >= 40) parts.push('extreme heatwave');
  return parts.join(', ');
}

function classifySprayWindow(
  tempC: number,
  rainPct: number,
  windKmh: number,
): HourlyWindow['status'] {
  if (rainPct >= 60 || windKmh >= 20 || tempC >= 40) return 'avoid';
  if (rainPct >= 30 || windKmh >= 14 || tempC >= 35) return 'caution';
  return 'safe';
}

function buildFallbackWindows(tempC: number, rainPct: number, windKmh: number): HourlyWindow[] {
  return [
    {
      timeLabel: 'Now',
      tempC,
      rainPct,
      windKmh,
      status: classifySprayWindow(tempC, rainPct, windKmh),
    },
    {
      timeLabel: '+3h',
      tempC: Math.max(15, tempC - 2),
      rainPct: Math.max(0, rainPct - 10),
      windKmh: Math.max(4, windKmh - 2),
      status: classifySprayWindow(
        Math.max(15, tempC - 2),
        Math.max(0, rainPct - 10),
        Math.max(4, windKmh - 2),
      ),
    },
    {
      timeLabel: '+6h',
      tempC: Math.max(14, tempC - 4),
      rainPct: Math.max(0, rainPct - 15),
      windKmh: Math.max(4, windKmh - 4),
      status: classifySprayWindow(
        Math.max(14, tempC - 4),
        Math.max(0, rainPct - 15),
        Math.max(4, windKmh - 4),
      ),
    },
    {
      timeLabel: '+9h',
      tempC: Math.max(14, tempC - 3),
      rainPct: Math.max(0, rainPct - 10),
      windKmh: Math.max(5, windKmh - 3),
      status: classifySprayWindow(
        Math.max(14, tempC - 3),
        Math.max(0, rainPct - 10),
        Math.max(5, windKmh - 3),
      ),
    },
  ];
}

export interface GeocodedLocation {
  id: string;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
}

export async function searchIndianLocations(
  query: string,
  fetchFn?: typeof fetch,
): Promise<GeocodedLocation[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  const doFetch = fetchFn ?? fetch;
  const url =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}` +
    `&count=6&language=en&format=json&countryCode=IN`;

  try {
    const res = await doFetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) throw new Error(`Open-Meteo Geocoding HTTP ${res.status}`);
    const data = (await res.json()) as {
      results?: Array<{
        id?: number;
        name?: string;
        admin1?: string;
        latitude?: number;
        longitude?: number;
      }>;
    };
    const results = (data.results ?? [])
      .filter(
        (r) =>
          typeof r.name === 'string' &&
          typeof r.latitude === 'number' &&
          typeof r.longitude === 'number',
      )
      .map((r) => ({
        id: `geo-${r.id ?? `${r.latitude?.toFixed(2)}-${r.longitude?.toFixed(2)}`}`,
        name: r.name as string,
        state: r.admin1 || 'India',
        latitude: r.latitude as number,
        longitude: r.longitude as number,
      }));
    if (results.length > 0) return results;
  } catch {
    // Fall back to local district filter when geocoding is unreachable
  }

  const qLower = clean.toLowerCase();
  return DISTRICTS.filter(
    (d) => d.name.toLowerCase().includes(qLower) || d.state.toLowerCase().includes(qLower),
  ).map((d) => ({
    id: d.id,
    name: d.name,
    state: d.state,
    latitude: d.latitude,
    longitude: d.longitude,
  }));
}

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
    params.districtId || `coords-${params.latitude.toFixed(2)}-${params.longitude.toFixed(2)}`;
  const point: DistrictInfo = {
    id: customId,
    name: params.name?.trim() || 'Custom Location',
    state: params.state?.trim() || 'India',
    latitude: params.latitude,
    longitude: params.longitude,
    fallbackTempC: 30,
    fallbackRainPct: 20,
    fallbackWindKmh: 12,
  };
  return fetchWeatherForPoint(point, fetchFn);
}

export async function fetchDistrictWeather(
  districtId: string,
  fetchFn?: typeof fetch,
): Promise<WeatherSnapshot> {
  const district = findDistrict(districtId);
  return fetchWeatherForPoint(district, fetchFn);
}

async function fetchWeatherForPoint(
  district: DistrictInfo,
  fetchFn?: typeof fetch,
): Promise<WeatherSnapshot> {
  if (!fetchFn) {
    const cached = weatherCache.get(district.id);
    if (cached) return cached;
  }

  const doFetch = fetchFn ?? fetch;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${district.latitude}&longitude=${district.longitude}` +
    `&current=temperature_2m,wind_speed_10m&hourly=temperature_2m,precipitation_probability,wind_speed_10m&forecast_days=1`;

  try {
    const res = await doFetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; wind_speed_10m?: number };
      hourly?: {
        time?: string[];
        temperature_2m?: number[];
        precipitation_probability?: number[];
        wind_speed_10m?: number[];
      };
    };

    const tempC = Math.round(data.current?.temperature_2m ?? district.fallbackTempC);
    const windKmh = Math.round(data.current?.wind_speed_10m ?? district.fallbackWindKmh);
    const probs = data.hourly?.precipitation_probability ?? [];
    const rainPct = probs.length > 0 ? Math.max(...probs.slice(0, 6)) : district.fallbackRainPct;

    const hourlyWindows: HourlyWindow[] = [0, 3, 6, 9].map((offset) => {
      const t = Math.round(data.hourly?.temperature_2m?.[offset] ?? tempC);
      const r = Math.round(probs[offset] ?? rainPct);
      const w = Math.round(data.hourly?.wind_speed_10m?.[offset] ?? windKmh);
      return {
        timeLabel: offset === 0 ? 'Now' : `+${offset}h`,
        tempC: t,
        rainPct: r,
        windKmh: w,
        status: classifySprayWindow(t, r, w),
      };
    });

    const snap: WeatherSnapshot = {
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
    if (!fetchFn) weatherCache.set(district.id, snap);
    return snap;
  } catch {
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
}

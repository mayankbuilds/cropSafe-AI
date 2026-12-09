import { AI_TIMEOUTS_MS } from '../domain/constants.js';
import { DISTRICTS } from '../domain/districts.js';

interface GeocodedLocation {
  id: string;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
}

function mapOpenMeteoResults(
  results: {
    id?: number;
    name?: string;
    admin1?: string;
    latitude?: number;
    longitude?: number;
  }[],
): GeocodedLocation[] {
  return results.flatMap((r) => {
    if (
      typeof r.name !== 'string' ||
      typeof r.latitude !== 'number' ||
      typeof r.longitude !== 'number'
    ) {
      return [];
    }
    return [
      {
        id: `geo-${r.id ?? `${r.latitude.toFixed(2)}-${r.longitude.toFixed(2)}`}`,
        name: r.name,
        state: r.admin1 ?? 'India',
        latitude: r.latitude,
        longitude: r.longitude,
      },
    ];
  });
}

/** Search Indian cities, towns, and villages via Open-Meteo Geocoding with offline fallback. */
export async function searchIndianLocations(
  query: string,
  fetchFn?: typeof fetch,
): Promise<GeocodedLocation[]> {
  const clean = query.trim();
  if (clean.length < 2) {
    return [];
  }

  const doFetch = fetchFn ?? fetch;
  const url =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}` +
    `&count=6&language=en&format=json&countryCode=IN`;

  try {
    const res = await doFetch(url, {
      signal: AbortSignal.timeout(AI_TIMEOUTS_MS.OPEN_METEO_GEOCODE),
    });
    if (!res.ok) {
      throw new Error(`Open-Meteo Geocoding HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      results?: {
        id?: number;
        name?: string;
        admin1?: string;
        latitude?: number;
        longitude?: number;
      }[];
    };
    const results = mapOpenMeteoResults(data.results ?? []);
    if (results.length > 0) {
      return results;
    }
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

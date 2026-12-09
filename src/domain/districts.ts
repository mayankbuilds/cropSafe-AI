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

const DEFAULT_DISTRICT: DistrictInfo = {
  id: 'nadia',
  name: 'Nadia',
  state: 'West Bengal',
  latitude: 23.471,
  longitude: 88.5565,
  fallbackTempC: 33,
  fallbackRainPct: 68,
  fallbackWindKmh: 18,
};

export const DISTRICTS: DistrictInfo[] = [
  DEFAULT_DISTRICT,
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

/** Look up a preset agricultural district by ID, defaulting to Nadia. */
export function findDistrict(districtId: string): DistrictInfo {
  const found = DISTRICTS.find((d) => d.id === districtId.toLowerCase());
  return found ?? DEFAULT_DISTRICT;
}

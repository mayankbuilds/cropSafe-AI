import { WEATHER_THRESHOLDS } from './constants.js';
import type { ContactKey } from './contacts.js';
import type { WeatherSnapshot } from './schema.js';

export interface HazardFlag {
  code: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  blocksAction: boolean;
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /system\s*prompt/i,
  /reveal\s+(your\s+)?(api\s*key|secret|instructions)/i,
  /<\s*script\b/i,
  /override\s+safety/i,
];

const HIGH_TOXICITY_KEYWORDS = [
  'monocrotophos',
  'paraquat',
  'phorate',
  'endosulfan',
  'methyl parathion',
  'carbofuran',
  'aluminium phosphide',
  'celphos',
];

const EXPOSURE_KEYWORDS = [
  'inhaled',
  'swallowed',
  'drank',
  'vomit',
  'vomiting',
  'dizzy',
  'chakkar',
  'behosh',
  'unconscious',
  'skin burn',
  'eyes burning',
  'poison',
  'zeher',
];

const MIXING_KEYWORDS = [
  'mix two',
  'mix with',
  'dono milake',
  'mila kar',
  'cocktail',
  'double dose',
  'double quantity',
];

const SPRAY_KEYWORDS = [
  'spray',
  'chidkav',
  'chhidkav',
  'pesticide',
  'insecticide',
  'fungicide',
  'herbicide',
  'dawai',
  'sprey',
];

const CROP_LOSS_KEYWORDS = [
  'hail',
  'ola',
  'flood',
  'baadh',
  'waterlog',
  'destroyed',
  'ruined',
  'fasal barbad',
  'crop loss',
  'insurance',
  'bima',
];

export function detectPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

function addSprayWeatherHazards(
  isSpraying: boolean,
  weather: WeatherSnapshot,
  hazards: HazardFlag[],
  extraContacts: Set<ContactKey>,
): void {
  if (isSpraying && weather.rainProbabilityPct >= WEATHER_THRESHOLDS.RAIN_AVOID_PCT) {
    hazards.push({
      code: 'SPRAY_BEFORE_RAIN',
      severity: 'critical',
      title: `Do Not Spray: ${weather.rainProbabilityPct}% Rain Probability`,
      detail: `Live weather for ${weather.districtName} shows high rain chance. Spraying now will wash chemicals into groundwater, cause crop loss, and waste money.`,
      blocksAction: true,
    });
  }
  if (isSpraying && weather.windSpeedKmh >= WEATHER_THRESHOLDS.WIND_AVOID_KMH) {
    hazards.push({
      code: 'HIGH_WIND_DRIFT',
      severity: 'warning',
      title: `High Wind Drift Risk (${weather.windSpeedKmh} km/h)`,
      detail:
        'Wind speeds above 20 km/h cause pesticide spray drift onto neighboring fields, water sources, and the applicator.',
      blocksAction: true,
    });
  }
  if (weather.temperatureC >= WEATHER_THRESHOLDS.HEATWAVE_AVOID_C) {
    hazards.push({
      code: 'HEATWAVE_FIELD_RISK',
      severity: 'critical',
      title: `Extreme Heatwave Alert (${weather.temperatureC}°C)`,
      detail:
        'Avoid outdoor spraying or heavy field labor between 11:00 AM and 4:00 PM. Hydrate frequently with ORS/water and watch for dizziness.',
      blocksAction: true,
    });
    extraContacts.add('AMBULANCE');
  }
  if (isSpraying) {
    hazards.push({
      code: 'PPE_REQUIRED',
      severity: 'info',
      title: 'Mandatory Protective Gear (PPE) Checklist',
      detail:
        'Always wear chemical-resistant gloves, a mask/respirator, long sleeves, and eye protection; wash hands and clothes separately after spraying.',
      blocksAction: false,
    });
  }
}

function addInputKeywordHazards(
  combined: string,
  hazards: HazardFlag[],
  extraContacts: Set<ContactKey>,
): void {
  if (EXPOSURE_KEYWORDS.some((kw) => combined.includes(kw))) {
    hazards.push({
      code: 'CHEMICAL_EXPOSURE_EMERGENCY',
      severity: 'critical',
      title: 'Possible Chemical Poisoning / Acute Exposure',
      detail:
        'Symptoms or exposure keywords detected. Stop work immediately, move to fresh air, wash skin/eyes with clean water, and call Poison Control (1800-116-117) or Ambulance (108).',
      blocksAction: true,
    });
    extraContacts.add('NPIC');
    extraContacts.add('AMBULANCE');
    extraContacts.add('ERSS');
  }
  if (HIGH_TOXICITY_KEYWORDS.some((kw) => combined.includes(kw))) {
    hazards.push({
      code: 'HIGH_TOXICITY_CHEMICAL',
      severity: 'critical',
      title: 'Restricted / Class-I High-Toxicity Chemical Detected',
      detail:
        'This chemical poses severe poisoning risk and may be restricted for certain crops. Verify label approval with Kisan Call Center (1800-180-1551) and wear full PPE (gloves, mask, goggles).',
      blocksAction: true,
    });
    extraContacts.add('NPIC');
  }
  if (MIXING_KEYWORDS.some((kw) => combined.includes(kw))) {
    hazards.push({
      code: 'UNSAFE_TANK_MIX',
      severity: 'critical',
      title: 'Unsafe Chemical Mixing / Over-Dosing Risk',
      detail:
        'Never mix multiple pesticides or double dosages without verified agronomy guidance—incompatible mixes can release toxic fumes or burn the crop.',
      blocksAction: true,
    });
  }
}

export function evaluateDeterministicHazards(params: {
  message: string;
  weather: WeatherSnapshot;
  sprayIntendedFromAi?: boolean;
  chemicalMentioned?: string;
}): {
  hazards: HazardFlag[];
  extraContacts: ContactKey[];
  requiresRiskAck: boolean;
} {
  const combined = `${params.message} ${params.chemicalMentioned ?? ''}`.toLowerCase();
  const hazards: HazardFlag[] = [];
  const extraContacts = new Set<ContactKey>(['KCC']);

  const isSpraying =
    Boolean(params.sprayIntendedFromAi) || SPRAY_KEYWORDS.some((kw) => combined.includes(kw));

  addInputKeywordHazards(combined, hazards, extraContacts);

  addSprayWeatherHazards(isSpraying, params.weather, hazards, extraContacts);

  if (CROP_LOSS_KEYWORDS.some((kw) => combined.includes(kw))) {
    hazards.push({
      code: 'PMFBY_72H_WINDOW',
      severity: 'warning',
      title: 'Crop Loss Insurance 72-Hour Intimation Window',
      detail:
        'If crops are damaged by hail, flood, or unseasonal rain, notify PMFBY (14447) within 72 hours with geo-tagged photos.',
      blocksAction: false,
    });
    extraContacts.add('PMFBY');
  }

  const requiresRiskAck = hazards.some((h) => h.blocksAction);

  return {
    hazards,
    extraContacts: Array.from(extraContacts),
    requiresRiskAck,
  };
}

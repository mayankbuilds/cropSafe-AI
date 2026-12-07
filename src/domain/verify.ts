import { createHash, randomUUID } from 'node:crypto';
import {
  redactUnverifiedPhones,
  resolveVerifiedContacts,
  type ContactKey,
  type VerifiedContact,
} from './contacts.js';
import { evaluateDeterministicHazards, type HazardFlag } from './rules.js';
import type { GeminiExtraction, Language, WeatherSnapshot } from './schema.js';

export interface VerifiedFact {
  claim: string;
  evidenceQuote: string;
  status: 'grounded' | 'weather_verified' | 'unverified';
}

export interface ActionCard {
  id: string;
  createdAt: string;
  language: Language;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  cropOrContext: string;
  summary: string;
  translations: {
    en: { summary: string; steps: string[] };
    hi: { summary: string; steps: string[] };
    bn: { summary: string; steps: string[] };
  };
  steps: string[];
  facts: VerifiedFact[];
  hazards: HazardFlag[];
  contacts: VerifiedContact[];
  weather: WeatherSnapshot;
  requiresRiskAck: boolean;
  riskAcknowledged: boolean;
  auditHash: string;
  groundingScorePct: number;
  smsText: string;
  icsEvent: string;
  mode: 'gemini' | 'offline_fallback';
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isQuoteGrounded(quote: string, sourceText: string): boolean {
  const normQuote = normalizeText(quote);
  if (normQuote.length < 4) return false;
  const normSource = normalizeText(sourceText);
  if (normSource.includes(normQuote)) return true;

  // Fallback token-overlap check (>= 75% of quote words appear in source)
  const qTokens = normQuote.split(' ').filter((w) => w.length > 2);
  if (qTokens.length === 0) return false;
  const sourceSet = new Set(normSource.split(' '));
  const matched = qTokens.filter((t) => sourceSet.has(t)).length;
  return matched / qTokens.length >= 0.75;
}

function verifyExtractedFacts(
  extraction: GeminiExtraction,
  sourceMessage: string,
  weather: WeatherSnapshot,
): { facts: VerifiedFact[]; groundingScorePct: number } {
  const weatherFactText = `${weather.districtName} ${weather.temperatureC}C ${weather.rainProbabilityPct}% rain ${weather.windSpeedKmh} km/h ${weather.weatherSummary}`;
  const facts: VerifiedFact[] = extraction.facts.map((f) => {
    const claim = redactUnverifiedPhones(f.claim);
    if (isQuoteGrounded(f.evidenceQuote, sourceMessage)) {
      return { claim, evidenceQuote: f.evidenceQuote, status: 'grounded' };
    }
    if (isQuoteGrounded(f.evidenceQuote, weatherFactText)) {
      return { claim, evidenceQuote: f.evidenceQuote, status: 'weather_verified' };
    }
    return { claim, evidenceQuote: f.evidenceQuote, status: 'unverified' };
  });

  facts.unshift({
    claim: `Live weather (${weather.districtName}): ${weather.temperatureC}°C, ${weather.rainProbabilityPct}% rain chance, ${weather.windSpeedKmh} km/h wind.`,
    evidenceQuote: weather.weatherSummary,
    status: 'weather_verified',
  });

  const groundedCount = facts.filter((f) => f.status !== 'unverified').length;
  const groundingScorePct =
    facts.length > 0 ? Math.round((groundedCount / facts.length) * 100) : 100;
  return { facts, groundingScorePct };
}

function buildSanitizedTranslations(extraction: GeminiExtraction) {
  return {
    en: {
      summary: redactUnverifiedPhones(extraction.summaryEn),
      steps: extraction.stepsEn.map(redactUnverifiedPhones),
    },
    hi: {
      summary: redactUnverifiedPhones(extraction.summaryHi),
      steps: extraction.stepsHi.map(redactUnverifiedPhones),
    },
    bn: {
      summary: redactUnverifiedPhones(extraction.summaryBn),
      steps: extraction.stepsBn.map(redactUnverifiedPhones),
    },
  };
}

export function buildVerifiedActionCard(params: {
  extraction: GeminiExtraction;
  sourceMessage: string;
  weather: WeatherSnapshot;
  language: Language;
  mode: 'gemini' | 'offline_fallback';
  acknowledgeRisk?: boolean;
}): ActionCard {
  const ruleEval = evaluateDeterministicHazards({
    message: params.sourceMessage,
    weather: params.weather,
    sprayIntendedFromAi: params.extraction.sprayIntended,
    chemicalMentioned: params.extraction.chemicalMentioned,
  });

  const combinedContactKeys: ContactKey[] = [
    ...params.extraction.recommendedContactKeys,
    ...ruleEval.extraContacts,
  ];
  const contacts = resolveVerifiedContacts(combinedContactKeys);
  const { facts: verifiedFacts, groundingScorePct } = verifyExtractedFacts(
    params.extraction,
    params.sourceMessage,
    params.weather,
  );
  const translations = buildSanitizedTranslations(params.extraction);

  // Escalate severity if deterministic critical hazard triggered
  const hasCriticalHazard = ruleEval.hazards.some((h) => h.severity === 'critical');
  const finalSeverity = hasCriticalHazard ? 'critical' : params.extraction.severity;

  const activeTranslation = translations[params.language];
  const riskAcknowledged = !ruleEval.requiresRiskAck || Boolean(params.acknowledgeRisk);

  const auditPayload = JSON.stringify({
    district: params.weather.districtId,
    sourceHash: createHash('sha256').update(params.sourceMessage).digest('hex'),
    hazards: ruleEval.hazards.map((h) => h.code),
    severity: finalSeverity,
    contacts: contacts.map((c) => c.number),
  });
  const auditHash = createHash('sha256').update(auditPayload).digest('hex');

  const topHelpline = contacts[0]
    ? `${contacts[0].name}: ${contacts[0].number}`
    : 'KCC: 1800-180-1551';
  const smsText = `[CropSafe AI ${finalSeverity.toUpperCase()}] ${params.weather.districtName}: ${activeTranslation.summary.slice(0, 120)} | Helpline: ${topHelpline}`;

  const icsEvent = buildIcsReminder({
    title: `CropSafe AI Check: ${params.extraction.cropOrContext}`,
    description: `${activeTranslation.summary}\\nHelpline: ${topHelpline}`,
    location: `${params.weather.districtName}, ${params.weather.state}`,
  });

  return {
    id: `fs_${randomUUID().slice(0, 12)}`,
    createdAt: new Date().toISOString(),
    language: params.language,
    severity: finalSeverity,
    cropOrContext: params.extraction.cropOrContext,
    summary: activeTranslation.summary,
    translations,
    steps: activeTranslation.steps,
    facts: verifiedFacts,
    hazards: ruleEval.hazards,
    contacts,
    weather: params.weather,
    requiresRiskAck: ruleEval.requiresRiskAck,
    riskAcknowledged,
    auditHash,
    groundingScorePct,
    smsText,
    icsEvent,
    mode: params.mode,
  };
}

function buildIcsReminder(params: {
  title: string;
  description: string;
  location: string;
}): string {
  const start = new Date(Date.now() + 2 * 3600_000);
  const end = new Date(start.getTime() + 1800_000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CropSafe AI//AgriSafety//EN',
    'BEGIN:VEVENT',
    `UID:${randomUUID()}@cropsafe-ai`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${params.title}`,
    `DESCRIPTION:${params.description}`,
    `LOCATION:${params.location}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

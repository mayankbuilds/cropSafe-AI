import { createHash, randomUUID } from 'node:crypto';
import { SCHEMA_LIMITS, VERIFY_CONFIG } from './constants.js';
import {
  redactUnverifiedPhones,
  resolveVerifiedContacts,
  type VerifiedContact,
} from './contacts.js';
import { evaluateDeterministicHazards, type HazardFlag } from './rules.js';
import type { GeminiExtraction, Language, WeatherSnapshot } from './schema.js';

interface VerifiedFact {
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
  if (normQuote.length < VERIFY_CONFIG.MIN_QUOTE_CHARS) {
    return false;
  }
  const normSource = normalizeText(sourceText);
  if (normSource.includes(normQuote)) {
    return true;
  }

  // Fallback token-overlap check (>= 75% of quote words appear in source)
  const qTokens = normQuote.split(' ').filter((w) => w.length > 2);
  if (qTokens.length === 0) {
    return false;
  }
  const sourceSet = new Set(normSource.split(' '));
  const matched = qTokens.filter((t) => sourceSet.has(t)).length;
  return matched / qTokens.length >= VERIFY_CONFIG.TOKEN_MATCH_RATIO;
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
    facts.length > 0
      ? Math.round((groundedCount / facts.length) * SCHEMA_LIMITS.MAX_PCT)
      : SCHEMA_LIMITS.MAX_PCT;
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

function buildAuditHash(params: {
  districtId: string;
  sourceMessage: string;
  hazards: HazardFlag[];
  contacts: VerifiedContact[];
  severity: string;
}): string {
  const payload = JSON.stringify({
    district: params.districtId,
    sourceHash: createHash('sha256').update(params.sourceMessage).digest('hex'),
    hazards: params.hazards.map((h) => h.code),
    severity: params.severity,
    contacts: params.contacts.map((c) => c.number),
  });
  return createHash('sha256').update(payload).digest('hex');
}

function buildShareArtifacts(params: {
  contacts: ActionCard['contacts'];
  severity: ActionCard['severity'];
  weather: WeatherSnapshot;
  summary: string;
  cropOrContext: string;
}): { smsText: string; icsEvent: string } {
  const topHelpline = params.contacts[0]
    ? `${params.contacts[0].name}: ${params.contacts[0].number}`
    : 'KCC: 1800-180-1551';
  const smsText = `[CropSafe AI ${params.severity.toUpperCase()}] ${params.weather.districtName}: ${params.summary.slice(0, VERIFY_CONFIG.SMS_MAX_CHARS)} | Helpline: ${topHelpline}`;
  const icsEvent = buildIcsReminder({
    title: `CropSafe AI Check: ${params.cropOrContext}`,
    description: `${params.summary}\\nHelpline: ${topHelpline}`,
    location: `${params.weather.districtName}, ${params.weather.state}`,
  });
  return { smsText, icsEvent };
}

interface BuildCardParams {
  extraction: GeminiExtraction;
  sourceMessage: string;
  weather: WeatherSnapshot;
  language: Language;
  mode: 'gemini' | 'offline_fallback';
  acknowledgeRisk?: boolean;
}

function buildVerifiedMetadata(
  params: BuildCardParams,
  contacts: ActionCard['contacts'],
  hazards: HazardFlag[],
  severity: ActionCard['severity'],
  summary: string,
) {
  const share = buildShareArtifacts({
    contacts,
    severity,
    weather: params.weather,
    summary,
    cropOrContext: params.extraction.cropOrContext,
  });
  const auditHash = buildAuditHash({
    districtId: params.weather.districtId,
    sourceMessage: params.sourceMessage,
    hazards,
    contacts,
    severity,
  });
  return { ...share, auditHash };
}

export function buildVerifiedActionCard(params: BuildCardParams): ActionCard {
  const { extraction, sourceMessage, weather, language, mode, acknowledgeRisk } = params;
  const ruleEval = evaluateDeterministicHazards({
    message: sourceMessage,
    weather,
    sprayIntendedFromAi: extraction.sprayIntended,
    chemicalMentioned: extraction.chemicalMentioned,
  });
  const contacts = resolveVerifiedContacts([
    ...extraction.recommendedContactKeys,
    ...ruleEval.extraContacts,
  ]);
  const { facts, groundingScorePct } = verifyExtractedFacts(extraction, sourceMessage, weather);
  const translations = buildSanitizedTranslations(extraction);
  const finalSeverity: ActionCard['severity'] = ruleEval.hazards.some(
    (h) => h.severity === 'critical',
  )
    ? 'critical'
    : extraction.severity;
  const active = translations[language];
  const meta = buildVerifiedMetadata(
    params,
    contacts,
    ruleEval.hazards,
    finalSeverity,
    active.summary,
  );

  return {
    id: `fs_${randomUUID().slice(0, VERIFY_CONFIG.CARD_ID_SLICE)}`,
    createdAt: new Date().toISOString(),
    language,
    severity: finalSeverity,
    cropOrContext: extraction.cropOrContext,
    summary: active.summary,
    translations,
    steps: active.steps,
    facts,
    hazards: ruleEval.hazards,
    contacts,
    weather,
    requiresRiskAck: ruleEval.requiresRiskAck,
    riskAcknowledged: !ruleEval.requiresRiskAck || Boolean(acknowledgeRisk),
    auditHash: meta.auditHash,
    groundingScorePct,
    smsText: meta.smsText,
    icsEvent: meta.icsEvent,
    mode,
  };
}

function buildIcsReminder(params: {
  title: string;
  description: string;
  location: string;
}): string {
  const start = new Date(Date.now() + VERIFY_CONFIG.ICS_DELAY_MS);
  const end = new Date(start.getTime() + VERIFY_CONFIG.ICS_DURATION_MS);
  const fmt = (d: Date) => `${d.toISOString().replace(/[-:]/g, '').split('.')[0] ?? ''}Z`;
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

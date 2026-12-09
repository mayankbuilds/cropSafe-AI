import { describe, expect, it } from 'vitest';
import { buildVerifiedActionCard, isQuoteGrounded } from '../../src/domain/verify.js';
import type { GeminiExtraction, WeatherSnapshot } from '../../src/domain/schema.js';

const sampleWeather: WeatherSnapshot = {
  districtId: 'nadia',
  districtName: 'Nadia',
  state: 'West Bengal',
  latitude: 23.471,
  longitude: 88.5565,
  temperatureC: 34,
  rainProbabilityPct: 75,
  windSpeedKmh: 12,
  weatherSummary: 'Heavy rain showers expected',
  source: 'open-meteo',
  fetchedAt: '2026-12-06T00:00:00.000Z',
};

const sampleExtraction: GeminiExtraction = {
  severity: 'high',
  cropOrContext: 'Paddy blast / spray timing',
  summaryEn: 'Postpone spraying due to high rain probability. Call 9999999999 for help.',
  summaryHi: 'तेज़ बारिश की संभावना के कारण छिड़काव रोकें।',
  summaryBn: 'বৃষ্টির সম্ভাবনার কারণে স্প্রে করা বন্ধ রাখুন।',
  stepsEn: ['Wait for dry weather window', 'Contact Kisan Call Center'],
  stepsHi: ['सूखे मौसम की प्रतीक्षा करें'],
  stepsBn: ['শুকনো আবহাওয়ার জন্য অপেক্ষা করুন'],
  facts: [
    { claim: 'Leaves show brown spots', evidenceQuote: 'brown spots on paddy leaves' },
    { claim: 'Invented claim', evidenceQuote: 'completely fabricated quote' },
  ],
  recommendedContactKeys: ['KCC'],
  sprayIntended: true,
};

describe('verify & ActionCard builder', () => {
  it('grounds verbatim quotes and marks ungrounded claims', () => {
    expect(
      isQuoteGrounded('brown spots on paddy leaves', 'There are brown spots on paddy leaves today'),
    ).toBe(true);

    const card = buildVerifiedActionCard({
      extraction: sampleExtraction,
      sourceMessage: 'There are brown spots on paddy leaves, can I spray today?',
      weather: sampleWeather,
      language: 'en',
      mode: 'offline_fallback',
    });

    expect(card.requiresRiskAck).toBe(true);
    expect(card.riskAcknowledged).toBe(false);
    expect(card.severity).toBe('critical');
    expect(card.summary).not.toContain('9999999999');
    expect(card.auditHash).toMatch(/^[a-f0-9]{64}$/);
    expect(card.facts.some((f) => f.status === 'grounded')).toBe(true);
    expect(card.facts.some((f) => f.status === 'unverified')).toBe(true);
    expect(card.icsEvent).toContain('BEGIN:VCALENDAR');
  });

  it('handles quote edge cases, token overlap, weather_verified facts, and acked cards', () => {
    expect(isQuoteGrounded('ab', 'ab cd ef')).toBe(false);
    expect(isQuoteGrounded('...', 'some text')).toBe(false);
    expect(
      isQuoteGrounded(
        'yellow blast spots paddy',
        'I observed yellow blast spots across the paddy field',
      ),
    ).toBe(true);
    expect(isQuoteGrounded('completely unrelated tokens', 'rice field sunny')).toBe(false);

    const card = buildVerifiedActionCard({
      extraction: {
        ...sampleExtraction,
        severity: 'low',
        sprayIntended: false,
        facts: [{ claim: 'Weather checked', evidenceQuote: 'Heavy rain showers expected' }],
      },
      sourceMessage: 'General paddy crop check',
      weather: { ...sampleWeather, rainProbabilityPct: 10, windSpeedKmh: 6 },
      language: 'hi',
      mode: 'gemini',
      acknowledgeRisk: true,
    });
    expect(card.severity).toBe('low');
    expect(card.riskAcknowledged).toBe(true);
    expect(card.facts.some((f) => f.status === 'weather_verified')).toBe(true);
  });
});

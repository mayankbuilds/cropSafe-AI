import { describe, expect, it, vi } from 'vitest';
import type { WeatherSnapshot } from '../../src/domain/schema.js';
import {
  answerFollowUpQuestion,
  buildOfflineExtraction,
  extractStructuredGuidance,
} from '../../src/services/gemini.js';

const mockGenerateContent = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    models: {
      generateContent: mockGenerateContent,
    },
  })),
}));

const wetWeather: WeatherSnapshot = {
  districtId: 'nadia',
  districtName: 'Nadia',
  state: 'West Bengal',
  latitude: 23.471,
  longitude: 88.5565,
  temperatureC: 30,
  rainProbabilityPct: 80,
  windSpeedKmh: 22,
  weatherSummary: 'High rain probability, strong wind',
  source: 'open-meteo',
  fetchedAt: '2026-12-06T00:00:00.000Z',
};

describe('gemini & offline extraction service', () => {
  it('handles exposure, rain-blocked spray, crop loss, and general queries offline', async () => {
    const exp = buildOfflineExtraction('Worker inhaled spray and is vomiting', wetWeather);
    expect(exp.severity).toBe('critical');
    expect(exp.recommendedContactKeys).toContain('NPIC');

    const spray = buildOfflineExtraction('Should I spray pesticide on rice today?', wetWeather);
    expect(spray.severity).toBe('high');
    expect(spray.sprayIntended).toBe(true);

    const loss = buildOfflineExtraction('Hailstorm caused crop loss in mustard', wetWeather);
    expect(loss.recommendedContactKeys).toContain('PMFBY');

    const res = await extractStructuredGuidance({
      message: 'Yellowing leaves on wheat crop',
      weather: wetWeather,
      apiKey: '',
    });
    expect(res.mode).toBe('offline_fallback');
    expect(res.extraction.stepsHi.length).toBeGreaterThan(0);
    expect(res.extraction.stepsBn.length).toBeGreaterThan(0);
  });

  it('uses Gemini structured JSON response when API key is valid', async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        severity: 'high',
        cropOrContext: 'Wheat Rust',
        summaryEn: 'Apply safe recommended fungicide after rain clears.',
        summaryHi: 'बारिश रुकने के बाद सुरक्षित फफूंदनाशी का उपयोग करें।',
        summaryBn: 'বৃষ্টি থামার পর নিরাপদ ছত্রাকনাশক ব্যবহার করুন।',
        stepsEn: ['Verify label with KCC 1800-180-1551'],
        stepsHi: ['1800-180-1551 पर लेबल की पुष्टि करें'],
        stepsBn: ['1800-180-1551 নম্বরে যাচাই করুন'],
        facts: [{ claim: 'Rust spots reported', evidenceQuote: 'rust spots on wheat' }],
        recommendedContactKeys: ['KCC'],
        sprayIntended: true,
      }),
    });

    const res = await extractStructuredGuidance({
      message: 'I see orange rust spots on wheat leaves',
      cropHint: 'Wheat',
      weather: wetWeather,
      apiKey: 'AIzaSyFakeTestKeyForUnitTests123',
      attachments: [
        {
          name: 'leaf.png',
          mimeType: 'image/png',
          base64Data: 'data:image/png;base64,iVBORw0KGgo=',
        },
      ],
    });
    expect(res.mode).toBe('gemini');
    expect(res.extraction.cropOrContext).toBe('Wheat Rust');
  });

  it('falls back to offline extraction after bounded retries if Gemini fails', async () => {
    mockGenerateContent.mockRejectedValue(new Error('API quota exceeded'));
    const res = await extractStructuredGuidance({
      message: 'Hailstorm destroyed mustard crop',
      weather: wetWeather,
      apiKey: 'AIzaSyFakeTestKeyForUnitTests123',
    });
    expect(res.mode).toBe('offline_fallback');
    expect(res.extraction.recommendedContactKeys).toContain('PMFBY');
  });

  it('recovers when Gemini succeeds on the second attempt and rejects empty/invalid JSON', async () => {
    mockGenerateContent.mockReset();
    mockGenerateContent.mockRejectedValueOnce(new Error('Transient 503')).mockResolvedValueOnce({
      text: JSON.stringify({
        severity: 'moderate',
        cropOrContext: 'Mustard Aphids',
        summaryEn: 'Inspect undersides of leaves and consult KCC before spraying.',
        summaryHi: 'पत्ती के निचले हिस्से की जांच करें।',
        summaryBn: 'পাতার নিচের অংশ পরীক্ষা করুন।',
        stepsEn: ['Check aphid density', 'Avoid spraying in high wind'],
        stepsHi: ['माहू की जांच करें'],
        stepsBn: ['জাবপোকা পরীক্ষা করুন'],
        facts: [],
        recommendedContactKeys: ['KCC'],
        sprayIntended: false,
      }),
    });

    const recovered = await extractStructuredGuidance({
      message: 'Aphids on mustard',
      weather: wetWeather,
      apiKey: 'AIzaSyFakeTestKeyForUnitTests123',
    });
    expect(recovered.mode).toBe('gemini');
    expect(recovered.extraction.cropOrContext).toBe('Mustard Aphids');

    mockGenerateContent.mockResolvedValue({ text: '' });
    const emptyRes = await extractStructuredGuidance({
      message: 'Aphids on mustard',
      weather: wetWeather,
      apiKey: 'AIzaSyFakeTestKeyForUnitTests123',
    });
    expect(emptyRes.mode).toBe('offline_fallback');
  });

  it('answers follow-up questions via Gemini with phone redaction and offline fallback', async () => {
    mockGenerateContent.mockReset();
    mockGenerateContent.mockResolvedValueOnce({
      text: 'Wear gloves and mask. Never call 9999999999; call 1800-180-1551.',
    });

    const live = await answerFollowUpQuestion({
      question: 'What PPE should I wear?',
      language: 'en',
      weather: wetWeather,
      contextSummary: 'Paddy blast spray check',
      apiKey: 'AIzaSyFakeTestKeyForUnitTests123',
    });
    expect(live.mode).toBe('gemini');
    expect(live.reply).not.toContain('9999999999');
    expect(live.reply).toContain('1800-180-1551');

    mockGenerateContent.mockResolvedValueOnce({ text: '   ' });
    const emptyFallback = await answerFollowUpQuestion({
      question: 'Can I use neem oil instead?',
      language: 'hi',
      weather: wetWeather,
      apiKey: 'AIzaSyFakeTestKeyForUnitTests123',
    });
    expect(emptyFallback.mode).toBe('offline_fallback');
    expect(emptyFallback.reply.length).toBeGreaterThan(10);

    const offlineBn = await answerFollowUpQuestion({
      question: 'When is safe spray time?',
      language: 'bn',
      weather: wetWeather,
      apiKey: '',
    });
    expect(offlineBn.mode).toBe('offline_fallback');
    expect(offlineBn.reply.length).toBeGreaterThan(10);
  });
});

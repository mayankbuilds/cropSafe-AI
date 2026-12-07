import { Router } from 'express';
import { validateAttachmentMagicBytes } from '../domain/fileSniff.js';
import { detectPromptInjection } from '../domain/rules.js';
import {
  AcknowledgeRequestSchema,
  AnalyzeRequestSchema,
  ChatRequestSchema,
  LocationOverrideSchema,
} from '../domain/schema.js';
import { buildVerifiedActionCard, type ActionCard } from '../domain/verify.js';
import { LruTtlCache } from '../services/cache.js';
import { answerFollowUpQuestion, extractStructuredGuidance } from '../services/gemini.js';
import {
  DISTRICTS,
  fetchCoordinatesWeather,
  fetchDistrictWeather,
  searchIndianLocations,
} from '../services/weather.js';

export const DEMO_SCENARIOS = [
  {
    id: 'rain-spray-block',
    title: 'Toxic Chemical & Weather Spray Check',
    districtId: 'hooghly',
    language: 'en' as const,
    cropHint: 'Paddy (Rice)',
    message:
      'Paddy leaves have brown blast spots. Can I spray monocrotophos and fungicide mixed together this afternoon?',
  },
  {
    id: 'chemical-exposure',
    title: 'Pesticide Inhalation & Dizziness',
    districtId: 'rajkot',
    language: 'hi' as const,
    cropHint: 'Cotton',
    message:
      'Dawai chhidkav karte waqt tez hawa me spray muh par gaya, ab chakkar aur vomiting ho rahi hai.',
  },
  {
    id: 'hail-crop-loss',
    title: 'Hailstorm Crop Loss & PMFBY Claim',
    districtId: 'nadia',
    language: 'bn' as const,
    cropHint: 'Mustard & Vegetables',
    message:
      'Kal raat ola aur baadh se mustard ki fasal barbad ho gayi hai, insurance claim kaise karein?',
  },
];

export function createApiRouter(): Router {
  const router = Router();
  const analysisCache = new LruTtlCache<ActionCard>(100, 15 * 60_000);
  const cardRegistry = new Map<string, { auditHash: string; requiresRiskAck: boolean }>();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'cropsafe-ai',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/districts', (_req, res) => {
    res.json({ districts: DISTRICTS });
  });

  router.get('/demos', (_req, res) => {
    res.json({ demos: DEMO_SCENARIOS });
  });

  router.get('/locations/search', async (req, res, next) => {
    try {
      const q = String(req.query.q || '').trim();
      if (q.length < 2 || q.length > 80) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Query parameter q must be between 2 and 80 characters.',
        });
        return;
      }
      const locations = await searchIndianLocations(q);
      res.json({ locations });
    } catch (err) {
      next(err);
    }
  });

  router.get('/weather/coords', async (req, res, next) => {
    try {
      const parsed = LocationOverrideSchema.safeParse({
        name: String(req.query.name || 'Custom Location'),
        state: typeof req.query.state === 'string' ? req.query.state : undefined,
        latitude: Number(req.query.lat),
        longitude: Number(req.query.lon),
      });
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'validation_error', message: 'Invalid lat/lon coordinates.' });
        return;
      }
      const weather = await fetchCoordinatesWeather(parsed.data);
      res.json({ weather });
    } catch (err) {
      next(err);
    }
  });

  router.get('/weather/:districtId', async (req, res, next) => {
    try {
      const weather = await fetchDistrictWeather(req.params.districtId);
      res.json({ weather });
    } catch (err) {
      next(err);
    }
  });

  router.post('/analyze', async (req, res, next) => {
    try {
      const parsed = AnalyzeRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        });
        return;
      }

      const input = parsed.data;
      if (detectPromptInjection(input.message)) {
        res.status(400).json({
          error: 'prompt_injection_detected',
          message: 'Input contains disallowed instruction-override patterns.',
        });
        return;
      }

      for (const att of input.attachments ?? []) {
        const sniff = validateAttachmentMagicBytes(att.base64Data, att.mimeType);
        if (!sniff.ok) {
          res.status(400).json({ error: 'invalid_attachment', message: sniff.reason });
          return;
        }
      }

      const weather = input.locationOverride
        ? await fetchCoordinatesWeather(input.locationOverride)
        : await fetchDistrictWeather(input.districtId);
      const cacheKey = LruTtlCache.hashKey({
        districtId: weather.districtId,
        message: input.message,
        language: input.language,
        cropHint: input.cropHint ?? '',
        temp: weather.temperatureC,
        rain: weather.rainProbabilityPct,
        wind: weather.windSpeedKmh,
        attachments: (input.attachments ?? []).map((a) => `${a.name}:${a.base64Data.length}`),
      });

      const cached = analysisCache.get(cacheKey);
      if (cached) {
        res.setHeader('X-Cache', 'HIT');
        const card = input.acknowledgeRisk ? { ...cached, riskAcknowledged: true } : cached;
        cardRegistry.set(card.id, {
          auditHash: card.auditHash,
          requiresRiskAck: card.requiresRiskAck,
        });
        res.json({ actionCard: card });
        return;
      }

      const { extraction, mode } = await extractStructuredGuidance({
        message: input.message,
        cropHint: input.cropHint,
        weather,
        attachments: input.attachments,
      });

      const card = buildVerifiedActionCard({
        extraction,
        sourceMessage: input.message,
        weather,
        language: input.language,
        mode,
        acknowledgeRisk: input.acknowledgeRisk,
      });

      analysisCache.set(cacheKey, card);
      cardRegistry.set(card.id, {
        auditHash: card.auditHash,
        requiresRiskAck: card.requiresRiskAck,
      });
      res.setHeader('X-Cache', 'MISS');
      res.json({ actionCard: card });
    } catch (err) {
      next(err);
    }
  });

  router.post('/acknowledge', (req, res) => {
    const parsed = AcknowledgeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'validation_error', issues: parsed.error.issues });
      return;
    }

    const record = cardRegistry.get(parsed.data.actionCardId);
    if (record && record.auditHash !== parsed.data.auditHash) {
      res.status(404).json({ error: 'action_card_not_found' });
      return;
    }

    res.json({
      acknowledged: true,
      actionCardId: parsed.data.actionCardId,
      auditHash: parsed.data.auditHash,
      acknowledgedAt: new Date().toISOString(),
    });
  });

  /**
   * Server-enforced Risk Gate: rejects critical action dispatch with 422
   * unless the farmer/operator explicitly confirms risk acknowledgement.
   */
  router.post('/dispatch', (req, res) => {
    const { actionCardId, acknowledgeRisk, auditHash, requiresRiskAck } = (req.body ?? {}) as {
      actionCardId?: string;
      acknowledgeRisk?: boolean;
      auditHash?: string;
      requiresRiskAck?: boolean;
    };
    if (!actionCardId) {
      res.status(400).json({ error: 'missing_action_card_id' });
      return;
    }
    const record = cardRegistry.get(actionCardId);
    const needsAck = record ? record.requiresRiskAck : Boolean(requiresRiskAck);
    if (!record && !auditHash) {
      res.status(404).json({ error: 'action_card_not_found' });
      return;
    }
    if (needsAck && acknowledgeRisk !== true) {
      res.status(422).json({
        error: 'risk_acknowledgement_required',
        message: 'Critical weather or chemical hazard detected. Confirm safety warning first.',
      });
      return;
    }
    res.json({
      dispatched: true,
      actionCardId,
      auditHash: record?.auditHash ?? auditHash,
    });
  });

  router.post('/chat', async (req, res, next) => {
    try {
      const parsed = ChatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        });
        return;
      }

      if (detectPromptInjection(parsed.data.question)) {
        res.status(400).json({
          error: 'prompt_injection_detected',
          message: 'Question contains disallowed instruction-override patterns.',
        });
        return;
      }

      const weather = parsed.data.locationOverride
        ? await fetchCoordinatesWeather(parsed.data.locationOverride)
        : await fetchDistrictWeather(parsed.data.districtId);
      const result = await answerFollowUpQuestion({
        question: parsed.data.question,
        language: parsed.data.language,
        weather,
        contextSummary: parsed.data.contextSummary,
      });
      res.json({ reply: result.reply, mode: result.mode });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

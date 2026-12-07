import { Router, type NextFunction, type Request, type Response } from 'express';
import { DEMO_SCENARIOS } from '../domain/demos.js';
import { validateAttachmentMagicBytes } from '../domain/fileSniff.js';
import { detectPromptInjection } from '../domain/rules.js';
import {
  AcknowledgeRequestSchema,
  AnalyzeRequestSchema,
  ChatRequestSchema,
  type AnalyzeRequest,
} from '../domain/schema.js';
import { buildVerifiedActionCard, type ActionCard } from '../domain/verify.js';
import { LruTtlCache } from '../services/cache.js';
import { answerFollowUpQuestion, extractStructuredGuidance } from '../services/gemini.js';
import { DISTRICTS, fetchCoordinatesWeather, fetchDistrictWeather } from '../services/weather.js';
import { handleCoordsWeather, handleLocationSearch } from './locationRoutes.js';

export { DEMO_SCENARIOS };

interface CardRecord {
  auditHash: string;
  requiresRiskAck: boolean;
}

function validateAnalyzeAttachments(input: AnalyzeRequest, res: Response): boolean {
  for (const att of input.attachments ?? []) {
    const sniff = validateAttachmentMagicBytes(att.base64Data, att.mimeType);
    if (!sniff.ok) {
      res.status(400).json({ error: 'invalid_attachment', message: sniff.reason });
      return false;
    }
  }
  return true;
}

function buildAnalyzeCacheKey(
  input: AnalyzeRequest,
  weather: {
    districtId: string;
    temperatureC: number;
    rainProbabilityPct: number;
    windSpeedKmh: number;
  },
): string {
  return LruTtlCache.hashKey({
    districtId: weather.districtId,
    message: input.message,
    language: input.language,
    cropHint: input.cropHint ?? '',
    temp: weather.temperatureC,
    rain: weather.rainProbabilityPct,
    wind: weather.windSpeedKmh,
    attachments: (input.attachments ?? []).map((a) => `${a.name}:${a.base64Data.length}`),
  });
}

async function handleAnalyze(
  req: Request,
  res: Response,
  next: NextFunction,
  analysisCache: LruTtlCache<ActionCard>,
  cardRegistry: Map<string, CardRecord>,
): Promise<void> {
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
    if (!validateAnalyzeAttachments(input, res)) return;

    const weather = input.locationOverride
      ? await fetchCoordinatesWeather(input.locationOverride)
      : await fetchDistrictWeather(input.districtId);
    const cacheKey = buildAnalyzeCacheKey(input, weather);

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
    cardRegistry.set(card.id, { auditHash: card.auditHash, requiresRiskAck: card.requiresRiskAck });
    res.setHeader('X-Cache', 'MISS');
    res.json({ actionCard: card });
  } catch (err) {
    next(err);
  }
}

function handleAcknowledge(
  req: Request,
  res: Response,
  cardRegistry: Map<string, CardRecord>,
): void {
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
}

function handleDispatch(req: Request, res: Response, cardRegistry: Map<string, CardRecord>): void {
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
  res.json({ dispatched: true, actionCardId, auditHash: record?.auditHash ?? auditHash });
}

async function handleChat(req: Request, res: Response, next: NextFunction): Promise<void> {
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
}

/** Build the Express API router for CropSafe AI triage, weather, and chat endpoints. */
export function createApiRouter(): Router {
  const router = Router();
  const analysisCache = new LruTtlCache<ActionCard>(64, 10 * 60_000);
  const cardRegistry = new Map<string, CardRecord>();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'cropsafe-ai',
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.length > 10,
      ),
      timestamp: new Date().toISOString(),
    });
  });
  router.get('/districts', (_req, res) => res.json({ districts: DISTRICTS }));
  router.get('/demos', (_req, res) => res.json({ demos: DEMO_SCENARIOS }));
  router.get('/locations/search', handleLocationSearch);
  router.get('/weather/coords', handleCoordsWeather);
  router.get('/weather/:districtId', async (req, res, next) => {
    try {
      res.json({ weather: await fetchDistrictWeather(req.params.districtId) });
    } catch (err) {
      next(err);
    }
  });
  router.post('/analyze', (req, res, next) =>
    handleAnalyze(req, res, next, analysisCache, cardRegistry),
  );
  router.post('/acknowledge', (req, res) => handleAcknowledge(req, res, cardRegistry));
  router.post('/dispatch', (req, res) => handleDispatch(req, res, cardRegistry));
  router.post('/chat', handleChat);

  return router;
}

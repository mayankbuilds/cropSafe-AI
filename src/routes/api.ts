import { Router, type NextFunction, type Request, type Response } from 'express';
import { CACHE_CONFIG, HTTP_STATUS, SCHEMA_LIMITS } from '../domain/constants.js';
import { DEMO_SCENARIOS } from '../domain/demos.js';
import { validateAttachmentMagicBytes } from '../domain/fileSniff.js';
import { detectPromptInjection } from '../domain/rules.js';
import { AnalyzeRequestSchema, ChatRequestSchema, type AnalyzeRequest } from '../domain/schema.js';
import { buildVerifiedActionCard, type ActionCard } from '../domain/verify.js';
import { LruTtlCache } from '../services/cache.js';
import { answerFollowUpQuestion, extractStructuredGuidance } from '../services/gemini.js';
import { DISTRICTS, fetchCoordinatesWeather, fetchDistrictWeather } from '../services/weather.js';
import { handleAcknowledge, handleDispatch, type CardRecord } from './actionRoutes.js';
import { handleCoordsWeather, handleLocationSearch } from './locationRoutes.js';

export { DEMO_SCENARIOS };

function validateAnalyzeAttachments(input: AnalyzeRequest, res: Response): boolean {
  for (const att of input.attachments ?? []) {
    const sniff = validateAttachmentMagicBytes(att.base64Data, att.mimeType);
    if (!sniff.ok) {
      res
        .status(HTTP_STATUS.BAD_REQUEST)
        .json({ error: 'invalid_attachment', message: sniff.reason });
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

async function computeAndCacheCard(
  input: AnalyzeRequest,
  weather: Awaited<ReturnType<typeof fetchDistrictWeather>>,
  cacheKey: string,
  analysisCache: LruTtlCache<ActionCard>,
  cardRegistry: Map<string, CardRecord>,
): Promise<ActionCard> {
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
  return card;
}

function parseAnalyzeInput(req: Request, res: Response): AnalyzeRequest | null {
  const parsed = AnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(HTTP_STATUS.BAD_REQUEST).json({
      error: 'validation_error',
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return null;
  }
  if (detectPromptInjection(parsed.data.message)) {
    res.status(HTTP_STATUS.BAD_REQUEST).json({
      error: 'prompt_injection_detected',
      message: 'Input contains disallowed instruction-override patterns.',
    });
    return null;
  }
  return validateAnalyzeAttachments(parsed.data, res) ? parsed.data : null;
}

async function handleAnalyze(
  req: Request,
  res: Response,
  next: NextFunction,
  analysisCache: LruTtlCache<ActionCard>,
  cardRegistry: Map<string, CardRecord>,
): Promise<void> {
  try {
    const input = parseAnalyzeInput(req, res);
    if (!input) {
      return;
    }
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

    const card = await computeAndCacheCard(input, weather, cacheKey, analysisCache, cardRegistry);
    res.setHeader('X-Cache', 'MISS');
    res.json({ actionCard: card });
  } catch (err) {
    next(err);
  }
}

async function handleChat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = ChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({
        error: 'validation_error',
        issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
      return;
    }
    if (detectPromptInjection(parsed.data.question)) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({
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
  const analysisCache = new LruTtlCache<ActionCard>(
    CACHE_CONFIG.ANALYSIS_MAX_ENTRIES,
    CACHE_CONFIG.ANALYSIS_TTL_MS,
  );
  const cardRegistry = new Map<string, CardRecord>();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'cropsafe-ai',
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY.length > SCHEMA_LIMITS.MAX_HISTORY_SLICE,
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
  router.post('/analyze', (req, res, next) => {
    void handleAnalyze(req, res, next, analysisCache, cardRegistry);
  });
  router.post('/acknowledge', (req, res) => {
    handleAcknowledge(req, res, cardRegistry);
  });
  router.post('/dispatch', (req, res) => {
    handleDispatch(req, res, cardRegistry);
  });
  router.post('/chat', handleChat);

  return router;
}

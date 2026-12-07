import { z } from 'zod';

export const LanguageSchema = z.enum(['en', 'hi', 'bn']);
export type Language = z.infer<typeof LanguageSchema>;

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/wav',
] as const;

export const AllowedMimeSchema = z.enum(ALLOWED_MIME_TYPES);
export type AllowedMimeType = z.infer<typeof AllowedMimeSchema>;

export const AttachmentSchema = z
  .object({
    name: z.string().min(1).max(120),
    mimeType: AllowedMimeSchema,
    base64Data: z.string().min(8).max(7_000_000),
  })
  .strict();

export type AttachmentInput = z.infer<typeof AttachmentSchema>;

export const LocationOverrideSchema = z
  .object({
    name: z.string().min(1).max(80),
    state: z.string().max(60).optional(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .strict();

export type LocationOverride = z.infer<typeof LocationOverrideSchema>;

export const AnalyzeRequestSchema = z
  .object({
    districtId: z.string().min(2).max(60),
    message: z.string().min(3).max(4000),
    language: LanguageSchema.default('en'),
    cropHint: z.string().max(80).optional(),
    attachments: z.array(AttachmentSchema).max(4).optional(),
    acknowledgeRisk: z.boolean().optional(),
    locationOverride: LocationOverrideSchema.optional(),
  })
  .strict();

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const AcknowledgeRequestSchema = z
  .object({
    actionCardId: z.string().min(8).max(80),
    auditHash: z.string().regex(/^[a-f0-9]{64}$/),
    acknowledgedBy: z.string().min(1).max(80).default('farmer-user'),
  })
  .strict();

export type AcknowledgeRequest = z.infer<typeof AcknowledgeRequestSchema>;

export const ChatRequestSchema = z
  .object({
    districtId: z.string().min(2).max(60),
    question: z.string().min(3).max(1000),
    language: LanguageSchema.default('en'),
    contextSummary: z.string().max(800).optional(),
    locationOverride: LocationOverrideSchema.optional(),
  })
  .strict();

export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const HourlyWindowSchema = z
  .object({
    timeLabel: z.string(),
    tempC: z.number(),
    rainPct: z.number().min(0).max(100),
    windKmh: z.number().min(0),
    status: z.enum(['safe', 'caution', 'avoid']),
  })
  .strict();

export type HourlyWindow = z.infer<typeof HourlyWindowSchema>;

export const WeatherSnapshotSchema = z
  .object({
    districtId: z.string(),
    districtName: z.string(),
    state: z.string(),
    latitude: z.number(),
    longitude: z.number(),
    temperatureC: z.number(),
    rainProbabilityPct: z.number().min(0).max(100),
    windSpeedKmh: z.number().min(0),
    weatherSummary: z.string(),
    hourlyWindows: z.array(HourlyWindowSchema).optional(),
    source: z.enum(['open-meteo', 'offline_fallback']),
    fetchedAt: z.string(),
  })
  .strict();

export type WeatherSnapshot = z.infer<typeof WeatherSnapshotSchema>;

export const GeminiExtractionSchema = z
  .object({
    severity: z.enum(['low', 'moderate', 'high', 'critical']),
    cropOrContext: z.string().min(1).max(120),
    summaryEn: z.string().min(5).max(600),
    summaryHi: z.string().min(5).max(800),
    summaryBn: z.string().min(5).max(800),
    stepsEn: z.array(z.string().min(3).max(300)).min(1).max(6),
    stepsHi: z.array(z.string().min(3).max(400)).min(1).max(6),
    stepsBn: z.array(z.string().min(3).max(400)).min(1).max(6),
    facts: z
      .array(
        z
          .object({
            claim: z.string().min(3).max(300),
            evidenceQuote: z.string().max(300),
          })
          .strict(),
      )
      .max(8),
    recommendedContactKeys: z
      .array(z.enum(['KCC', 'PMFBY', 'NPIC', 'ERSS', 'AMBULANCE']))
      .min(1)
      .max(5),
    sprayIntended: z.boolean(),
    chemicalMentioned: z.string().max(120).optional(),
  })
  .strict();

export type GeminiExtraction = z.infer<typeof GeminiExtractionSchema>;

import { z } from 'zod';
import { SCHEMA_LIMITS } from './constants.js';

const LanguageSchema = z.enum(['en', 'hi', 'bn']);
export type Language = z.infer<typeof LanguageSchema>;

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/wav',
] as const;

const AllowedMimeSchema = z.enum(ALLOWED_MIME_TYPES);
export type AllowedMimeType = z.infer<typeof AllowedMimeSchema>;

const AttachmentSchema = z
  .object({
    name: z.string().min(1).max(SCHEMA_LIMITS.MAX_FILE_NAME_CHARS),
    mimeType: AllowedMimeSchema,
    base64Data: z.string().min(SCHEMA_LIMITS.MIN_BASE64_CHARS).max(SCHEMA_LIMITS.MAX_BASE64_CHARS),
  })
  .strict();

export type AttachmentInput = z.infer<typeof AttachmentSchema>;

export const LocationOverrideSchema = z
  .object({
    name: z.string().min(1).max(SCHEMA_LIMITS.MAX_LOCATION_NAME_CHARS),
    state: z.string().max(SCHEMA_LIMITS.MAX_DISTRICT_ID_CHARS).optional(),
    latitude: z.number().min(SCHEMA_LIMITS.MIN_LAT).max(SCHEMA_LIMITS.MAX_LAT),
    longitude: z.number().min(SCHEMA_LIMITS.MIN_LON).max(SCHEMA_LIMITS.MAX_LON),
  })
  .strict();

export type LocationOverride = z.infer<typeof LocationOverrideSchema>;

export const AnalyzeRequestSchema = z
  .object({
    districtId: z.string().min(2).max(SCHEMA_LIMITS.MAX_DISTRICT_ID_CHARS),
    message: z.string().min(SCHEMA_LIMITS.MIN_MESSAGE_CHARS).max(SCHEMA_LIMITS.MAX_MESSAGE_CHARS),
    language: LanguageSchema.default('en'),
    cropHint: z.string().max(SCHEMA_LIMITS.MAX_CROP_HINT_CHARS).optional(),
    attachments: z.array(AttachmentSchema).max(SCHEMA_LIMITS.MAX_ATTACHMENTS).optional(),
    acknowledgeRisk: z.boolean().optional(),
    locationOverride: LocationOverrideSchema.optional(),
  })
  .strict();

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const AcknowledgeRequestSchema = z
  .object({
    actionCardId: z
      .string()
      .min(SCHEMA_LIMITS.MIN_AUDIT_HASH_CHARS)
      .max(SCHEMA_LIMITS.MAX_AUDIT_HASH_CHARS),
    auditHash: z.string().regex(/^[a-f0-9]{64}$/),
    acknowledgedBy: z
      .string()
      .min(1)
      .max(SCHEMA_LIMITS.MAX_LOCATION_NAME_CHARS)
      .default('farmer-user'),
  })
  .strict();

export type AcknowledgeRequest = z.infer<typeof AcknowledgeRequestSchema>;

export const ChatRequestSchema = z
  .object({
    districtId: z.string().min(2).max(SCHEMA_LIMITS.MAX_DISTRICT_ID_CHARS),
    question: z.string().min(SCHEMA_LIMITS.MIN_MESSAGE_CHARS).max(SCHEMA_LIMITS.MAX_CHAT_CHARS),
    language: LanguageSchema.default('en'),
    contextSummary: z.string().max(SCHEMA_LIMITS.MAX_CONTEXT_CHARS).optional(),
    locationOverride: LocationOverrideSchema.optional(),
  })
  .strict();

export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export interface HourlyWindow {
  timeLabel: string;
  tempC: number;
  rainPct: number;
  windKmh: number;
  status: 'safe' | 'caution' | 'avoid';
}

export interface WeatherSnapshot {
  districtId: string;
  districtName: string;
  state: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  rainProbabilityPct: number;
  windSpeedKmh: number;
  weatherSummary: string;
  hourlyWindows?: HourlyWindow[];
  source: 'open-meteo' | 'offline_fallback';
  fetchedAt: string;
}

export const GeminiExtractionSchema = z
  .object({
    severity: z.enum(['low', 'moderate', 'high', 'critical']),
    cropOrContext: z.string().min(1).max(SCHEMA_LIMITS.MAX_FILE_NAME_CHARS),
    summaryEn: z
      .string()
      .min(SCHEMA_LIMITS.MIN_SUMMARY_CHARS)
      .max(SCHEMA_LIMITS.MAX_SUMMARY_EN_CHARS),
    summaryHi: z.string().min(SCHEMA_LIMITS.MIN_SUMMARY_CHARS).max(SCHEMA_LIMITS.MAX_CONTEXT_CHARS),
    summaryBn: z.string().min(SCHEMA_LIMITS.MIN_SUMMARY_CHARS).max(SCHEMA_LIMITS.MAX_CONTEXT_CHARS),
    stepsEn: z
      .array(z.string().min(SCHEMA_LIMITS.MIN_MESSAGE_CHARS).max(SCHEMA_LIMITS.MAX_STEP_EN_CHARS))
      .min(1)
      .max(SCHEMA_LIMITS.MAX_STEPS),
    stepsHi: z
      .array(
        z.string().min(SCHEMA_LIMITS.MIN_MESSAGE_CHARS).max(SCHEMA_LIMITS.MAX_STEP_LOCAL_CHARS),
      )
      .min(1)
      .max(SCHEMA_LIMITS.MAX_STEPS),
    stepsBn: z
      .array(
        z.string().min(SCHEMA_LIMITS.MIN_MESSAGE_CHARS).max(SCHEMA_LIMITS.MAX_STEP_LOCAL_CHARS),
      )
      .min(1)
      .max(SCHEMA_LIMITS.MAX_STEPS),
    facts: z
      .array(
        z
          .object({
            claim: z
              .string()
              .min(SCHEMA_LIMITS.MIN_MESSAGE_CHARS)
              .max(SCHEMA_LIMITS.MAX_STEP_EN_CHARS),
            evidenceQuote: z.string().max(SCHEMA_LIMITS.MAX_STEP_EN_CHARS),
          })
          .strict(),
      )
      .max(SCHEMA_LIMITS.MAX_FACTS),
    recommendedContactKeys: z
      .array(z.enum(['KCC', 'PMFBY', 'NPIC', 'ERSS', 'AMBULANCE']))
      .min(1)
      .max(SCHEMA_LIMITS.MAX_CONTACTS),
    sprayIntended: z.boolean(),
    chemicalMentioned: z.string().max(SCHEMA_LIMITS.MAX_FILE_NAME_CHARS).optional(),
  })
  .strict();

export type GeminiExtraction = z.infer<typeof GeminiExtractionSchema>;

# Technical Requirements Document (TRD) — CropSafe AI

## 1. Architecture

Single-service Node.js 22 + TypeScript (`strict: true`) + Express 5 server serving both `/api/*` endpoints and static vanilla ESM UI (`public/`) for zero-overhead Cloud Run deployment (`PORT=8080`).

## 2. Core Data Flow

1. **Weather Enrichment (`src/services/weather.ts`):** Fetches live current + 9-hour forecast from Open-Meteo (`api.open-meteo.com`) with 10-minute `LruTtlCache` and deterministic district fallback.
2. **Multimodal Extraction (`src/services/gemini.ts`):** Calls `gemini-3.5-flash-lite` via `@google/genai` with structured JSON output and bounded 12s timeout + 1 retry, falling back seamlessly to deterministic agronomy rules when `GEMINI_API_KEY` is absent or unavailable.
3. **Verification & Risk Gate (`src/domain/rules.ts`, `src/domain/verify.ts`):** Enforces verbatim quote grounding, phone redaction, rain/wind/heatwave/toxicity hazard rules, `SHA-256` audit hashing, and `422` risk-acknowledgment gating on `/api/dispatch`.

## 3. Quality Gates

- TypeScript `strict: true` & `noUncheckedIndexedAccess: true`
- ESLint + Prettier formatting checks
- Vitest coverage thresholds: `>= 90%` lines/functions/statements, `>= 80%` branches
- `axe-core` WCAG 2.2 AA `0` violations

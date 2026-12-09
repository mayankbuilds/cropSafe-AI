# Security Policy — CropSafe AI

## Supported Security Controls

CropSafe AI implements defense-in-depth across intake, AI processing, verification, and HTTP delivery:

1. **Strict HTTP Security Headers (`helmet`):**
   - `Content-Security-Policy`: `default-src 'self'`, `script-src 'self'`, `style-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`.
   - No inline scripts or styles in `public/` HTML.
2. **Input & Attachment Validation:**
   - All JSON payloads validated with `zod` `.strict()` schemas (`src/domain/schema.ts`).
   - File uploads verified by **magic bytes** (`src/domain/fileSniff.ts`) against an explicit MIME allow-list (`JPEG`, `PNG`, `WEBP`, `PDF`, `WEBM`, `OGG`, `MP3`, `WAV`) and a `5 MB` cap.
3. **Prompt-Injection & Output Guardrails:**
   - Untrusted farmer text is wrapped in `<FARMER_INPUT>` delimiters and screened by `detectPromptInjection` (`src/domain/rules.ts`).
   - AI never supplies phone numbers; all helplines resolve exclusively from `VERIFIED_CONTACTS` (`src/domain/contacts.ts`), and unverified 6+ digit phone strings are redacted.
   - Client rendering uses `textContent` only (zero `innerHTML` with model or user strings).
4. **Server-Enforced Risk Gate & Rate Limiting:**
   - `POST /api/dispatch` returns `422 risk_acknowledgement_required` on critical hazards until explicitly acknowledged.
   - `app.set('trust proxy', 1)` ensures `express-rate-limit` uses the proxy-verified client IP on `/api/*` (preventing `X-Forwarded-For` spoofing).
5. **Secret Hygiene:**
   - `GEMINI_API_KEY` is read exclusively server-side via environment variables and never exposed to the browser.

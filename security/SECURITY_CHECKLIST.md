# Security Checklist — CropSafe AI

- [x] Strict `helmet` Content Security Policy (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`)
- [x] Zero inline `<script>` or `style=""` attributes in HTML templates
- [x] Per-IP sliding-window rate limiting on `/api/*` (`express-rate-limit`)
- [x] Strict `zod` `.strict()` validation on all JSON request bodies
- [x] Magic-byte file signature sniffing (`JPEG`, `PNG`, `WEBP`, `PDF`, `WEBM`, `OGG`, `WAV`, `MP3`) + `5 MB` cap
- [x] `<FARMER_INPUT>` prompt-injection delimiters + heuristic pre-filter (`400`)
- [x] Unverified phone number redaction + hardcoded `VERIFIED_CONTACTS` directory
- [x] Server-enforced `422 risk_acknowledgement_required` gate on critical hazards
- [x] Non-root `node` user in multi-stage `Dockerfile`
- [x] `0` production vulnerabilities verified via `npm audit --omit=dev`

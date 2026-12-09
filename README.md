# CropSafe AI — Rural Weather, Crop-Hazard & Pesticide-Safety Bridge

**Built for `[Sample] Societal Benefit` — PromptWars x Hoollow 1.0**
**Live Deployment:** `https://cropsafe-ai-taupe.vercel.app`

> **"Messy farm reality in. Verified, life-saving action out."**

CropSafe AI is a Gemini-powered societal-benefit bridge that converts unstructured rural inputs — crop leaf or pesticide bottle photos, PDFs, regional voice notes, and Hinglish/Hindi/Bengali text — alongside **live Open-Meteo district weather** into a **structured, verified, tri-lingual Action Card**.

---

## 1. Problem & Societal Impact

Farmers and rural households routinely face three high-stakes decisions with fragmented information:

1. **Unreadable Chemical Labels & Toxic Mixing:** Dense English pesticide labels lead to accidental poisoning, missing protective gear (PPE), and spraying right before heavy rain.
2. **Unverified Crop/Pest Advice:** Photos of diseased leaves or panicked voice notes often receive unsafe guesswork.
3. **Extreme Weather Risks:** Sudden rain, high winds, and heatwaves cause chemical runoff, crop ruin, and heatstroke.

CropSafe AI bridges this gap by combining **multimodal Gemini extraction** with **deterministic safety rules**, **verbatim quote grounding**, **live weather checks**, and **verified Indian helplines**.

---

## 2. Architecture & Workflow

```mermaid
flowchart LR
  Input["Farmer Input (Text / Voice / Photo / PDF)"] --> Valid["Zod Strict + Magic-Byte Sniffing"]
  Valid --> Cache{"SHA-256 LRU Cache"}
  Cache -->|Miss| Weather["Live Open-Meteo Weather API"]
  Weather --> AI["Gemini Multimodal / Offline Fallback"]
  AI --> Verify["Quote Grounding + Deterministic Safety Rules"]
  Verify --> Gate["422 Risk Gate + SHA-256 Audit Hash"]
  Gate --> Card["Tri-Lingual Action Card (EN / HI / BN + TTS + .ics)"]
  Cache -->|Hit| Card
```

### Core Engineering Pillars

- **Problem Alignment:** Supports text, browser voice notes, photos, and PDFs alongside live weather, outputting verified Action Cards with one-click demo scenarios.
- **Code Quality:** Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`), modular separation (`src/domain/`, `src/services/`, `src/routes/`, `src/middleware/`), Zod `.strict()` schemas, ESLint + Prettier.
- **Security:** `helmet` strict CSP (`frame-ancestors 'none'`), per-IP rate limiting, magic-byte upload verification (`src/domain/fileSniff.ts`), prompt-injection filtering, unverified phone redaction, server-enforced `422` Risk Gate, and [SECURITY.md](SECURITY.md) / [security/](security/).
- **Efficiency & Resilience:** SHA-256 LRU TTL cache (`X-Cache: HIT`), **100% deterministic offline fallback** (works with zero `GEMINI_API_KEY` and zero external DB), and multi-stage `Dockerfile` for Google Cloud Run.
- **Testing:** Automated Vitest unit, Supertest API integration, `jsdom` + `axe-core` accessibility, and Playwright E2E + live multi-viewport `axe-core` browser tests (`87` Vitest + `4` Playwright E2E tests, `97.84%` line coverage) with GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)).
- **Accessibility:** Full tri-lingual UI & audio (**English**, **हिन्दी**, **বাংলা**), dedicated AI Agronomy Assistant tab, Web Speech API Read-Aloud, `A`/`+A` font toggle, semantic HTML landmarks, and `0` `axe-core` WCAG 2.2 AA violations.

---

## 3. Verified Indian Helplines (Hardcoded Directory)

AI never invents phone numbers. All contacts resolve exclusively from `src/domain/contacts.ts`:

- **Kisan Call Center (KCC):** `1800-180-1551` (Govt. of India, 22 languages, 6 AM – 10 PM)
- **PMFBY Crop Insurance (KRPH):** `14447` (72-hour crop loss intimation)
- **National Poisons Information Centre (AIIMS):** `1800-116-117` (24×7 Toll-Free)
- **Emergency Medical Ambulance:** `108` · **National Emergency (ERSS):** `112`

---

## 4. Quick Start & Local Verification

```bash
npm install
cp .env.example .env   # Optional: add GEMINI_API_KEY (offline fallback works without it)
npm run verify         # Runs format:check, lint, typecheck, test:coverage, and build
npm start              # Starts server on http://localhost:8080
```

## 5. Deployment (Vercel Serverless & Google Cloud Run)

- **Vercel (Live):** Configured via [vercel.json](vercel.json) and [api/index.ts](api/index.ts) for Node.js serverless execution with static assets served from `public/`.
- **Google Cloud Run:** Containerized via [Dockerfile](Dockerfile) (`PORT=8080`):

```bash
gcloud run deploy cropsafe-ai \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --min-instances=0
```

## 6. Assumptions

- **Weather:** Live weather is fetched from Open-Meteo (`api.open-meteo.com`, no key required); if unreachable, the server uses deterministic district fallback metrics marked `source: "offline_fallback"`.
- **Advisory Scope:** CropSafe AI provides safety triage and verified helpline routing; farmers are directed to KCC (`1800-180-1551`) or NPIC (`1800-116-117`) for final chemical dosage confirmation.

# Code Quality Standards

All quality standards in CropSafe AI are enforced automatically in `npm run verify`:

| Standard                                                                                           | Enforcement                                |
| :------------------------------------------------------------------------------------------------- | :----------------------------------------- |
| TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`            | `tsconfig.json`, `npm run typecheck`       |
| Zero ESLint warnings (`@typescript-eslint/no-explicit-any`, `eqeqeq`)                              | `eslint . --max-warnings 0`                |
| File & function size caps (`max-lines <= 250`, `max-lines-per-function <= 70`, `complexity <= 14`) | `eslint.config.mjs`                        |
| Consistent formatting across TS, JS, CSS, HTML, Markdown                                           | `prettier --check .`                       |
| `90%+` line/statement/function coverage + WCAG 2.2 AA `axe-core` + Playwright E2E                  | `vitest run --coverage`, `playwright test` |

## Modular Architecture

- **Domain (`src/domain/`):** Pure schemas (`schema.ts`), deterministic hazard rules (`rules.ts`), magic-byte sniffing (`fileSniff.ts`), hardcoded Indian helplines (`contacts.ts`), district presets (`districts.ts`), demo fixtures (`demos.ts`), and quote-grounding verification (`verify.ts`).
- **Services (`src/services/`):** Gemini multimodal client (`gemini.ts`), deterministic tri-lingual offline fallback (`offlineFallback.ts`), Open-Meteo weather & geocoding (`weather.ts`), and SHA-256 LRU cache (`cache.ts`).
- **Routes & Middleware (`src/routes/`, `src/middleware/`):** Thin Express handlers (`api.ts`) and Helmet CSP / rate-limiting (`security.ts`).
- **Client ES Modules (`public/js/`):** Modular browser scripts (`app.js`, `card.js`, `location.js`, `media.js`, `i18n.js`, `home.js`) with zero inline styles or scripts.

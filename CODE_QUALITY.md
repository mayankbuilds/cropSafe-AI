# Code Quality Standards

All quality standards in CropSafe AI are enforced automatically in `npm run verify`:

| Standard                                                                                                                               | Enforcement                                           |
| :------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------- |
| TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`                                                | `tsconfig.json`, `npm run typecheck`                  |
| Strict JSDoc type checking on all client ES modules (`checkJs: true`, `strict: true`)                                                  | `tsconfig.frontend.json`, `npm run typecheck`         |
| ESLint `strictTypeChecked` + `stylisticTypeChecked` (`src/` & `tests/`), zero warnings, `no-console`                                   | `eslint . --max-warnings 0` (`eslint.config.mjs`)     |
| File & function caps (`max-lines <= 250`, `max-lines-per-function <= 50`, `complexity <= 8`, `max-statements <= 20`, `max-depth <= 3`) | `eslint.config.mjs`                                   |
| Named constants (`no-magic-numbers`), `curly: all`, `switch-exhaustiveness-check`                                                      | `src/domain/constants.ts`, `eslint.config.mjs`        |
| Zero unused exports across `src/`                                                                                                      | `npm run check:exports` (`scripts/check-exports.mjs`) |
| Centralized domain/security/cache/timeout constants                                                                                    | `src/domain/constants.ts`                             |
| Consistent formatting across TS, JS, CSS, HTML, Markdown                                                                               | `prettier --check .`                                  |
| `90%+` line/statement/function coverage + WCAG 2.2 AA `axe-core` + Playwright E2E                                                      | `vitest run --coverage`, `playwright test`            |

## Modular Architecture

- **Domain (`src/domain/`):** Centralized constants (`constants.ts`), pure schemas (`schema.ts`), deterministic hazard rules (`rules.ts`), magic-byte sniffing (`fileSniff.ts`), hardcoded Indian helplines (`contacts.ts`), district presets (`districts.ts`), demo fixtures (`demos.ts`), and quote-grounding verification (`verify.ts`).
- **Services (`src/services/`):** Gemini multimodal client (`gemini.ts`), deterministic tri-lingual offline fallback (`offlineFallback.ts`), Open-Meteo weather (`weather.ts`) & geocoding (`geocoding.ts`), and SHA-256 LRU cache (`cache.ts`).
- **Routes & Middleware (`src/routes/`, `src/middleware/`):** Thin Express handlers (`api.ts`, `actionRoutes.ts`, `locationRoutes.ts`) and Helmet CSP / rate-limiting (`security.ts`).
- **Client ES Modules (`public/js/`):** Modular, JSDoc type-checked browser scripts (`app.js`, `card.js`, `cardChat.js`, `history.js`, `location.js`, `media.js`, `i18n.js`, `home.js`, `types.js`) with zero inline styles or scripts.

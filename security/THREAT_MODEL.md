# Threat Model — CropSafe AI

| Threat                                   | Impact                                                 | Mitigation                                                                                                     |
| :--------------------------------------- | :----------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| **Prompt Injection via Farmer Text**     | Model ignores safety constraints or leaks instructions | `<FARMER_INPUT>` XML delimiters + `detectPromptInjection` pre-filter (`400`) + deterministic post-verification |
| **AI Hallucinated Helpline / Dosage**    | Farmer dials wrong number during poisoning/emergency   | `VERIFIED_CONTACTS` allow-list + `redactUnverifiedPhones` + verbatim quote grounding                           |
| **Spoofed Malicious File Upload**        | Executable/HTML uploaded disguised as `.jpg`           | Magic-byte inspection (`src/domain/fileSniff.ts`) + `5 MB` limit + `4` file cap                                |
| **Unsafe Action During Rain / Toxicity** | Chemical runoff, poisoning, or heatstroke              | Deterministic rules (`src/domain/rules.ts`) + server-enforced `422` Risk Gate                                  |
| **API Abuse / Quota Exhaustion**         | DoS or Gemini billing spike                            | `express-rate-limit` on `/api/*` + SHA-256 LRU TTL cache (`src/services/cache.ts`)                             |
| **XSS / Clickjacking**                   | Script injection in browser                            | `helmet` strict CSP (`script-src 'self'`, `frame-ancestors 'none'`) + `textContent`-only DOM rendering         |

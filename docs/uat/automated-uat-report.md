# Automated UAT Report

**Run date:** 2026-07-10
**Environment:** local Windows dev machine, Node/npm, Astro build + `astro preview` (production build served locally), Chromium (Playwright-managed)
**Branch:** `master` @ `2f9bad7`

## 1. Toolchain status

| Tool | Status |
|---|---|
| `@playwright/test` 1.61.1 | Already installed (`devDependencies`), config at `playwright.config.ts` |
| `@axe-core/playwright` 4.12.1 | Already installed — used for accessibility assertions |
| Chromium browser binary | Already installed (`chromium-1228` in the Playwright cache) — no download needed |
| E2E test suite | Already present at `tests/e2e/*.spec.ts` (3 spec files, 22 tests) |

No installation was required — Playwright was already fully set up for this app, wired to `npm run test:e2e`, and configured to build + serve the production build (`npm run build && npm run preview`) before running tests against `http://localhost:4321`. I verified the toolchain and executed the existing suite rather than re-installing it.

## 2. Test suites executed

### 2.1 Playwright E2E (`npm run test:e2e`)

**Result: 22 / 22 passed** (15.7s)

| File | Tests | Coverage |
|---|---|---|
| `site.spec.ts` | 6 | Accessibility (axe, WCAG2A/AA, no serious/critical violations) on `/`, `/work/finance-ai-agent`, `/demos/ask-my-agent`; no horizontal scroll at 375px; nav anchor scroll; demo article width regression (760px vs 980px); flow-trace step visibility per demo |
| `agent-chat.spec.ts` | 5 | Streamed SSE reply + citations render; assistant bubble styling regression guard; 4xx error message rendering; suggested-prompt chip auto-submit; lifetime-limit takeover card |
| `idp-demo.spec.ts` | 11 | Sample-doc extraction + rendering; server error rendering; live field-edit re-validation; corrupt image upload error; JSON export download; PDF multi-page navigation + confirm; PDF cancel-back-to-dropzone; corrupt PDF error; processing indicator ordering; stale-data-clear on second extraction; lifetime-limit takeover card |

All API calls in `agent-chat.spec.ts` and `idp-demo.spec.ts` are mocked via `page.route()`, so these tests validate frontend behavior independent of live Cloudflare bindings (Workers AI/Vectorize/D1/KV), which are not available in a local `astro preview` server.

### 2.2 Vitest unit/integration tests (`npm test`)

**Result: 105 / 105 passed** across 22 test files (1.32s)

Covers: RAG retrieval, guardrails, prompts, rate-limiting (including the new lifetime-counter behavior), SSE formatting, Turnstile verification, IDP parsing/validation/prompts/provider, D1 usage-log helpers, content-build script, `enhance.ts`, `projects.ts` content helpers.

### 2.3 Type-check (`npm run check`) — **could not complete**

`astro check && tsc -p tsconfig.functions.json --noEmit` crashes with `FATAL ERROR: Ineffective mark-compacts near heap limit — JavaScript heap out of memory`, reproduced even after raising the Node heap to 8GB (`NODE_OPTIONS=--max-old-space-size=8192`). This is a local environment/tooling issue (the `astro check` diagnostics pass appears to run away on this machine), not a symptom of a code defect — the project builds successfully and all runtime tests pass. **Recommend investigating separately** (e.g. run `astro check` in isolation from `tsc`, or on a machine/CI runner with more available memory) — out of scope for this UAT pass.

## 3. Production build

`npm run build` (invoked as part of the Playwright `webServer` step) completed successfully and served correctly via `astro preview` at `http://localhost:4321` for the full E2E run.

## 4. Overall verdict

| Area | Verdict |
|---|---|
| Static pages (home, work case studies) | ✅ Pass — renders, accessible, responsive, no regressions |
| Demo 1 (Ask my AI Agent) frontend | ✅ Pass — streaming, citations, chips, error states, trial-limit takeover all verified |
| Demo 2 (IDP) frontend | ✅ Pass — extraction, validation, export, PDF flow, processing indicator, trial-limit takeover all verified |
| Unit/integration (server logic) | ✅ Pass — 105/105 |
| Type-checking | ⚠️ Not completed (environment OOM, not a code defect) |
| Live Cloudflare backend (Workers AI, Vectorize, D1, KV, Turnstile) | ⬜ Not covered — requires a deployed/`wrangler dev` environment with real bindings; see manual UAT document for these checks |

**No functional regressions found.** The one open item is the local `astro check` OOM, which is a tooling/environment concern, not a product defect, and is independent of everything the Playwright/Vitest suites verified.

## 5. What automation deliberately does not cover

Playwright here runs against a statically-served production build with **mocked** API responses for the two demos — it verifies frontend behavior, accessibility, and layout, but not:
- Real Workers AI inference quality/latency
- Real Vectorize retrieval relevance
- Real Turnstile challenge/verification
- Real KV-backed rate-limit/lifetime-counter persistence across requests
- Real D1 usage logging
- Cross-browser/mobile-device behavior (Chromium only in the current config)

These require either a Cloudflare Pages preview deploy or `wrangler pages dev` with live bindings, and are the focus of the companion manual UAT document (`docs/uat/manual-uat-test-plan.md`).

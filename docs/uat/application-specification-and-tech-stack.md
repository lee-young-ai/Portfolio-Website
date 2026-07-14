# Application Specification & Tech Stack Summary

**Prepared:** 2026-07-10
**Source:** review of the full repository (`docs/superpowers/specs/*`, `docs/superpowers/plans/*`, `src/`, `functions/`, `wrangler.toml`, `package.json`)

---

## 1. What this application is

A single-owner **portfolio website for Lee Young (AI & Automation Engineer)**, built to land a job or freelance clients. Its differentiator is that it doesn't just describe Lee's work — it lets a visitor **use two live AI demos** built on the same stack as Lee's production projects, in addition to a conventional case-study portfolio.

**Goals (from the design spec):**
- A recruiter understands "senior AI & automation engineer" within ~30–60 seconds.
- At least one live AI demo works with zero signup/key.
- Case studies show problem → architecture → measurable result.
- Fast, accessible (WCAG AA), and **$0 to run** (Cloudflare free tier only).

## 2. Site map / routes

| Route | Purpose |
|---|---|
| `/` | Single-page home: Hero, Live Demos teasers, Work (bento grid), Experience/skills, Contact |
| `/work/[slug]` | Case-study detail page, one per project (5 projects) |
| `/demos/ask-my-agent` | **Demo 1 — live**, RAG chat agent grounded in Lee's résumé/projects |
| `/demos/idp` | **Demo 2 — live**, document → structured JSON extraction (invoices/delivery orders) |
| `/demos/automation-blueprint` | **Demo 3 — teaser only**, "Coming in Phase 2", not wired to inference |

Note: the original design spec (2026-07-05) scoped IDP (Demo 2) as "Phase 2, not yet built." The repo's spec/plan history (`docs/superpowers/specs/2026-07-08-demo02-idp-design.md` onward, through `2026-07-10-idp-processing-indicator-design.md`) shows IDP has since been fully implemented and is live — **only Demo 3 (automation blueprint) remains a teaser**.

## 3. Featured projects (content, single source of truth in `src/content/projects/*.md`)

1. **Autonomous Enterprise Finance AI Agent** — Agentic AI · LLMs · Python — variance analysis, SOX testing, report generation; +20% faster approvals.
2. **Intelligent Delivery Order OCR & LLM Pipeline** — CV · IDP — Telegram → Dify → Activepieces → SQL Accounting; 95% extraction accuracy.
3. **High-Throughput Sales Lifecycle API Orchestration** — Backend · RPA — IFCA property-system sync.
4. **Bank Reconciliation & AD Onboarding Automation** — RPA — +90% operational efficiency.
5. **Retail Computer Vision & Data Analytics** — ML · CV — object-detection annotation + business insights.

## 4. Live demo functionality

### Demo 1 — "Ask my AI Agent" (`/demos/ask-my-agent`)
Agentic RAG chat grounded in a curated corpus (résumé/projects), with:
- Vector retrieval + re-ranking (Vectorize)
- Agentic tool-calling (`get_project`, `list_skills`, `get_contact`, `get_experience`)
- SSE token streaming, grounded citations, guardrails (off-topic refusal, prompt-injection resistance)
- Suggested-prompt chips, multi-turn context
- **Trial limit: 3 lifetime tries per IP**, then a "trial ended" takeover card with a `mailto:` CTA (added 2026-07-10, see §6)

### Demo 2 — Document → structured JSON (`/demos/idp`)
Upload/paste an invoice or delivery order (image or PDF) → streamed structured extraction (vendor, doc number, date, line items, totals) with live-editable fields, confidence indicators, validation checks (e.g. line items sum to subtotal), JSON export, and PDF page navigation before confirming extraction.
- **Trial limit: 3 lifetime tries per IP** (independent counter from Demo 1), same takeover-card pattern.

### Demo 3 — Workflow → automation blueprint (`/demos/automation-blueprint`)
Route scaffolded, marked "Coming in Phase 2" — not wired to inference yet.

## 5. Tech stack

**Frontend**
- **Astro 5** (static-first, islands architecture) — pages in `src/pages/`, components in `src/components/` (`.astro`)
- Vanilla TypeScript client islands: `src/scripts/agent-chat.ts`, `src/scripts/idp-demo.ts`, `src/scripts/enhance.ts` (scroll-reveal + active-nav — the only always-on JS)
- Fonts: Space Grotesk (headings), DM Sans (body), JetBrains Mono (labels/code) via `@fontsource/*`
- Icons: `astro-icon` + Lucide set (no emoji as structural icons)
- `pdfjs-dist` for client-side PDF preview/paging in the IDP demo
- Design tokens centralized in `src/styles/tokens.css` — warm-light theme (cream/sand canvas, amber→coral→violet accents), WCAG AA contrast, `prefers-reduced-motion` respected

**Backend / API** (Cloudflare Pages Functions, `functions/api/`)
- `functions/api/agent.ts` → Demo 1 chat endpoint (SSE)
- `functions/api/idp-extract.ts` → Demo 2 extraction endpoint (SSE)
- `functions/api/admin/seed-corpus.ts` → seeds the RAG corpus into Vectorize
- Business logic lives in `src/server/` (handlers, guardrails, prompts, rate-limiting, RAG retrieval, IDP parsing/validation, DB usage logs) — kept separate from the thin `functions/api/*` routing layer

**Cloudflare platform (all free tier → $0 run cost)**
| Service | Role |
|---|---|
| Pages | Static hosting + preview deploys |
| Pages Functions (Workers runtime) | Demo API endpoints |
| Workers AI | LLM inference (Llama 3.3) + `bge` embeddings + vision extraction |
| AI Gateway | Caching, rate-limit, analytics, model fallback |
| Vectorize | Vector DB for RAG retrieval |
| KV | Rate-limit counters (per-minute burst + per-IP lifetime trial counters) |
| D1 | SQLite usage-log tables (`usage-log.ts`, `idp-usage-log.ts`) |
| Turnstile | Invisible CAPTCHA guarding both demo endpoints |
| Wrangler | Local dev + deploy tooling (`wrangler.toml`) |

**Provider-agnostic AI layer:** `src/server/ai/provider.ts` and `src/server/idp/provider.ts` wrap all inference behind `generate()`/`embed()`-style adapters, so switching models/providers is a config change, not a rewrite (per design spec §6.6).

**Testing tooling**
- **Vitest 4** — unit/integration tests, colocated as `*.test.ts` next to source (22 test files, 105 tests, all in `src/`)
- **Playwright 1.61 + @axe-core/playwright** — E2E + accessibility tests in `tests/e2e/` (already installed and configured — see UAT report)
- **TypeScript 5.9** + `@astrojs/check` — static type-checking (`npm run check`)

**Build/data pipeline**
- `scripts/generate-agent-data.ts` — compiles `src/content/*` into `src/server/data/content.generated.json` (RAG corpus source), runs pre-build/pre-dev/pre-test
- `scripts/copy-pdf-worker.ts` — copies the `pdfjs-dist` worker into `public/`
- `scripts/generate-idp-samples.mjs` — generates IDP demo sample documents

## 6. Recent feature history (from `docs/superpowers/`, newest first)
- **2026-07-10** — Demo trial-limit: both demos capped at 3 lifetime tries/IP (down from 30/day and 20/day), replaced with a polished "trial ended" takeover card + mailto CTA instead of a generic rate-limit error.
- **2026-07-10** — IDP processing indicator: shows a processing state + the uploaded document immediately, before extraction completes.
- **2026-07-10** — IDP UI redesign.
- **2026-07-09** — IDP sample documents + server-side logging.
- **2026-07-09** — IDP PDF upload support (multi-page navigation, confirm-page-then-extract flow).
- **2026-07-08** — Demo 2 (IDP) implementation — moved from "Phase 2 teaser" to fully live.
- **2026-07-07** — Demo 1 layout width fix, flow-trace visualization, chat UI redesign.
- **2026-07-05** — Phase 1 launch: home page, work case studies, Demo 1 live agent backend.

## 7. Out of scope (explicit, from the design spec)
Blog/CMS, contact-form backend (mailto + LinkedIn only), visitor accounts/auth, Docker/self-hosted containers, multi-language i18n, dark mode (Phase 1), a "check my remaining tries" endpoint, browser-cookie identity, global cross-visitor rate limiting.

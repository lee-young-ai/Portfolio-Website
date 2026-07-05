# Lee Young — AI & Automation Engineer Portfolio · Design Spec

**Date:** 2026-07-05
**Owner:** Lee Young (lee_young@live.com · Batu Pahat, Johor · linkedin.com/in/lee-young-229116224)
**Status:** Approved design — ready for implementation planning

---

## 1. Purpose & Strategy

A portfolio website whose primary goal is to **land a job or clients** as an **AI & Automation Engineer**.

**Core differentiator:** *Don't tell — let them use it.* The site leads with **live, free, interactive AI demos** that mirror systems Lee has shipped in production (Agentic AI, Intelligent Document Processing, RPA/automation). A recruiter can interact with real AI in under 30 seconds, then dive as deep as they want.

**Success criteria:**
- A recruiter grasps "senior AI & automation engineer" within ~30–60s of landing.
- At least one live AI demo is usable with zero setup (no sign-up, no key).
- Case studies communicate problem → architecture → measurable result.
- Fast (good Lighthouse), accessible (WCAG AA), and $0 to run.

---

## 2. Scope

### In scope (Phase 1 — first build)
- Full single-page **home** (`/`) with all sections.
- **Work** case-study detail routes (`/work/<project>`).
- **Demo 01 — "Ask my AI Agent"** live and fully functional (full professional AI stack, see §6).
- **Demos 02 & 03** present as polished teasers with routes scaffolded (`/demos/<demo>`), not yet wired to inference.
- Experience/skills section, Contact (mailto + links), Resume PDF download.
- Cloudflare deployment (Pages + Worker + Workers AI + Vectorize + KV + D1).

### In scope (Phase 2 — later)
- **Demo 02 — Document → structured JSON (IDP)** wired to inference.
- **Demo 03 — Workflow → automation blueprint** wired to inference.
- Optional custom domain.

### Out of scope (YAGNI)
- Blog / CMS.
- Contact form backend (mailto + LinkedIn only).
- User accounts / auth for visitors.
- Docker / self-hosted containers (serverless-only; see §6.4).
- Multi-language i18n.

---

## 3. Information Architecture & Navigation

**Pattern: Hybrid** — a storytelling single-page home + dedicated deep-dive routes (chosen over pure single-page and fully-separate-pages).

```
/                         Home (one scroll; nav tabs = smooth anchor jumps)
  #demos   Live Demos section (teasers + Demo 01 inline)
  #work    Featured work (bento grid of project tiles)
  #exp     Experience timeline + skills
  #contact Contact CTA
/work/<slug>              Case-study detail page (per project)
/demos/<slug>             Full-screen interactive demo page
```

**Rationale:** Portfolio best practice is a single narrative (fast recruiter skim, one funnel). Detail routes add depth, shareable/deep-linkable URLs, and let heavy demo JS **lazy-load on its own route** instead of bloating the home page. Maps cleanly to Astro's file-based routing + islands.

**Nav rules:** active-section highlight on scroll; consistent nav placement across pages; back button preserves scroll position; every project/demo reachable by its own URL.

---

## 4. Visual Design System (LOCKED — "warm light v2")

Derived via the ui-ux-pro-max database (Portfolio/Personal → Storytelling-Driven + Motion-Driven; AI-tool palette guidance) and iterated in the visual companion.

**Aesthetic:** Warm light — a cream/sand canvas (never plain white), amber→coral→violet accent system, subtle dotted graph-paper texture, motion-driven scroll reveals, and AI/IT motifs tied to Lee's real projects.

### Color tokens
| Token | Value | Use |
|---|---|---|
| `--bg` | `#faf3e8` | warm ivory canvas |
| `--bg2` | `#f3e8d6` | warm sand (alt surfaces) |
| `--card` | `#fffdf9` | card surface |
| `--ink` | `#231d18` | primary text (warm near-black) |
| `--muted` | `#736a5f` | secondary text |
| `--border` | `rgba(60,45,30,0.12)` | hairline borders |
| `--coral` | `#f0653b` | primary accent / CTA |
| `--amber` | `#f59e0b` | gradient partner / metrics |
| `--violet` | `#8b5cf6` | agentic/LLM accent |
| `--indigo` | `#5b4be8` | data/links accent |
| `--teal` | `#0d9488` | success / output accent |

Headline gradient: `amber → coral → violet`. All foreground/background pairs verified to **WCAG AA (4.5:1)**; dark mode is out of scope for Phase 1 (light-only warm theme).

### Typography (Google Fonts — "Tech Startup / AI" pairing)
- **Headings:** Space Grotesk (600/700)
- **Body:** DM Sans (400/500/600)
- **Labels / code / data:** JetBrains Mono
- Base 16px, line-height 1.5–1.7, `font-display: swap`.

### Motion & effects
- Ambient blurred gradient "blobs" drifting behind the hero (peach/apricot/lilac).
- Scroll-reveal via Intersection Observer (fade + translateY), 300–700ms, ease-out.
- Card hover: lift (`translateY(-4px)`) + border warm-glow, transform/opacity only.
- **Respect `prefers-reduced-motion`** (disable blobs, reveals, pulse animations).

### AI/IT motifs (tied to real projects, not generic)
- **Hero art:** an animated `delivery_order_pipeline` window visualizing Lee's real IDP pipeline — Ingest (Telegram/PDF) → OCR+IDP (Dify/CV) → LLM reasoning → ERP sync (Activepieces → SQL Accounting), with floating `agent: reasoning…` and `GRN + PI → SQL Acc ✓` chips.
- Prompt-bar element (`>_ ask my Finance AI Agent`), terminal/agent windows, streaming-token indicators, mono skill tags.
- Icons: SVG only (no emoji as structural icons in production; emoji in mockup are placeholders to be replaced with a consistent SVG set, e.g. Lucide).

---

## 5. Tech Architecture

**Frontend:** **Astro** (static-first, islands for interactive demos) → deployed to **Cloudflare Pages**.
**Backend (AI):** a **Cloudflare Worker** exposing demo endpoints, calling **Workers AI**.
**Everything on Cloudflare free tier → $0 running cost.**

```
Browser (Astro static + hydrated island for Demo 01)
   │  POST /api/agent  (+ Turnstile token)
   ▼
Cloudflare Worker  ──►  Turnstile verify  ──►  KV rate-limit check
   │                                              │ (429 if exceeded)
   ▼
AI Gateway  ──►  Workers AI: bge embeddings ──► Vectorize (retrieve+rerank)
   │        ──►  Workers AI: Llama 3.3 (stream, tool-calling)
   ▼
SSE stream back to browser   +   D1 write (usage log)
```

**URL/hosting:** Production = fixed `*.pages.dev` subdomain. Per-deploy preview URLs are dynamic. Custom domain is a drop-in later. Site is served from the fixed production URL.

**Cloudflare services used:**
- **Pages** — static hosting + preview deploys.
- **Workers** — demo API (serverless, no Docker).
- **Workers AI** — LLM (Llama 3.3) + `bge` embeddings. Default provider; swappable to Gemini/GPT via AI Gateway later.
- **AI Gateway** — caching, rate-limiting, observability/analytics, model fallback.
- **Vectorize** — vector DB for RAG.
- **KV** — rate-limit counters + semantic cache.
- **D1** — SQLite for demo usage logging → small analytics view.
- **Turnstile** — invisible CAPTCHA guarding demo endpoints against abuse.
- **Wrangler** — local dev + deploy tooling.

**Local dev:** Wrangler (`wrangler pages dev` / `wrangler dev`). No Docker required.

---

## 6. AI Demos

### 6.1 Demo 01 — "Ask my AI Agent" (Phase 1, full professional stack)
An agentic RAG assistant grounded in Lee's real resume/project corpus. Chosen ambition level: **full professional stack**.

**Techniques demonstrated:**
- **RAG** grounded in a curated corpus (resume, project write-ups, skills).
- **Vector embeddings + Vectorize** vector DB; semantic retrieval + **re-ranking**.
- **Agentic tool-calling** — tools like `get_project(name)`, `list_skills()`, `get_contact()`, `get_experience()`.
- **Streaming** responses (SSE, token-by-token).
- **Structured / JSON-schema output** for applicable queries.
- **Multi-turn conversation memory** + context-window management.
- **Grounded citations** — answers reference the source section (anti-hallucination).
- **Guardrails** — off-topic refusal, prompt-injection resistance, input moderation.
- **AI Gateway** — caching, analytics, rate-limit, model fallback.
- **LLM inference** via Workers AI (Llama 3.3); Gateway allows later routing to Gemini/GPT.

**Corpus/data:** the RAG corpus is authored from this resume + project descriptions and embedded into Vectorize at build/seed time.

### 6.2 Demo 02 — Document → structured JSON (IDP) (Phase 2)
Paste an invoice / delivery order → stream extracted structured JSON (vendor, GRN no., line items, totals). Uses a **vision-capable / text LLM** for extraction (no self-hosted OCR → no Docker). Mirrors the production Delivery Order OCR & LLM pipeline.

### 6.3 Demo 03 — Workflow → automation blueprint (Phase 2)
Describe a manual task → generate a runnable **n8n / Activepieces**-style automation plan (steps, tools, triggers). Showcases automation architecture thinking.

### 6.4 Docker & database decisions
- **Docker:** not used. Cloudflare Workers are serverless V8 isolates; Wrangler handles local dev. (Only relevant if a demo needed a heavy runtime like self-hosted OCR — avoided by using an LLM for extraction.)
- **Databases:** Vectorize (vector, required for RAG), KV (rate-limit/cache), D1 (usage logging + analytics view — also showcases the "Database Connectivity & Schema Design" skill). All free-tier.

### 6.5 Cost & abuse controls
- Turnstile on every demo request; KV-based per-IP rate limiting; AI Gateway caching/limits.
- Graceful "rate limit reached — try again shortly" state. Stays within Workers AI free daily allowance.

### 6.6 Model configurability (easy LLM swapping)
Switching the LLM must be **cheap and low-risk**, because the model may change over time. The design guarantees this:
- **Config-driven, not hard-coded.** The active model is a single value in config/env (e.g. `LLM_MODEL` + `LLM_PROVIDER`), never inlined at call sites. Changing model = change one variable + redeploy (no code rewrite).
- **Provider-agnostic interface.** All inference goes through one internal `generate()/embed()` module (a thin adapter). Swapping Workers AI ↔ Gemini ↔ OpenAI means adding/selecting an adapter, not touching demo logic.
- **AI Gateway as the routing seam.** Because every call already flows through Cloudflare AI Gateway, we can re-point to another provider, enable fallbacks, or A/B models from the Gateway layer with minimal code change.
- **Isolation of prompts.** System prompts/tool schemas live in their own module so a model change doesn't disturb prompt content.

Practical effect: changing from Llama 3.3 → Gemini 2.0 Flash (or any future model) is expected to be a **1–2 line config change** plus adding a provider key as a Wrangler secret if the new provider needs one.

---

## 7. Content (from résumé — real)

**Positioning:** "AI & Automation Engineer — Agentic AI, Intelligent Document Processing, RPA."
**Hero stats:** 95% IDP extraction accuracy · 90% ops efficiency gained · 99.9% automation uptime.

**Featured projects (bento grid + `/work/<slug>` detail):**
1. **Autonomous Enterprise Finance AI Agent** (Agentic AI · LLMs · Python) — reads transaction docs, variance analysis, SOX testing, generates Excel/PDF financial reports; +20% faster approvals via WebAuthn biometric auth.
2. **Intelligent Delivery Order OCR & LLM Pipeline** (CV · IDP) — Telegram → Dify → Activepieces → SQL Accounting; 95% extraction accuracy.
3. **High-Throughput Sales Lifecycle API Orchestration** (Backend · RPA) — high-availability IFCA property-system sync.
4. **Bank reconciliation & Active Directory onboarding automation** (RPA) — +90% operational efficiency.
5. **Retail Computer Vision & Data Analytics** (ML · CV) — object-detection annotation + business insights (Meta Research intern).

**Experience timeline:** Senior AI Software Engineer — SL Information System (03/2026–Present) · Application Consultant — CR Digital (07/2023–02/2026) · AI Intern R&D & Data Analytics — Meta Research (10/2022–04/2023). **Education:** BSc (Hons) IT, Intelligent Systems/AI — Universiti Utara Malaysia (2019–2023).

**Skills row:** Gemini/GPT/Qwen · Agentic AI · IDP · Computer Vision · Cyclone RPA · UiPath · n8n · Activepieces · Dify · Python · TypeScript · Angular · SQL · Git/GitLab.

**Links/contact:** GitHub repo links on projects; contact via **mailto:lee_young@live.com** + LinkedIn; Resume PDF download. (GitHub username to be provided.)

---

## 8. Error Handling & Resilience

- **Demos:** skeleton/loading state within 300ms; streamed output region uses `aria-live="polite"`; explicit states for rate-limit (429), network failure (retry action), and empty input.
- **Turnstile failure:** clear message + retry, never a silent hang.
- **LLM/model error or timeout:** friendly fallback message with retry; never expose raw errors.
- **Static site:** works fully without JS for all non-demo content (progressive enhancement); demo islands hydrate independently.

---

## 9. Testing & Quality Gates

- **Rendering/components:** each Astro section/route builds and renders with real content.
- **Performance:** Lighthouse budget — Performance ≥ 90, a11y ≥ 95, SEO ≥ 95; images optimized (WebP/AVIF), dimensions reserved (CLS < 0.1), heavy demo JS route-split/lazy-loaded.
- **Accessibility:** keyboard navigation full path; visible focus rings; contrast AA verified; `prefers-reduced-motion` honored; alt text on meaningful imagery.
- **Responsive:** verified at 375px / 768px / 1024px / 1440px; no horizontal scroll; touch targets ≥ 44px.
- **Demo backend:** Worker unit/integration tests for retrieval grounding, streaming, rate-limit (429), Turnstile verification, and guardrail refusals.

---

## 10. Open Items to Confirm During Implementation
- GitHub username / repo URLs to wire into project tiles.
- Exact copy for each `/work/<slug>` case study (problem → architecture → result).
- Replace placeholder emoji motifs with a consistent SVG icon set (e.g. Lucide).
- Final RAG corpus text (authored from résumé + project write-ups).

---

## 11. Phasing Summary
- **Phase 1:** Astro site + full home + `/work/*` case studies + Experience + Contact + **Demo 01 (full stack)** live on Cloudflare. Demos 02/03 as teasers.
- **Phase 2:** wire Demo 02 (IDP) + Demo 03 (automation blueprint); optional custom domain; optional analytics view over D1.

---

## 12. Project Structure & Standards

As this is Lee's first project, it will follow Claude Code / Astro / Cloudflare conventions so it's clean, navigable, and maintainable.

### Target repository layout
```
portfolio-website/
├── CLAUDE.md                # Project context & conventions for AI assistants (see below)
├── README.md                # Setup, dev, deploy, architecture overview
├── .gitignore
├── .dev.vars.example        # Template for local secrets (never commit real .dev.vars)
├── astro.config.mjs
├── wrangler.toml            # Cloudflare Worker/Pages + bindings (Vectorize, KV, D1, AI)
├── package.json
├── tsconfig.json
├── public/                  # Static assets (favicon, resume.pdf, og-image, SVG icons)
├── docs/
│   └── superpowers/specs/   # This spec + future specs
└── src/
    ├── styles/              # Design tokens (§4) as CSS variables + globals
    ├── layouts/             # Base layout(s)
    ├── components/          # Reusable UI (Nav, Hero, BentoGrid, Timeline, DemoCard…)
    ├── content/             # Project + experience data (structured, single source of truth)
    ├── pages/
    │   ├── index.astro      # Home (all sections)
    │   ├── work/[slug].astro
    │   └── demos/[slug].astro
    ├── islands/             # Hydrated interactive components (Demo 01 chat UI)
    └── worker/              # Cloudflare Worker (demo API)
        ├── index.ts         # Router + Turnstile + rate-limit
        ├── ai/              # Provider-agnostic generate()/embed() adapters (§6.6)
        ├── rag/             # Retrieval + rerank over Vectorize
        ├── prompts/         # System prompts + tool schemas (isolated)
        └── db/              # D1 schema + KV helpers
```

### Standards to uphold
- **`CLAUDE.md`** at repo root documenting: what the project is, the stack, key commands (`dev`/`build`/`deploy`), directory map, coding conventions, and the design-token/source-of-truth locations. Keep it current as the project evolves.
- **`README.md`** with setup, local dev (Wrangler), env/secrets, and deploy steps.
- **Secrets:** never commit keys. Local via `.dev.vars` (git-ignored, with a committed `.dev.vars.example`); production via `wrangler secret put`.
- **Single source of truth:** project/experience content lives in `src/content/` (typed), consumed by both home tiles and `/work/<slug>` detail pages — no duplicated copy.
- **Conventions:** TypeScript throughout; components small and single-purpose; design tokens centralized (no ad-hoc hex in components); SVG icon set (no emoji as structural icons); accessible + responsive by default (§9).
- **`.gitignore`** excludes `node_modules/`, `dist/`, `.astro/`, `.wrangler/`, `.env`/`.dev.vars`, `.superpowers/` (brainstorm scratch), OS/editor files.

# Portfolio Site (Astro + Cloudflare Pages) — Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy a complete, fast, accessible warm-light portfolio site for Lee Young (AI & Automation Engineer) with hybrid navigation (single-page home + `/work/<slug>` and `/demos/<slug>` detail routes), real résumé content, and all three AI demos presented as polished teasers.

**Architecture:** Astro 5 static site (`output: 'static'`) deployed to Cloudflare Pages. Content (projects + experience) lives in Astro **content collections** as the single source of truth, consumed by both home-page tiles and detail routes. Presentational UI is plain `.astro` components; the only client-side JavaScript is a tiny scroll-reveal + active-nav script (progressive enhancement). Demo 01's live backend is **out of scope for this plan** — it is delivered by Plan 2; here Demo 01 is a teaser card plus a `/demos/<slug>` detail page.

**Tech Stack:** Astro 5, TypeScript, Cloudflare Pages, `@fontsource` (self-hosted Space Grotesk / DM Sans / JetBrains Mono), `astro-icon` + Lucide icons, Vitest (unit tests for content/logic), Playwright + `@axe-core/playwright` (route smoke + accessibility), Wrangler (deploy).

## Global Constraints

- **Node** ≥ 20 (dev machine has v26); **package manager:** npm.
- **Astro output:** `static`. No SSR adapter in this plan (Plan 2 adds a standalone Worker).
- **Cost:** $0 — Cloudflare Pages free tier only.
- **Design tokens (verbatim, from spec §4):** `--bg:#faf3e8`, `--bg2:#f3e8d6`, `--card:#fffdf9`, `--ink:#231d18`, `--muted:#736a5f`, `--border:rgba(60,45,30,0.12)`, `--coral:#f0653b`, `--amber:#f59e0b`, `--violet:#8b5cf6`, `--indigo:#5b4be8`, `--teal:#0d9488`. Headline gradient: `amber → coral → violet`.
- **Fonts:** Space Grotesk (headings), DM Sans (body), JetBrains Mono (labels/code). Self-hosted via `@fontsource`, `font-display: swap`.
- **Accessibility:** WCAG AA (contrast ≥ 4.5:1), full keyboard nav, visible focus rings, `prefers-reduced-motion` honored (disable blobs/reveals/pulses), SVG icons only (no emoji as structural icons — replace mockup emoji with Lucide).
- **Responsive:** no horizontal scroll at 375 / 768 / 1024 / 1440; touch targets ≥ 44px.
- **Light theme only** this phase (no dark mode).
- **Content is single-source-of-truth:** all project/experience copy lives in `src/content/`; never duplicate it inline in pages.
- **Owner facts (verbatim):** Name "Lee Young"; title "AI & Automation Engineer"; email `lee_young@live.com`; location "Batu Pahat, Johor"; LinkedIn `https://www.linkedin.com/in/lee-young-229116224`. GitHub username: **placeholder `TODO_GITHUB`** — a single constant to be replaced when provided (see Task 3).
- **Commits:** conventional-commit messages; commit at the end of every task.

---

## File Structure

```
portfolio-website/
├── CLAUDE.md                      # Task 1 — project context/conventions
├── README.md                      # Task 1
├── .dev.vars.example              # Task 1
├── package.json                   # Task 1
├── astro.config.mjs               # Task 1
├── tsconfig.json                  # Task 1
├── wrangler.toml                  # Task 14 (Pages deploy config)
├── vitest.config.ts               # Task 1
├── playwright.config.ts           # Task 13
├── public/
│   ├── favicon.svg                # Task 13
│   ├── og-image.svg               # Task 13
│   └── resume.pdf                 # Task 13 (placeholder committed)
└── src/
    ├── site.ts                    # Task 3 — SITE constant (owner facts, links)
    ├── content.config.ts          # Task 3 — collections: projects, experience
    ├── content/
    │   ├── projects/*.md          # Task 3 — one file per project (case study body)
    │   └── experience.json        # Task 3 — experience + education timeline
    ├── styles/
    │   ├── tokens.css             # Task 2 — design tokens
    │   └── global.css             # Task 2 — resets, base, utilities, motion
    ├── layouts/
    │   └── Base.astro             # Task 2 — html shell, <head>, fonts, meta
    ├── lib/
    │   └── projects.ts            # Task 3 — typed helpers (featured, sorted, bySlug)
    ├── components/
    │   ├── Nav.astro              # Task 4
    │   ├── Footer.astro           # Task 4
    │   ├── Hero.astro             # Task 5
    │   ├── PipelineArt.astro      # Task 5
    │   ├── DemosSection.astro     # Task 6
    │   ├── DemoCard.astro         # Task 6
    │   ├── BentoGrid.astro        # Task 7
    │   ├── ProjectTile.astro      # Task 7
    │   ├── Experience.astro       # Task 8
    │   └── ContactCTA.astro       # Task 9
    ├── scripts/
    │   └── enhance.ts             # Task 10 — scroll-reveal + active-nav (client)
    └── pages/
        ├── index.astro            # Task 10 — home
        ├── work/[slug].astro      # Task 11
        └── demos/[slug].astro     # Task 12
```

**Testing philosophy (intentional, not a shortcut):** Pure-presentational `.astro` markup is verified by the **build gate** + **Playwright smoke/a11y** at the route level — unit-testing static markup adds noise, not safety. **TDD with Vitest is applied where there is real logic:** the content helpers in `src/lib/projects.ts` (Task 3) and the client enhancement script `src/scripts/enhance.ts` (Task 10). Every task ends by running the relevant gate.

---

## Task 1: Scaffold Astro + Cloudflare project, tooling, and docs

**Files:**
- Create: `package.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `.dev.vars.example`, `CLAUDE.md`, `README.md`, `src/pages/index.astro` (temporary placeholder)

**Interfaces:**
- Produces: a runnable Astro project (`npm run dev`, `npm run build`), Vitest wired (`npm test`), and the `src/` root. Later tasks add files under `src/`.

- [ ] **Step 1: Initialize package.json and install dependencies**

Run:
```bash
cd "d:/_Projects/Portfolio Website"
npm init -y
npm install astro@^5
npm install -D typescript vitest @astrojs/check
npm install @fontsource/space-grotesk @fontsource/dm-sans @fontsource/jetbrains-mono
npm install astro-icon @iconify-json/lucide
```

- [ ] **Step 2: Write `package.json` scripts**

Replace the `"scripts"` block in `package.json` with:
```json
{
  "scripts": {
    "dev": "astro dev",
    "build": "astro build",
    "preview": "astro preview",
    "check": "astro check",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```
Also add `"type": "module"` if not present.

- [ ] **Step 3: Write `astro.config.mjs`**

```js
// @ts-check
import { defineConfig } from 'astro/config';
import icon from 'astro-icon';

export default defineConfig({
  output: 'static',
  site: 'https://lee-young.pages.dev', // fixed production URL; update if custom domain added
  integrations: [icon()],
  build: { inlineStylesheets: 'auto' },
});
```

- [ ] **Step 4: Write `tsconfig.json`**

```json
{
  "extends": "astro/tsconfigs/strict",
  "include": [".astro/types.d.ts", "**/*"],
  "exclude": ["dist"],
  "compilerOptions": {
    "baseUrl": ".",
    "paths": { "@/*": ["src/*"] }
  }
}
```

- [ ] **Step 5: Write `vitest.config.ts`**

```ts
import { getViteConfig } from 'astro/config';

export default getViteConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
```

- [ ] **Step 6: Write `.dev.vars.example`**

```
# Local secrets template for Plan 2 (Cloudflare Worker). Copy to .dev.vars (git-ignored).
# Phase 1 (this site) needs no secrets.
# TURNSTILE_SECRET_KEY=
# AI_GATEWAY_TOKEN=
```

- [ ] **Step 7: Write temporary `src/pages/index.astro`** (replaced in Task 10)

```astro
---
---
<html lang="en">
  <head><meta charset="utf-8" /><title>Lee Young</title></head>
  <body><h1>Scaffold OK</h1></body>
</html>
```

- [ ] **Step 8: Write `CLAUDE.md`**

```markdown
# CLAUDE.md — Lee Young Portfolio

Warm-light portfolio site for an AI & Automation Engineer. Astro 5 static site
deployed to Cloudflare Pages. Leads with live AI demos (Demo 01 backend is Plan 2).

## Commands
- `npm run dev` — local dev server
- `npm run build` — production build to `dist/`
- `npm run preview` — serve the build locally
- `npm run check` — Astro + TypeScript checks
- `npm test` — Vitest unit tests

## Structure
- `src/site.ts` — owner facts + external links (single source).
- `src/content/` — projects (markdown case studies) + experience (json). SINGLE SOURCE OF TRUTH for content; never inline copy in pages.
- `src/content.config.ts` — content collection schemas.
- `src/lib/` — typed content helpers.
- `src/styles/` — design tokens + global styles (all colors come from tokens; no ad-hoc hex).
- `src/layouts/Base.astro` — html shell, head, fonts, meta.
- `src/components/` — presentational sections (one responsibility each).
- `src/scripts/enhance.ts` — the only client JS (scroll-reveal + active-nav).
- `src/pages/` — routes: `/`, `/work/[slug]`, `/demos/[slug]`.

## Conventions
- TypeScript everywhere. Small, single-purpose components.
- Colors only via CSS variables from `tokens.css`. SVG icons via `astro-icon`/Lucide — no emoji as structural icons.
- Accessible + responsive by default: keyboard nav, focus rings, `prefers-reduced-motion`, no horizontal scroll.
- Secrets never committed (`.dev.vars` local, `wrangler secret` in prod).

## Design reference
- Spec: `docs/superpowers/specs/2026-07-05-lee-young-portfolio-design.md`
- Approved visual mockup: `.superpowers/brainstorm/**/portfolio-mockup-light-v2.html` (git-ignored).
```

- [ ] **Step 9: Write `README.md`**

```markdown
# Lee Young — Portfolio

AI & Automation Engineer portfolio. Astro + Cloudflare Pages.

## Develop
```bash
npm install
npm run dev
```

## Build & preview
```bash
npm run build
npm run preview
```

## Test
```bash
npm test        # unit (Vitest)
npm run check   # types
```

## Deploy
Cloudflare Pages (see `wrangler.toml`). Production URL: https://lee-young.pages.dev

## Architecture
See `docs/superpowers/specs/` and `docs/superpowers/plans/`.
```

- [ ] **Step 10: Verify dev server and build**

Run:
```bash
npm run build
```
Expected: build succeeds, `dist/index.html` created, no errors.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "chore: scaffold Astro + Cloudflare project with tooling and docs"
```

---

## Task 2: Design tokens, global styles, base layout, fonts

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/global.css`, `src/layouts/Base.astro`

**Interfaces:**
- Produces: `Base.astro` — an Astro layout accepting props `{ title: string; description?: string; ogImage?: string }` and a default `<slot />`. All pages/components rely on the CSS variables and utility classes defined here.

- [ ] **Step 1: Write `src/styles/tokens.css`**

```css
:root {
  --bg:#faf3e8; --bg2:#f3e8d6; --card:#fffdf9; --ink:#231d18; --muted:#736a5f;
  --border:rgba(60,45,30,0.12);
  --coral:#f0653b; --amber:#f59e0b; --violet:#8b5cf6; --indigo:#5b4be8; --teal:#0d9488;
  --radius:18px;
  --font-head:'Space Grotesk', system-ui, sans-serif;
  --font-body:'DM Sans', system-ui, sans-serif;
  --font-mono:'JetBrains Mono', ui-monospace, monospace;
  --wrap:1120px;
}
```

- [ ] **Step 2: Write `src/styles/global.css`**

```css
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--ink);font-family:var(--font-body);line-height:1.6;overflow-x:hidden;-webkit-font-smoothing:antialiased}
h1,h2,h3{font-family:var(--font-head);letter-spacing:-.02em;line-height:1.1}
a{color:inherit;text-decoration:none}
img{max-width:100%;display:block}
.mono{font-family:var(--font-mono)}
.wrap{max-width:var(--wrap);margin:0 auto;padding:0 24px}
.eyebrow{font-family:var(--font-mono);font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:var(--coral)}
.grad{background:linear-gradient(100deg,var(--amber),var(--coral) 42%,var(--violet));-webkit-background-clip:text;background-clip:text;color:transparent}
/* dotted graph texture */
body::before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;background-image:radial-gradient(rgba(60,45,30,.05) 1px,transparent 1px);background-size:22px 22px}
/* buttons */
.btn{display:inline-flex;align-items:center;gap:8px;padding:13px 22px;border-radius:12px;font-weight:600;font-size:15px;cursor:pointer;transition:transform .2s,box-shadow .2s;border:none;font-family:inherit;min-height:44px}
.btn-primary{background:linear-gradient(90deg,var(--coral),var(--amber));color:#fff;box-shadow:0 10px 26px rgba(240,101,59,.32)}
.btn-primary:hover{transform:translateY(-2px);box-shadow:0 14px 34px rgba(240,101,59,.45)}
.btn-ghost{border:1px solid var(--border);color:var(--ink);background:rgba(255,255,255,.5)}
.btn-ghost:hover{border-color:var(--coral);background:#fff}
/* focus visibility */
a:focus-visible,.btn:focus-visible,button:focus-visible{outline:3px solid var(--indigo);outline-offset:2px;border-radius:6px}
/* reveal */
.reveal{opacity:0;transform:translateY(24px);transition:opacity .7s ease,transform .7s ease}
.reveal.in{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){
  html{scroll-behavior:auto}
  .reveal{opacity:1;transform:none;transition:none}
  *{animation:none !important}
}
```

- [ ] **Step 3: Write `src/layouts/Base.astro`**

```astro
---
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '../styles/tokens.css';
import '../styles/global.css';

interface Props { title: string; description?: string; ogImage?: string; }
const { title, description = 'AI & Automation Engineer — Agentic AI, Intelligent Document Processing, and RPA. Live AI demos.', ogImage = '/og-image.svg' } = Astro.props;
const canonical = new URL(Astro.url.pathname, Astro.site).toString();
---
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <meta name="description" content={description} />
    <link rel="canonical" href={canonical} />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <meta property="og:title" content={title} />
    <meta property="og:description" content={description} />
    <meta property="og:type" content="website" />
    <meta property="og:image" content={ogImage} />
    <meta name="twitter:card" content="summary_large_image" />
  </head>
  <body>
    <slot />
  </body>
</html>
```

- [ ] **Step 4: Point the temporary home at the layout to verify it renders**

Replace `src/pages/index.astro` with:
```astro
---
import Base from '../layouts/Base.astro';
---
<Base title="Lee Young — AI & Automation Engineer">
  <main class="wrap"><h1 class="grad">Base layout OK</h1></main>
</Base>
```

- [ ] **Step 5: Run build to verify**

Run: `npm run build`
Expected: PASS; `dist/index.html` contains the fonts CSS and the gradient heading markup.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add design tokens, global styles, and base layout"
```

---

## Task 3: Content collections + site constants + typed helpers (TDD)

**Files:**
- Create: `src/site.ts`, `src/content.config.ts`, `src/content/experience.json`, `src/content/projects/finance-ai-agent.md`, `src/content/projects/delivery-order-ocr.md`, `src/content/projects/sales-lifecycle-api.md`, `src/content/projects/bank-recon-ad-onboarding.md`, `src/content/projects/retail-cv-analytics.md`, `src/lib/projects.ts`
- Test: `src/lib/projects.test.ts`

**Interfaces:**
- Produces:
  - `SITE` (from `src/site.ts`): `{ name, title, email, location, linkedin, github, resumeUrl, tagline }` (all `string`).
  - `projects` + `experience` collections (via `getCollection`).
  - `src/lib/projects.ts` exports:
    - `type ProjectEntry = CollectionEntry<'projects'>`
    - `featuredProjects(all: ProjectEntry[]): ProjectEntry[]` — filter `data.featured`, sort by `data.order` ascending.
    - `projectBySlug(all: ProjectEntry[], slug: string): ProjectEntry | undefined`.

- [ ] **Step 1: Write `src/site.ts`**

```ts
export const SITE = {
  name: 'Lee Young',
  title: 'AI & Automation Engineer',
  email: 'lee_young@live.com',
  location: 'Batu Pahat, Johor',
  linkedin: 'https://www.linkedin.com/in/lee-young-229116224',
  github: 'https://github.com/TODO_GITHUB', // replace when username provided
  resumeUrl: '/resume.pdf',
  tagline: 'Agentic AI, Intelligent Document Processing, and RPA that turn unstructured files into finished, ERP-synced work.',
} as const;
```

- [ ] **Step 2: Write `src/content.config.ts`**

```ts
import { defineCollection, z } from 'astro:content';
import { glob, file } from 'astro/loaders';

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    tagline: z.string(),          // short mono tag, e.g. "Agentic AI · LLMs · Python"
    summary: z.string(),          // one-line for the tile
    metric: z.string().optional(),// e.g. "95%"
    featured: z.boolean().default(true),
    order: z.number(),
    span: z.enum(['1', '2']).default('1'),  // bento column span
    row: z.enum(['1', '2']).default('1'),   // bento row span
    glow: z.enum(['amber', 'violet', 'none']).default('none'),
    repo: z.string().url().optional(),
  }),
});

const experience = defineCollection({
  loader: file('./src/content/experience.json'),
  schema: z.object({
    role: z.string(),
    org: z.string(),
    period: z.string(),
    detail: z.string().optional(),
    kind: z.enum(['work', 'education']).default('work'),
    order: z.number(),
  }),
});

export const collections = { projects, experience };
```

- [ ] **Step 3: Write `src/content/experience.json`**

```json
[
  { "id": "sl", "order": 1, "kind": "work", "role": "Senior AI Software Engineer", "org": "SL Information System Sdn. Bhd. · 03/2026 — Present", "detail": "Engineer autonomous Finance AI Agents, Agentic sales-order workflows with human-in-the-loop, and integrated analytics dashboards. 99.9% uptime." },
  { "id": "cr", "order": 2, "kind": "work", "role": "Application Consultant", "org": "CR Digital Sdn Bhd · 07/2023 — 02/2026", "detail": "Architected IDP (LLM+OCR) pipelines at 95% accuracy and backend automation lifting efficiency 90%; led projects to 100% UAT pass." },
  { "id": "meta", "order": 3, "kind": "work", "role": "AI Intern — R&D & Data Analytics", "org": "Meta Research Sdn Bhd · 10/2022 — 04/2023", "detail": "Built RESTful APIs for Label Studio, ML business analysis, and computer-vision annotation for retail object detection." },
  { "id": "uum", "order": 4, "kind": "education", "role": "BSc (Hons) Information Technology — Intelligent Systems / AI", "org": "Universiti Utara Malaysia · 2019 — 2023", "detail": "" }
]
```

- [ ] **Step 4: Write the five project markdown files**

`src/content/projects/finance-ai-agent.md`:
```markdown
---
title: Autonomous Enterprise Finance AI Agent
tagline: Agentic AI · Core LLMs · Python
summary: Reads transaction docs, runs variance analysis & SOX testing, and generates leadership-ready Excel/PDF reports.
metric: "+20%"
featured: true
order: 1
span: "2"
row: "2"
glow: violet
---

## Problem
Finance teams spent days manually reading transaction documents, running variance
analysis and SOX compliance testing, and hand-formatting leadership reports.

## What I built
An autonomous Finance AI Agent that ingests raw multi-format files, understands
complex context via LLM reasoning, and dynamically generates tailor-made financial
reports (Excel/PDF) matching strict leadership layouts. It automates variance
analysis, ledger reconciliations, journal entries, and SOX testing, and drives an
Agentic sales-order lifecycle with human-in-the-loop validation and ERP sync.

## Result
Accelerated executive approval workflows by **20%** via a secure WebAuthn biometric
authentication layer, while maintaining enterprise-grade reliability.
```

`src/content/projects/delivery-order-ocr.md`:
```markdown
---
title: Intelligent Delivery Order OCR & LLM Pipeline
tagline: Computer Vision · IDP · Data Engineering
summary: Telegram → Dify → Activepieces → SQL Accounting. Eliminated manual GRN & PI creation.
metric: "95%"
featured: true
order: 2
span: "1"
row: "1"
glow: amber
---

## Problem
Manufacturing clients manually created Goods Received Notes (GRN) and Purchase
Invoices (PI) from inbound delivery documents — slow and error-prone.

## What I built
A fully automated inbound delivery data-extraction pipeline: Telegram intake, Dify
for OCR/LLM processing, and Activepieces for real-time API synchronization with core
SQL Accounting software.

## Result
Reached **95%** data-extraction accuracy on highly complex PDFs and removed manual
GRN/PI creation entirely.
```

`src/content/projects/sales-lifecycle-api.md`:
```markdown
---
title: High-Throughput Sales Lifecycle API Orchestration
tagline: Backend Architecture · RPA
summary: High-availability API sync for sales registration/cancellation in IFCA property systems.
featured: true
order: 3
span: "1"
row: "1"
glow: none
---

## Problem
Sales registration and cancellation data drifted between systems, causing entry
errors and latency in IFCA property-management workflows.

## What I built
A high-availability API synchronization pipeline that seamlessly updates sales
registration and cancellation data across core IFCA systems.

## Result
Minimized data-entry errors and reduced processing latency across the sales lifecycle.
```

`src/content/projects/bank-recon-ad-onboarding.md`:
```markdown
---
title: Bank Reconciliation & Active Directory Onboarding Automation
tagline: RPA · Automation · Active Directory
summary: Architected backend pipelines for reconciliations and AD user onboarding.
metric: "90%"
featured: true
order: 4
span: "2"
row: "1"
glow: amber
---

## Problem
Repetitive back-office processes — bank reconciliations and Active Directory user
onboarding — consumed significant engineering and operations time.

## What I built
Backend automation pipelines for complex business processes, bank reconciliations,
and Active Directory onboarding, built from highly reusable workflow components.

## Result
Boosted enterprise operational efficiency by **90%** and reduced post-deployment
support tickets through exhaustive design specs.
```

`src/content/projects/retail-cv-analytics.md`:
```markdown
---
title: Retail Computer Vision & Data Analytics
tagline: ML · Computer Vision
summary: Object-detection annotation and ML business analysis for large-scale retail.
featured: true
order: 5
span: "1"
row: "1"
glow: none
---

## Problem
Large-scale retail environments needed high-accuracy object detection and actionable
analytics from store-layout data.

## What I built
High-throughput RESTful APIs for Label Studio, precision computer-vision annotation
for object-detection pipelines, and ML-driven business data analysis.

## Result
Enabled seamless AI data ingestion and delivered actionable insights for retail
decision-making.
```

- [ ] **Step 5: Write the failing test `src/lib/projects.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { featuredProjects, projectBySlug, type ProjectEntry } from './projects';

const make = (id: string, order: number, featured = true): ProjectEntry =>
  ({ id, slug: id, collection: 'projects', data: { order, featured } } as unknown as ProjectEntry);

describe('featuredProjects', () => {
  it('returns only featured, sorted by order', () => {
    const all = [make('c', 3), make('a', 1), make('b', 2, false)];
    const result = featuredProjects(all);
    expect(result.map((p) => p.id)).toEqual(['a', 'c']);
  });
});

describe('projectBySlug', () => {
  it('finds by slug or returns undefined', () => {
    const all = [make('finance-ai-agent', 1)];
    expect(projectBySlug(all, 'finance-ai-agent')?.id).toBe('finance-ai-agent');
    expect(projectBySlug(all, 'nope')).toBeUndefined();
  });
});
```

- [ ] **Step 6: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot find module `./projects`.

- [ ] **Step 7: Write `src/lib/projects.ts`**

```ts
import type { CollectionEntry } from 'astro:content';

export type ProjectEntry = CollectionEntry<'projects'>;

export function featuredProjects(all: ProjectEntry[]): ProjectEntry[] {
  return all.filter((p) => p.data.featured).sort((a, b) => a.data.order - b.data.order);
}

export function projectBySlug(all: ProjectEntry[], slug: string): ProjectEntry | undefined {
  return all.find((p) => p.id === slug);
}
```

- [ ] **Step 8: Run the test to verify it passes**

Run: `npm test`
Expected: PASS (2 tests).

- [ ] **Step 9: Verify content types compile**

Run: `npm run check`
Expected: no content-collection type errors.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "feat: add content collections, site constants, and project helpers"
```

---

## Task 4: Nav + Footer components

**Files:**
- Create: `src/components/Nav.astro`, `src/components/Footer.astro`

**Interfaces:**
- Consumes: `SITE` from `src/site.ts`.
- Produces: `<Nav />` (fixed glass header with anchor links + Resume button) and `<Footer />`. Both take no props.

- [ ] **Step 1: Write `src/components/Nav.astro`**

```astro
---
import { SITE } from '../site.ts';
const links = [
  { href: '/#demos', label: 'Live Demos' },
  { href: '/#work', label: 'Work' },
  { href: '/#exp', label: 'Experience' },
  { href: '/#contact', label: 'Contact' },
];
---
<nav>
  <div class="wrap bar">
    <a class="logo" href="/">Lee Young<span class="chip">AI.eng</span></a>
    <div class="links">
      {links.map((l) => <a href={l.href} data-nav={l.href}>{l.label}</a>)}
    </div>
    <a class="btn btn-ghost resume" href={SITE.resumeUrl}>Resume ↗</a>
  </div>
</nav>
<style>
  nav{position:fixed;top:0;left:0;right:0;z-index:50;backdrop-filter:blur(12px);background:rgba(250,243,232,.75);border-bottom:1px solid var(--border)}
  .bar{display:flex;align-items:center;justify-content:space-between;height:62px}
  .logo{font-family:var(--font-head);font-weight:700;font-size:19px;display:flex;align-items:center;gap:8px}
  .chip{font-family:var(--font-mono);font-size:11px;color:#fff;background:var(--ink);padding:2px 7px;border-radius:6px}
  .links{display:flex;gap:30px;font-size:14.5px;color:var(--muted)}
  .links a:hover,.links a[aria-current="true"]{color:var(--ink)}
  .resume{padding:8px 16px;font-size:14px;min-height:auto}
  @media(max-width:720px){.links{display:none}}
</style>
```

- [ ] **Step 2: Write `src/components/Footer.astro`**

```astro
---
import { SITE } from '../site.ts';
---
<footer>
  <div class="wrap">{SITE.name} · {SITE.title} · {SITE.location} · Space Grotesk × DM Sans × JetBrains Mono</div>
</footer>
<style>
  footer{padding:40px 0;text-align:center;color:var(--muted);font-size:13px;border-top:1px solid var(--border);position:relative;z-index:1}
</style>
```

- [ ] **Step 3: Temporarily render both on the home page to verify**

In `src/pages/index.astro`, import and place `<Nav />` above the heading and `<Footer />` below. Run: `npm run build`. Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: add Nav and Footer components"
```

---

## Task 5: Hero + animated IDP pipeline art

**Files:**
- Create: `src/components/Hero.astro`, `src/components/PipelineArt.astro`

**Interfaces:**
- Consumes: `SITE`.
- Produces: `<Hero />` (no props) rendering the availability pill, eyebrow, gradient headline, sub, prompt bar, CTAs, stats, and `<PipelineArt />`.

- [ ] **Step 1: Write `src/components/PipelineArt.astro`**

```astro
---
// Animated real-project IDP pipeline (Delivery Order OCR & LLM).
const stages = [
  { ic: '📄', title: 'Ingest', sub: 'Telegram · multi-format PDF', bg: 'rgba(240,101,59,.12)' },
  { ic: '🔍', title: 'OCR + IDP', sub: 'Dify · computer vision', bg: 'rgba(245,158,11,.14)' },
  { ic: '🧠', title: 'LLM reasoning', sub: 'extract → validate → structure', bg: 'rgba(139,92,246,.14)' },
  { ic: '✅', title: 'ERP sync', sub: 'Activepieces · SQL Accounting', bg: 'rgba(13,148,136,.14)' },
];
---
<div class="hero-art">
  <span class="chip fc1">agent: reasoning…</span>
  <span class="chip fc2">GRN + PI → SQL Acc ✓</span>
  <div class="netcard">
    <div class="top"><i style="background:#f0653b"></i><i style="background:#f59e0b"></i><i style="background:#16a34a"></i><span class="mono t">delivery_order_pipeline</span></div>
    <div class="pipe">
      {stages.map((s, i) => (
        <div class="stage" style={`animation-delay:${i * 0.6}s`}>
          <div class="ic" style={`background:${s.bg}`} aria-hidden="true">{s.ic}</div>
          <div><b>{s.title}</b><span class="mono">{s.sub}</span></div>
        </div>
      ))}
    </div>
  </div>
</div>
<style>
  .hero-art{position:relative}
  .netcard{background:var(--card);border:1px solid var(--border);border-radius:22px;padding:16px;box-shadow:0 20px 50px rgba(60,45,30,.10)}
  .top{display:flex;gap:6px;padding:2px 4px 14px;align-items:center}
  .top i{width:11px;height:11px;border-radius:50%;display:inline-block}
  .top .t{margin-left:8px;font-size:11px;color:var(--muted)}
  .pipe{display:flex;flex-direction:column;gap:10px}
  .stage{display:flex;align-items:center;gap:12px;padding:11px 13px;border:1px solid var(--border);border-radius:12px;background:var(--bg2);position:relative;animation:flow 2.4s linear infinite}
  .stage .ic{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;font-size:16px;flex:0 0 auto}
  .stage b{font-family:var(--font-head);font-size:14px;display:block}
  .stage span{font-size:11px;color:var(--muted)}
  .stage::after{content:"▼";position:absolute;bottom:-14px;left:24px;font-size:10px;color:var(--coral);opacity:.6}
  .stage:last-child::after{display:none}
  @keyframes flow{0%,100%{box-shadow:0 0 0 0 rgba(240,101,59,0)}50%{box-shadow:0 0 0 3px rgba(240,101,59,.18)}}
  .chip{position:absolute;font-family:var(--font-mono);font-size:11.5px;background:var(--card);border:1px solid var(--border);padding:5px 10px;border-radius:9px;box-shadow:0 6px 16px rgba(60,45,30,.08);z-index:2}
  .fc1{top:-14px;right:-12px;color:var(--indigo)}
  .fc2{bottom:-14px;left:-14px;color:var(--teal)}
  @media(max-width:880px){.hero-art{display:none}}
</style>
```

> Note: the emoji in `PipelineArt` are decorative (`aria-hidden`), not structural icons. Replaced with Lucide SVGs in Task 13's icon pass if desired; acceptable as decorative placeholders meanwhile.

- [ ] **Step 2: Write `src/components/Hero.astro`**

```astro
---
import { SITE } from '../site.ts';
import PipelineArt from './PipelineArt.astro';
const stats = [
  { b: '95%', s: 'IDP extraction accuracy' },
  { b: '90%', s: 'ops efficiency gained' },
  { b: '99.9%', s: 'automation uptime' },
];
---
<header>
  <div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div>
  <div class="wrap grid">
    <div>
      <span class="avail"><span class="dot"></span> Open to AI &amp; Automation roles · {SITE.location}</span>
      <div class="eyebrow" style="margin-top:20px">{SITE.title}</div>
      <h1>I build <span class="grad">Agentic AI</span> that reads documents, reasons &amp; runs the workflow.</h1>
      <p class="sub">{SITE.tagline} Three of them are live below — try them now.</p>
      <div class="promptbar">
        <span class="mono">&gt;_ ask my Finance AI Agent anything</span><span class="caret"></span>
        <span class="go mono">▶ run</span>
      </div>
      <div class="cta">
        <a class="btn btn-primary" href="#demos">Try the live demos →</a>
        <a class="btn btn-ghost" href="#work">View case studies</a>
      </div>
      <div class="stats">
        {stats.map((x) => <div class="stat"><b>{x.b}</b><span>{x.s}</span></div>)}
      </div>
    </div>
    <PipelineArt />
  </div>
</header>
<style>
  header{position:relative;padding:150px 0 84px;overflow:hidden}
  .blob{position:absolute;border-radius:50%;filter:blur(80px);opacity:.55;z-index:0}
  .b1{width:480px;height:480px;background:#ffcf8a;top:-100px;left:-80px;animation:f1 16s ease-in-out infinite}
  .b2{width:420px;height:420px;background:#ffb0a0;top:20px;right:-100px;animation:f2 19s ease-in-out infinite}
  .b3{width:340px;height:340px;background:#cdb8ff;bottom:-150px;left:38%;animation:f1 22s ease-in-out infinite}
  @keyframes f1{50%{transform:translate(40px,-30px) scale(1.1)}}
  @keyframes f2{50%{transform:translate(-40px,30px) scale(1.08)}}
  .grid{position:relative;z-index:1;display:grid;grid-template-columns:1.12fr .88fr;gap:40px;align-items:center}
  @media(max-width:880px){.grid{grid-template-columns:1fr}}
  h1{font-size:clamp(2.5rem,5.6vw,4.3rem);font-weight:700;max-width:16ch;margin:20px 0 20px}
  .sub{font-size:clamp(1rem,2vw,1.2rem);color:var(--muted);max-width:52ch;margin-bottom:24px}
  .promptbar{display:flex;align-items:center;gap:10px;background:var(--card);border:1px solid var(--border);border-radius:14px;padding:10px 12px;max-width:460px;margin-bottom:26px;box-shadow:0 8px 24px rgba(60,45,30,.06)}
  .promptbar .mono{color:var(--muted);font-size:13.5px}
  .caret{width:2px;height:16px;background:var(--coral);animation:blink 1s step-end infinite}
  @keyframes blink{50%{opacity:0}}
  .go{margin-left:auto;background:var(--ink);color:#fff;border-radius:9px;padding:7px 12px;font-size:12px}
  .cta{display:flex;gap:14px;flex-wrap:wrap}
  .stats{display:flex;gap:30px;margin-top:44px;flex-wrap:wrap}
  .stat b{font-family:var(--font-head);font-size:28px;display:block}
  .stat span{color:var(--muted);font-size:12.5px}
  .avail{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--muted);border:1px solid var(--border);padding:6px 13px;border-radius:100px;background:rgba(255,255,255,.6)}
  .dot{width:8px;height:8px;border-radius:50%;background:#16a34a;box-shadow:0 0 0 0 rgba(22,163,74,.5);animation:pulse 2s infinite}
  @keyframes pulse{70%{box-shadow:0 0 0 8px rgba(22,163,74,0)}}
</style>
```

- [ ] **Step 3: Render `<Hero />` on the home page, build to verify**

Swap the placeholder heading in `src/pages/index.astro` for `<Hero />`. Run: `npm run build`. Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: add Hero and animated IDP pipeline art"
```

---

## Task 6: Demos section (Demo 01 teaser + Demo 02/03 mini cards)

**Files:**
- Create: `src/components/DemoCard.astro`, `src/components/DemosSection.astro`

**Interfaces:**
- Produces: `<DemosSection />` (no props) rendering the `#demos` section: a large Demo 01 teaser card (terminal-style, links to `/demos/ask-my-agent`) plus two mini demo cards linking to `/demos/idp` and `/demos/automation-blueprint`.
- `<DemoCard />` props: `{ slug: string; badge: string; accent: 'coral' | 'amber' | 'violet' | 'teal'; title: string; desc: string; }`.

- [ ] **Step 1: Write `src/components/DemoCard.astro`**

```astro
---
interface Props { slug: string; badge: string; accent: 'coral'|'amber'|'violet'|'teal'; title: string; desc: string; }
const { slug, badge, accent, title, desc } = Astro.props;
const c = { coral:'--coral', amber:'--amber', violet:'--violet', teal:'--teal' }[accent];
---
<a class="card mini reveal" href={`/demos/${slug}`}>
  <span class="badge" style={`color:var(${c});border-color:color-mix(in srgb, var(${c}) 30%, transparent);background:color-mix(in srgb, var(${c}) 8%, transparent)`}>● {badge}</span>
  <h3>{title}</h3>
  <p>{desc}</p>
  <span class="run mono">▶ open demo →</span>
</a>
<style>
  .card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:24px;box-shadow:0 8px 24px rgba(60,45,30,.05);display:block;transition:transform .25s,border-color .25s}
  .card:hover{transform:translateY(-4px);border-color:rgba(240,101,59,.5)}
  .badge{display:inline-flex;align-items:center;gap:7px;font-family:var(--font-mono);font-size:11px;letter-spacing:.1em;text-transform:uppercase;padding:5px 11px;border-radius:100px;border:1px solid}
  h3{font-size:18px;margin:12px 0 6px;font-weight:600}
  p{color:var(--muted);font-size:14px}
  .run{display:inline-block;color:var(--coral);font-size:12.5px;margin-top:14px}
</style>
```

- [ ] **Step 2: Write `src/components/DemosSection.astro`**

```astro
---
import DemoCard from './DemoCard.astro';
---
<section id="demos">
  <div class="wrap">
    <div class="head reveal">
      <span class="eyebrow">// live · real inference · zero setup</span>
      <h2>Don't read about my AI work — <span class="grad">use it.</span></h2>
      <p>Each demo mirrors a system I've shipped in production. No sign-up, no API key. Rate-limited and abuse-guarded so it stays free.</p>
    </div>
    <div class="grid">
      <a class="card feature reveal" href="/demos/ask-my-agent">
        <span class="badge">● Demo 01 — Agentic RAG</span>
        <h3>Ask my Finance AI Agent</h3>
        <p class="muted">Grounded in my real projects &amp; experience.</p>
        <div class="term">
          <div class="bar"><i style="background:#f0653b"></i><i style="background:#f59e0b"></i><i style="background:#16a34a"></i><span class="mono t">finance-agent · llm · rag</span></div>
          <div class="body">
            <div class="msg u">What's your most impactful automation?</div>
            <div class="msg a">At CR Digital I built an <b>IDP pipeline (LLM + OCR)</b> that hit <span class="mono">95%</span> extraction accuracy on complex PDFs, and backend automation that lifted ops efficiency <span class="mono">90%</span>. Want the architecture?</div>
          </div>
        </div>
        <span class="run mono">▶ open the live demo →</span>
      </a>
      <div class="minis">
        <DemoCard slug="idp" badge="Demo 02 — IDP" accent="amber" title="Document → structured data" desc="Paste an invoice / delivery order — watch it extract clean JSON." />
        <DemoCard slug="automation-blueprint" badge="Demo 03 — Agent" accent="violet" title="Workflow → automation blueprint" desc="Describe a manual task; get a runnable n8n / Activepieces plan." />
      </div>
    </div>
  </div>
</section>
<style>
  section{padding:84px 0;position:relative;z-index:1}
  .head{margin-bottom:42px}
  .head h2{font-size:clamp(1.9rem,4vw,2.7rem);font-weight:600;margin:12px 0 10px}
  .head p{color:var(--muted);max-width:58ch}
  .grid{display:grid;grid-template-columns:1.5fr 1fr;gap:20px}
  @media(max-width:820px){.grid{grid-template-columns:1fr}}
  .card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:24px;box-shadow:0 8px 24px rgba(60,45,30,.05);display:block;transition:transform .25s,border-color .25s}
  .card:hover{transform:translateY(-4px);border-color:rgba(240,101,59,.5)}
  .feature h3{font-size:21px;font-weight:600;margin-top:14px}
  .muted{color:var(--muted);font-size:14px}
  .badge{display:inline-flex;align-items:center;gap:7px;font-family:var(--font-mono);font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--coral);border:1px solid rgba(240,101,59,.28);background:rgba(240,101,59,.07);padding:5px 11px;border-radius:100px}
  .term{margin-top:16px;background:var(--bg2);border:1px solid var(--border);border-radius:13px;overflow:hidden}
  .bar{display:flex;align-items:center;gap:6px;padding:9px 12px;border-bottom:1px solid var(--border);background:#f4ead9}
  .bar i{width:10px;height:10px;border-radius:50%}
  .bar .t{margin-left:8px;font-size:11.5px;color:var(--muted)}
  .body{padding:14px;font-size:14px}
  .msg{padding:10px 13px;border-radius:11px;margin-bottom:9px;max-width:92%}
  .msg.u{background:rgba(91,75,232,.10);border:1px solid rgba(91,75,232,.25);margin-left:auto}
  .msg.a{background:#fff;border:1px solid var(--border)}
  .msg.a .mono{color:var(--coral)}
  .run{display:inline-block;color:var(--coral);font-size:12.5px;margin-top:14px}
  .minis{display:flex;flex-direction:column;gap:20px}
</style>
```

- [ ] **Step 3: Render `<DemosSection />` on the home page, build to verify**

Add `<DemosSection />` under `<Hero />` in `src/pages/index.astro`. Run: `npm run build`. Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: add demos section with Demo 01 teaser and mini demo cards"
```

---

## Task 7: Bento work grid from content

**Files:**
- Create: `src/components/ProjectTile.astro`, `src/components/BentoGrid.astro`

**Interfaces:**
- Consumes: `getCollection('projects')`, `featuredProjects` (Task 3).
- Produces: `<BentoGrid />` (no props) rendering the `#work` section. `<ProjectTile />` props: `{ project: ProjectEntry }`.

- [ ] **Step 1: Write `src/components/ProjectTile.astro`**

```astro
---
import type { ProjectEntry } from '../lib/projects.ts';
interface Props { project: ProjectEntry }
const { project } = Astro.props;
const { data } = project;
const cls = ['card', 'proj', `span-${data.span}`, `row-${data.row}`, data.glow !== 'none' ? `glow-${data.glow}` : '', 'reveal'].filter(Boolean).join(' ');
---
<a class={cls} href={`/work/${project.id}`}>
  <span class="tag mono">{data.tagline}</span>
  <h3>{data.title}</h3>
  <p>{data.summary}{data.metric && <> <span class="metric">{data.metric}</span></>}</p>
</a>
<style>
  .card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:24px;box-shadow:0 8px 24px rgba(60,45,30,.05);display:flex;flex-direction:column;justify-content:flex-end;transition:transform .25s,border-color .25s,box-shadow .25s}
  .card:hover{transform:translateY(-4px);border-color:rgba(240,101,59,.5);box-shadow:0 16px 36px rgba(60,45,30,.10)}
  .span-2{grid-column:span 2}
  .row-2{grid-row:span 2}
  .glow-amber{background:radial-gradient(120% 120% at 100% 0%,rgba(245,158,11,.14),transparent 55%),var(--card)}
  .glow-violet{background:radial-gradient(120% 120% at 0% 100%,rgba(139,92,246,.14),transparent 55%),var(--card)}
  .tag{font-size:11px;color:var(--muted)}
  h3{font-size:19px;font-weight:600;margin:6px 0}
  p{color:var(--muted);font-size:13.5px}
  .metric{font-family:var(--font-head);font-weight:700;color:var(--coral)}
  @media(max-width:820px){.span-2{grid-column:span 2}.row-2{grid-row:auto}}
  @media(max-width:520px){.span-2{grid-column:auto}}
</style>
```

- [ ] **Step 2: Write `src/components/BentoGrid.astro`**

```astro
---
import { getCollection } from 'astro:content';
import { featuredProjects } from '../lib/projects.ts';
import ProjectTile from './ProjectTile.astro';
const projects = featuredProjects(await getCollection('projects'));
---
<section id="work">
  <div class="wrap">
    <div class="head reveal">
      <span class="eyebrow">// selected engineering projects</span>
      <h2>Case studies &amp; shipped systems</h2>
      <p>Click any tile for the problem, the architecture, and the measurable result.</p>
    </div>
    <div class="bento">
      {projects.map((p) => <ProjectTile project={p} />)}
    </div>
  </div>
</section>
<style>
  section{padding:84px 0;position:relative;z-index:1}
  .head{margin-bottom:42px}
  .head h2{font-size:clamp(1.9rem,4vw,2.7rem);font-weight:600;margin:12px 0 10px}
  .head p{color:var(--muted);max-width:58ch}
  .bento{display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:198px;gap:18px}
  @media(max-width:820px){.bento{grid-template-columns:1fr 1fr}}
  @media(max-width:520px){.bento{grid-template-columns:1fr}}
</style>
```

- [ ] **Step 3: Render `<BentoGrid />`, build to verify all 5 tiles appear**

Add `<BentoGrid />` under `<DemosSection />`. Run: `npm run build`. Expected: PASS; `dist/index.html` contains all five project titles.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: add bento work grid sourced from projects collection"
```

---

## Task 8: Experience timeline + skills row

**Files:**
- Create: `src/components/Experience.astro`

**Interfaces:**
- Consumes: `getCollection('experience')`.
- Produces: `<Experience />` (no props) rendering the `#exp` section: a timeline (sorted by `order`) + a static skills row.

- [ ] **Step 1: Write `src/components/Experience.astro`**

```astro
---
import { getCollection } from 'astro:content';
const items = (await getCollection('experience')).sort((a, b) => a.data.order - b.data.order);
const skills = ['Gemini · GPT · Qwen','Agentic AI','IDP','Computer Vision','Cyclone RPA','UiPath','n8n','Activepieces','Dify','Python','TypeScript','Angular','SQL','Git / GitLab'];
---
<section id="exp">
  <div class="wrap">
    <div class="head reveal"><span class="eyebrow">// experience</span><h2>The path so far</h2></div>
    <div class="tl">
      {items.map((it) => (
        <div class="item reveal">
          <div class="role">{it.data.role}</div>
          <div class="org mono">{it.data.org}</div>
          {it.data.detail && <p>{it.data.detail}</p>}
        </div>
      ))}
    </div>
    <div class="skills reveal">{skills.map((s) => <span class="mono">{s}</span>)}</div>
  </div>
</section>
<style>
  section{padding:84px 0;position:relative;z-index:1}
  .head{margin-bottom:42px}
  .head h2{font-size:clamp(1.9rem,4vw,2.7rem);font-weight:600;margin:12px 0 10px}
  .tl{position:relative;padding-left:26px}
  .tl::before{content:"";position:absolute;left:6px;top:6px;bottom:6px;width:2px;background:linear-gradient(var(--coral),transparent)}
  .item{position:relative;margin-bottom:28px}
  .item::before{content:"";position:absolute;left:-26px;top:6px;width:12px;height:12px;border-radius:50%;background:var(--coral);box-shadow:0 0 0 4px rgba(240,101,59,.15)}
  .role{font-family:var(--font-head);font-weight:600;font-size:17px}
  .org{color:var(--indigo);font-size:13.5px}
  .item p{color:var(--muted);font-size:14px;margin-top:4px}
  .skills{display:flex;flex-wrap:wrap;gap:9px;margin-top:24px}
  .skills span{font-size:12.5px;background:rgba(255,255,255,.7);border:1px solid var(--border);padding:6px 12px;border-radius:9px}
</style>
```

- [ ] **Step 2: Render `<Experience />`, build to verify**

Add `<Experience />` under `<BentoGrid />`. Run: `npm run build`. Expected: PASS; all four timeline roles present.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: add experience timeline and skills row from content"
```

---

## Task 9: Contact CTA

**Files:**
- Create: `src/components/ContactCTA.astro`

**Interfaces:**
- Consumes: `SITE`.
- Produces: `<ContactCTA />` (no props) rendering the `#contact` section with mailto + LinkedIn + Resume links.

- [ ] **Step 1: Write `src/components/ContactCTA.astro`**

```astro
---
import { SITE } from '../site.ts';
---
<section id="contact">
  <div class="wrap">
    <div class="box reveal">
      <span class="eyebrow">// let's talk</span>
      <h2>Have a role or a process<br>worth automating?</h2>
      <p>I reply within a day. Tell me what you're building and I'll tell you how I'd approach it.</p>
      <div class="cta">
        <a class="btn btn-primary" href={`mailto:${SITE.email}`}>{SITE.email} →</a>
        <a class="btn btn-ghost" href={SITE.linkedin} target="_blank" rel="noopener">LinkedIn</a>
        <a class="btn btn-ghost" href={SITE.resumeUrl}>Resume PDF</a>
      </div>
    </div>
  </div>
</section>
<style>
  section{padding:84px 0;position:relative;z-index:1}
  .box{text-align:center;background:linear-gradient(180deg,rgba(240,101,59,.10),rgba(255,255,255,.4));border:1px solid var(--border);border-radius:26px;padding:60px 24px}
  h2{font-size:clamp(2rem,5vw,3.1rem);font-weight:700;margin:14px 0 16px}
  p{color:var(--muted);max-width:46ch;margin:0 auto 28px}
  .cta{display:flex;gap:14px;justify-content:center;flex-wrap:wrap}
</style>
```

- [ ] **Step 2: Render `<ContactCTA />`, build to verify**

Add `<ContactCTA />` under `<Experience />`. Run: `npm run build`. Expected: PASS; mailto link present.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: add contact CTA section"
```

---

## Task 10: Home page assembly + client enhancement (scroll-reveal + active-nav, TDD)

**Files:**
- Modify: `src/pages/index.astro` (final assembly)
- Create: `src/scripts/enhance.ts`, `src/scripts/enhance.test.ts`

**Interfaces:**
- Consumes: all section components + `Nav`/`Footer`.
- Produces: final `/` page; `enhance.ts` exports `activeHref(sections: {id:string, top:number}[], scrollY: number, offset?: number): string` (pure, testable) and a self-invoking DOM setup guarded by `typeof document !== 'undefined'`.

- [ ] **Step 1: Write the failing test `src/scripts/enhance.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { activeHref } from './enhance';

describe('activeHref', () => {
  const sections = [
    { id: 'demos', top: 0 },
    { id: 'work', top: 800 },
    { id: 'exp', top: 1600 },
    { id: 'contact', top: 2400 },
  ];
  it('returns the last section whose top is above scrollY+offset', () => {
    expect(activeHref(sections, 100, 80)).toBe('/#demos');
    expect(activeHref(sections, 850, 80)).toBe('/#work');
    expect(activeHref(sections, 2500, 80)).toBe('/#contact');
  });
  it('defaults to the first section near the top', () => {
    expect(activeHref(sections, 0, 80)).toBe('/#demos');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot find `activeHref`.

- [ ] **Step 3: Write `src/scripts/enhance.ts`**

```ts
export interface SectionPos { id: string; top: number; }

export function activeHref(sections: SectionPos[], scrollY: number, offset = 80): string {
  let current = sections[0]?.id ?? '';
  for (const s of sections) {
    if (s.top <= scrollY + offset) current = s.id;
  }
  return `/#${current}`;
}

// DOM enhancement — runs only in the browser.
if (typeof document !== 'undefined') {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Scroll reveal
  const revealEls = document.querySelectorAll<HTMLElement>('.reveal');
  if (prefersReduced) {
    revealEls.forEach((el) => el.classList.add('in'));
  } else if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.15 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in'));
  }

  // Active nav highlight
  const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('nav [data-nav]'));
  const ids = ['demos', 'work', 'exp', 'contact'];
  const update = () => {
    const sections: SectionPos[] = ids
      .map((id) => { const el = document.getElementById(id); return el ? { id, top: el.offsetTop } : null; })
      .filter((x): x is SectionPos => x !== null);
    const active = activeHref(sections, window.scrollY);
    navLinks.forEach((a) => a.setAttribute('aria-current', a.dataset.nav === active ? 'true' : 'false'));
  };
  update();
  window.addEventListener('scroll', update, { passive: true });
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test`
Expected: PASS (all `activeHref` + `projects` tests).

- [ ] **Step 5: Write final `src/pages/index.astro`**

```astro
---
import Base from '../layouts/Base.astro';
import Nav from '../components/Nav.astro';
import Hero from '../components/Hero.astro';
import DemosSection from '../components/DemosSection.astro';
import BentoGrid from '../components/BentoGrid.astro';
import Experience from '../components/Experience.astro';
import ContactCTA from '../components/ContactCTA.astro';
import Footer from '../components/Footer.astro';
import { SITE } from '../site.ts';
---
<Base title={`${SITE.name} — ${SITE.title}`}>
  <Nav />
  <main>
    <Hero />
    <DemosSection />
    <BentoGrid />
    <Experience />
    <ContactCTA />
  </main>
  <Footer />
  <script>import '../scripts/enhance.ts';</script>
</Base>
```

- [ ] **Step 6: Build and preview to verify the full page**

Run:
```bash
npm run build
npm run preview
```
Expected: PASS; home page renders all sections top-to-bottom; scroll reveals fire; nav anchors jump.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: assemble home page with scroll-reveal and active-nav enhancement"
```

---

## Task 11: Work case-study route `/work/[slug]`

**Files:**
- Create: `src/pages/work/[slug].astro`

**Interfaces:**
- Consumes: `getCollection('projects')`, `render()` from `astro:content`, `Base`, `Nav`, `Footer`, `SITE`.
- Produces: one static page per project rendering its markdown body as the case study.

- [ ] **Step 1: Write `src/pages/work/[slug].astro`**

```astro
---
import { getCollection, render } from 'astro:content';
import Base from '../../layouts/Base.astro';
import Nav from '../../components/Nav.astro';
import Footer from '../../components/Footer.astro';

export async function getStaticPaths() {
  const projects = await getCollection('projects');
  return projects.map((project) => ({ params: { slug: project.id }, props: { project } }));
}

const { project } = Astro.props;
const { Content } = await render(project);
---
<Base title={`${project.data.title} — Lee Young`} description={project.data.summary}>
  <Nav />
  <main class="wrap article">
    <a class="back" href="/#work">← Back to work</a>
    <span class="tag mono">{project.data.tagline}</span>
    <h1>{project.data.title}</h1>
    <div class="prose"><Content /></div>
    {project.data.repo && <a class="btn btn-primary" href={project.data.repo} target="_blank" rel="noopener">View repo ↗</a>}
  </main>
  <Footer />
</Base>
<style>
  .article{padding:120px 24px 80px;max-width:760px}
  .back{color:var(--muted);font-size:14px}
  .tag{display:block;color:var(--coral);margin-top:24px}
  h1{font-size:clamp(2rem,5vw,3rem);font-weight:700;margin:8px 0 24px}
  .prose :global(h2){font-size:1.4rem;margin:28px 0 10px}
  .prose :global(p){color:var(--ink);margin-bottom:14px}
  .prose :global(strong){color:var(--coral)}
</style>
```

- [ ] **Step 2: Build and verify each project page generates**

Run: `npm run build`
Expected: PASS; `dist/work/finance-ai-agent/index.html` (and the other four) exist.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: add work case-study detail route"
```

---

## Task 12: Demo detail route `/demos/[slug]` (teasers)

**Files:**
- Create: `src/pages/demos/[slug].astro`

**Interfaces:**
- Consumes: `Base`, `Nav`, `Footer`.
- Produces: three static demo pages, each a "coming soon / how it works" teaser. `ask-my-agent` explains the full pro stack; `idp` and `automation-blueprint` explain their concepts. Plan 2 replaces `ask-my-agent`'s body with the live island.

- [ ] **Step 1: Write `src/pages/demos/[slug].astro`**

```astro
---
import Base from '../../layouts/Base.astro';
import Nav from '../../components/Nav.astro';
import Footer from '../../components/Footer.astro';

const demos = {
  'ask-my-agent': {
    title: 'Ask my Finance AI Agent',
    badge: 'Demo 01 — Agentic RAG',
    blurb: 'A retrieval-augmented, tool-calling agent grounded in my real résumé and projects.',
    stack: ['RAG grounding', 'Vector embeddings + Vectorize', 'Agentic tool-calling', 'Token streaming', 'Grounded citations', 'Guardrails / injection defense', 'Cloudflare AI Gateway (cache, analytics, fallback)', 'Workers AI — Llama 3.3'],
    status: 'Live version launching shortly — wired to Cloudflare Workers AI.',
  },
  'idp': {
    title: 'Document → structured data',
    badge: 'Demo 02 — IDP',
    blurb: 'Paste an invoice or delivery order; the model extracts clean, structured JSON — the same idea behind my 95%-accuracy production IDP pipeline.',
    stack: ['Vision/text LLM extraction', 'Schema-constrained JSON output', 'Streaming results', 'No OCR server needed'],
    status: 'Coming in Phase 2.',
  },
  'automation-blueprint': {
    title: 'Workflow → automation blueprint',
    badge: 'Demo 03 — Agent',
    blurb: 'Describe a manual task and get a runnable automation plan (steps, tools, triggers) in n8n / Activepieces style.',
    stack: ['Task decomposition', 'Tool selection reasoning', 'Structured plan output'],
    status: 'Coming in Phase 2.',
  },
} as const;

export function getStaticPaths() {
  return Object.keys(demos).map((slug) => ({ params: { slug } }));
}
const { slug } = Astro.params;
const demo = demos[slug as keyof typeof demos];
---
<Base title={`${demo.title} — Live AI Demo — Lee Young`} description={demo.blurb}>
  <Nav />
  <main class="wrap article">
    <a class="back" href="/#demos">← Back to demos</a>
    <span class="tag mono">{demo.badge}</span>
    <h1>{demo.title}</h1>
    <p class="blurb">{demo.blurb}</p>
    <div class="status mono">{demo.status}</div>
    <h2>Under the hood</h2>
    <ul class="stack">{demo.stack.map((s) => <li class="mono">{s}</li>)}</ul>
  </main>
  <Footer />
</Base>
<style>
  .article{padding:120px 24px 80px;max-width:760px}
  .back{color:var(--muted);font-size:14px}
  .tag{display:block;color:var(--coral);margin-top:24px}
  h1{font-size:clamp(2rem,5vw,3rem);font-weight:700;margin:8px 0 14px}
  .blurb{color:var(--muted);font-size:1.1rem;max-width:60ch}
  .status{display:inline-block;margin:20px 0;padding:8px 14px;border:1px solid var(--border);border-radius:100px;background:rgba(255,255,255,.6);color:var(--indigo);font-size:13px}
  h2{font-size:1.3rem;margin:24px 0 12px}
  .stack{list-style:none;display:flex;flex-wrap:wrap;gap:9px}
  .stack li{font-size:12.5px;background:rgba(255,255,255,.7);border:1px solid var(--border);padding:6px 12px;border-radius:9px}
</style>
```

- [ ] **Step 2: Build and verify the three demo pages generate**

Run: `npm run build`
Expected: PASS; `dist/demos/ask-my-agent/index.html`, `dist/demos/idp/index.html`, `dist/demos/automation-blueprint/index.html` exist.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: add demo detail teaser routes"
```

---

## Task 13: Assets, SEO polish, icon pass, Playwright a11y/smoke tests

**Files:**
- Create: `public/favicon.svg`, `public/og-image.svg`, `public/resume.pdf`, `playwright.config.ts`, `tests/e2e/site.spec.ts`
- Modify: `src/components/PipelineArt.astro` (swap decorative emoji for Lucide SVGs)

**Interfaces:**
- Produces: committed static assets + an e2e suite (`npm run test:e2e`) covering route smoke + axe accessibility + reduced-motion.

- [ ] **Step 1: Add favicon `public/favicon.svg`**

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#231d18"/><text x="32" y="42" font-family="'Space Grotesk',sans-serif" font-size="30" font-weight="700" text-anchor="middle" fill="#f0653b">LY</text></svg>
```

- [ ] **Step 2: Add `public/og-image.svg`**

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#faf3e8"/><text x="80" y="300" font-family="'Space Grotesk',sans-serif" font-size="72" font-weight="700" fill="#231d18">Lee Young</text><text x="80" y="380" font-family="'DM Sans',sans-serif" font-size="36" fill="#736a5f">AI &amp; Automation Engineer</text><text x="80" y="470" font-family="'JetBrains Mono',monospace" font-size="26" fill="#f0653b">Agentic AI · IDP · RPA — live demos</text></svg>
```

- [ ] **Step 3: Add a placeholder `public/resume.pdf`**

Run (creates a minimal valid one-line PDF placeholder to be replaced with the real résumé):
```bash
printf '%%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF' > public/resume.pdf
```
> Replace with Lee's real `Lee_Young_Resume_V2.pdf` before launch (Task 14 pre-deploy check).

- [ ] **Step 4: Swap decorative emoji in `PipelineArt.astro` for Lucide icons**

Replace the `stages` array `ic` values and the render to use `astro-icon`. Change the import and markup:
```astro
---
import { Icon } from 'astro-icon/components';
const stages = [
  { icon: 'lucide:file-text', title: 'Ingest', sub: 'Telegram · multi-format PDF', bg: 'rgba(240,101,59,.12)' },
  { icon: 'lucide:scan-text', title: 'OCR + IDP', sub: 'Dify · computer vision', bg: 'rgba(245,158,11,.14)' },
  { icon: 'lucide:brain', title: 'LLM reasoning', sub: 'extract → validate → structure', bg: 'rgba(139,92,246,.14)' },
  { icon: 'lucide:circle-check-big', title: 'ERP sync', sub: 'Activepieces · SQL Accounting', bg: 'rgba(13,148,136,.14)' },
];
---
```
And in the stage loop replace `{s.ic}` with `<Icon name={s.icon} width={18} height={18} />`.

- [ ] **Step 5: Install and configure Playwright**

Run:
```bash
npm install -D @playwright/test @axe-core/playwright
npx playwright install chromium
```

Create `playwright.config.ts`:
```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4321',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  use: { baseURL: 'http://localhost:4321' },
});
```

Add scripts to `package.json`:
```json
{
  "scripts": {
    "test:e2e": "playwright test"
  }
}
```

- [ ] **Step 6: Write `tests/e2e/site.spec.ts`**

```ts
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const routes = ['/', '/work/finance-ai-agent', '/demos/ask-my-agent'];

for (const path of routes) {
  test(`renders ${path} without serious a11y violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    const serious = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''));
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });
}

test('home has no horizontal scroll at 375px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
});

test('nav anchor jumps to work section', async ({ page }) => {
  await page.goto('/');
  await page.click('nav a[href="/#work"]');
  await expect(page.locator('#work')).toBeInViewport();
});
```

- [ ] **Step 7: Run e2e tests**

Run: `npm run test:e2e`
Expected: PASS — all routes render, no serious/critical axe violations, no 375px overflow.

> If axe reports a contrast violation, adjust the offending token usage until AA passes; do not suppress the rule.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "test: add assets, SEO/OG, Lucide icons, and Playwright a11y/smoke suite"
```

---

## Task 14: Cloudflare Pages deploy config + final verification

**Files:**
- Create: `wrangler.toml`
- Modify: `README.md` (deploy steps)

**Interfaces:**
- Produces: a deployable build + documented deploy path. No app code changes.

- [ ] **Step 1: Write `wrangler.toml`**

```toml
name = "lee-young"
compatibility_date = "2026-07-05"
pages_build_output_dir = "dist"
```

- [ ] **Step 2: Full local verification gate**

Run:
```bash
npm run check
npm test
npm run build
npm run test:e2e
```
Expected: all PASS.

- [ ] **Step 3: Pre-deploy checklist (manual)**

- [ ] Replace `public/resume.pdf` with the real résumé.
- [ ] Replace `TODO_GITHUB` in `src/site.ts` with the real GitHub username (and add `repo:` frontmatter to any project with a public repo).
- [ ] Confirm no secrets committed (`git ls-files | grep -i -E '\.env|\.dev\.vars$'` returns nothing).

- [ ] **Step 4: Deploy to Cloudflare Pages**

Run (requires `wrangler login` once):
```bash
npx wrangler pages deploy dist --project-name lee-young
```
Expected: deploy succeeds; production URL `https://lee-young.pages.dev` serves the site.

- [ ] **Step 5: Post-deploy smoke check**

- [ ] Load `https://lee-young.pages.dev`, scroll all sections, click a work tile and a demo teaser.
- [ ] Run Lighthouse (Chrome DevTools) on the deployed home page. Targets: Performance ≥ 90, Accessibility ≥ 95, SEO ≥ 95. Note any gaps as follow-ups.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: add Cloudflare Pages deploy config and finalize Phase 1 site"
```

---

## Self-Review

**1. Spec coverage (Phase 1 site scope):**
- Purpose/strategy, warm-light visual system (§4 tokens/fonts/motion) → Tasks 2, 5–9. ✓
- Hybrid navigation (single-page home + `/work/<slug>` + `/demos/<slug>`) → Tasks 4, 10, 11, 12. ✓
- Real résumé content, single source of truth → Task 3 (collections) consumed everywhere. ✓
- Three demos as teasers (Demo 01 live = Plan 2) → Tasks 6, 12. ✓
- Project structure & standards (§12): CLAUDE.md, README, `.dev.vars.example`, `src/` layout, tokens, SVG icons → Tasks 1, 2, 13. ✓
- Error handling for demos, RAG/Worker/AI Gateway/Vectorize/KV/D1/Turnstile, LLM-swap (§5, §6, §8) → **out of scope here → Plan 2** (noted in header). ✓ (intentional deferral)
- Testing & quality gates (§9): Lighthouse, a11y, reduced-motion, responsive, keyboard → Task 13 (Playwright/axe) + Task 14 (Lighthouse). ✓
- Deployment to fixed `*.pages.dev` (§5) → Task 14. ✓

**2. Placeholder scan:** No "TBD/implement later" logic steps. The only intentional placeholders are the résumé PDF and `TODO_GITHUB` GitHub username — both are real content-substitution items with explicit replacement steps in Task 14's pre-deploy checklist, matching spec §10 open items. ✓

**3. Type consistency:** `ProjectEntry` defined in Task 3 and reused in Tasks 7/11. `featuredProjects`/`projectBySlug` signatures match tests and callers. `activeHref(sections, scrollY, offset)` defined and consumed consistently in Task 10. `DemoCard` prop names (`slug/badge/accent/title/desc`) match usage in Task 6. Content schema fields (`tagline/summary/metric/featured/order/span/row/glow/repo`) match every consumer. ✓

No issues found.

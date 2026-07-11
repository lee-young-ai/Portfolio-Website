# Content Refresh (Resume V4 Sync) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring every fact on the portfolio site (owner info, experience, project case studies) back in sync with the user's resume V4, including two brand-new project case studies and a stale copy bug, with all changes flowing automatically into Demo 01's RAG-grounded chatbot.

**Architecture:** Pure content/data changes across `site.ts`, `experience.json`, and `src/content/projects/*.md`, plus a schema/token addition (`glow` enum + 2 new CSS custom properties) to support the two new project cards' accent colors, plus two one-line copy/hex fixes (`Hero.astro`, `PipelineArt.astro`). No component logic changes — `src/server/corpus.ts` already derives the RAG grounding data from these same content files at build time via `npm run generate:data`.

**Tech Stack:** Astro 5 content collections (Zod schema), existing design-token CSS system.

## Global Constraints

- Every content fact must exactly match the values given in this plan's code blocks — no paraphrasing.
- `--green` must be exactly `#16a34a` (reusing `PipelineArt.astro`'s existing hardcoded value) and `--green-text` must be exactly `#146c34`.
- `--rose` must be exactly `#db2777` and `--rose-text` must be exactly `#9d174d`.
- `webauthn-biometric-approval.md` icons must be exactly `["scan-face", "shield-check", "clipboard-check"]`; `sales-order-platform.md` icons must be exactly `["file-plus", "workflow", "send-horizontal"]` (verified against the installed `@iconify-json/lucide` package — `fingerprint` does NOT exist in this icon set, `scan-face` does).
- Final `order` values across all 7 projects: `finance-ai-agent`=1, `webauthn-biometric-approval`=2, `sales-order-platform`=3, `delivery-order-ocr`=4, `sales-lifecycle-api`=5, `bank-recon-ad-onboarding`=6, `retail-cv-analytics`=7.
- No changes to any file under `src/pages/demos/`, `src/components/Idp*.astro`, `src/components/AgentFlowTrace.astro`, `src/scripts/`, or `src/server/` (other than the auto-generated `content.generated.json`, which is a build artifact, not hand-edited) — this is a content-only change.
- Zero remaining occurrences of the string `TODO_GITHUB` and the raw hex `#16a34a` anywhere in `src/` after this plan completes.

---

### Task 1: Update all content, schema, tokens, and the two stale-copy bugs

**Files:**
- Modify: `src/site.ts`
- Modify: `src/content/experience.json`
- Modify: `src/content.config.ts`
- Modify: `src/styles/tokens.css`
- Modify: `src/content/projects/finance-ai-agent.md` (full rewrite)
- Modify: `src/content/projects/sales-lifecycle-api.md` (full rewrite)
- Modify: `src/content/projects/delivery-order-ocr.md` (one line: `order`)
- Modify: `src/content/projects/bank-recon-ad-onboarding.md` (one line: `order`)
- Modify: `src/content/projects/retail-cv-analytics.md` (one line: `order`)
- Create: `src/content/projects/webauthn-biometric-approval.md`
- Create: `src/content/projects/sales-order-platform.md`
- Modify: `src/components/PipelineArt.astro` (one line)
- Modify: `src/components/Hero.astro` (one line)

**Interfaces:**
- Consumes: nothing from other tasks — this is the only task producing content changes.
- Produces: the final content state that Task 2 visually verifies. Task 2 does not need any function signatures from this task — it only needs the 7 project `order`/`span`/`glow` values listed in the Global Constraints above.

- [ ] **Step 1: Replace the entire content of `src/site.ts`**

```ts
export const SITE = {
  name: 'Lee Young',
  title: 'AI & Automation Engineer',
  email: 'lee_young@live.com',
  location: 'Batu Pahat, Johor',
  linkedin: 'https://www.linkedin.com/in/lee-young-229116224',
  github: 'https://github.com/leeyoung0428-bunnies',
  resumeUrl: '/resume.pdf',
  tagline: 'Agentic AI, Intelligent Document Processing, and RPA that turn unstructured files into finished, ERP-synced work.',
  skills: ['Gemini · GPT · Qwen', 'Agentic AI', 'RAG', 'IDP', 'Computer Vision', 'WebAuthn', 'Cyclone RPA', 'UiPath', 'n8n', 'Activepieces', 'Dify', 'Python', 'Java', 'TypeScript', 'Angular', 'SQL / PostgreSQL', 'Cloudflare Workers', 'Claude Code', 'Git / GitLab'],
} as const;
```

- [ ] **Step 2: Replace the entire content of `src/content/experience.json`**

```json
[
  { "id": "sl", "order": 1, "kind": "work", "role": "Senior AI Software Engineer", "org": "SL Information System Sdn. Bhd. · 03/2026 — Present", "detail": "Engineered SkyRidge's LLM document-extraction module (Gemini 2.5, ~90% accuracy) and TaskGenius's WebAuthn biometric approval workflow, live with two customers. Built the Sales Order platform's order-submission flow and ERP sync (Angular, Java, PostgreSQL). Maintain 4 inherited RPA/IDP pipelines at 99.9% uptime." },
  { "id": "cr", "order": 2, "kind": "work", "role": "Application Consultant", "org": "CR Digital Sdn Bhd · 07/2023 — 02/2026", "detail": "Architected IDP (LLM+OCR) pipelines at 95% accuracy and backend automation lifting efficiency 90%; led projects to 100% UAT pass." },
  { "id": "meta", "order": 3, "kind": "work", "role": "AI Intern — R&D & Data Analytics", "org": "Meta Research Sdn Bhd · 10/2022 — 04/2023", "detail": "Built RESTful APIs for Label Studio, ML business analysis, and computer-vision annotation for retail object detection." },
  { "id": "uum", "order": 4, "kind": "education", "role": "BSc (Hons) Information Technology — Intelligent Systems / AI", "org": "Universiti Utara Malaysia · 2019 — 2023", "detail": "" }
]
```

Only the `sl` entry's `detail` value changed. `cr`, `meta`, `uum` are byte-identical to before — do not alter them.

- [ ] **Step 3: Replace the entire content of `src/content.config.ts`**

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
    icons: z.tuple([z.string(), z.string(), z.string()]),
    glow: z.enum(['coral', 'amber', 'violet', 'indigo', 'teal', 'green', 'rose']),
    repo: z.string().url().optional(),
  }),
});

const experience = defineCollection({
  loader: file('./src/content/experience.json'),
  schema: z.object({
    role: z.string(),
    org: z.string(),
    period: z.string().optional(),
    detail: z.string().optional(),
    kind: z.enum(['work', 'education']).default('work'),
    order: z.number(),
  }),
});

export const collections = { projects, experience };
```

Only the `glow` enum's value list changed (added `'green'`, `'rose'`) — everything else in this file is unchanged.

- [ ] **Step 4: Add the two new color pairs to `src/styles/tokens.css`**

Find this line (line 4):

```css
  --coral:#f0653b; --amber:#f59e0b; --violet:#8b5cf6; --indigo:#5b4be8; --teal:#0d9488;
```

Change it to:

```css
  --coral:#f0653b; --amber:#f59e0b; --violet:#8b5cf6; --indigo:#5b4be8; --teal:#0d9488; --green:#16a34a; --rose:#db2777;
```

Find this line (line 5):

```css
  --coral-text:#b23a0c; --amber-text:#9a4508; --violet-text:#6d3fd6; --teal-text:#0a6f66;
```

Change it to:

```css
  --coral-text:#b23a0c; --amber-text:#9a4508; --violet-text:#6d3fd6; --teal-text:#0a6f66; --green-text:#146c34; --rose-text:#9d174d;
```

- [ ] **Step 5: Replace the entire content of `src/content/projects/finance-ai-agent.md`**

```markdown
---
title: Autonomous Enterprise Finance AI Agent
tagline: Agentic AI · Gemini 2.5 · Python
summary: Reads transaction docs, runs variance analysis & SOX testing, and generates leadership-ready Excel/PDF reports.
metric: "90%"
featured: true
order: 1
span: "2"
row: "2"
glow: violet
icons: ["file-text", "brain", "file-check-2"]
---

## Problem
Finance teams spent days manually reading transaction documents, running variance
analysis and SOX compliance testing, and hand-formatting leadership reports.

## What I built
Engineered SkyRidge's LLM-based document-extraction module (Gemini 2.5), feeding
an autonomous Finance AI Agent that understands complex context via LLM
reasoning and dynamically generates tailor-made financial reports (Excel/PDF)
matching strict leadership layouts. Automates variance analysis, ledger
reconciliations, journal entries, and SOX testing.

## Result
Reached **90%** extraction accuracy on complex transaction documents, powering
leadership-ready reporting with enterprise-grade reliability.
```

- [ ] **Step 6: Replace the entire content of `src/content/projects/sales-lifecycle-api.md`**

```markdown
---
title: High-Throughput Sales Lifecycle API Orchestration
tagline: Backend Architecture · RPA
summary: High-availability API sync for sales registration/cancellation in IFCA property systems.
featured: true
order: 5
span: "1"
row: "1"
glow: indigo
icons: ["refresh-cw", "server", "circle-check-big"]
---

## Problem
Sales registration and commission-submission data drifted between systems,
causing entry errors and delays in IFCA property-management workflows during
peak-period surges.

## What I built
Led as project manager and engineer (2-person team, with one solution
architect) an RPA pipeline automating IFCA sales registration and sales
commission submission via customer API integration, handling 5–10
transactions/day with peak-period surges.

## Result
Minimized data-entry errors and reduced processing latency across the sales
lifecycle, sustained through high-volume peak periods.
```

- [ ] **Step 7: Renumber `order` in the three unchanged-content project files**

In `src/content/projects/delivery-order-ocr.md`, change the frontmatter line `order: 2` to `order: 4`. No other line in this file changes.

In `src/content/projects/bank-recon-ad-onboarding.md`, change the frontmatter line `order: 4` to `order: 6`. No other line in this file changes.

In `src/content/projects/retail-cv-analytics.md`, change the frontmatter line `order: 5` to `order: 7`. No other line in this file changes.

- [ ] **Step 8: Create `src/content/projects/webauthn-biometric-approval.md`**

```markdown
---
title: WebAuthn Biometric Approval Workflow
tagline: WebAuthn · Biometric Security · Enterprise SaaS
summary: Passwordless biometric authentication securing high-stakes document approvals in production.
featured: true
order: 2
span: "2"
row: "1"
glow: rose
icons: ["scan-face", "shield-check", "clipboard-check"]
---

## Problem
High-stakes document approvals — insurance claims, legal contracts — needed
stronger-than-password identity assurance without slowing down the approval
flow.

## What I built
Enhanced and implemented a WebAuthn biometric authentication module within
TaskGenius, covering solution design, testing, and customer-facing demos for
secure, passwordless document sign-off.

## Result
Live in production with one customer for claims processing; piloting with a
second customer for biometric legal-contract execution.
```

- [ ] **Step 9: Create `src/content/projects/sales-order-platform.md`**

```markdown
---
title: Sales Order Automation Platform
tagline: Angular · Java · PostgreSQL
summary: Order-submission form, approval logic, and ERP sync with automated notifications.
featured: true
order: 3
span: "1"
row: "1"
glow: green
icons: ["file-plus", "workflow", "send-horizontal"]
---

## Problem
Enterprise sales teams needed a single system to submit, approve, and sync
sales orders into ERP without manual re-entry or missed notifications.

## What I built
Built the order-submission form and contributed to approval logic, ERP
synchronization, and automated SMTP notifications on a team-built platform
(Angular/TypeScript frontend, Java backend, PostgreSQL).

## Result
Replaced manual order intake with one automated pipeline from submission
through approval to ERP sync.
```

- [ ] **Step 10: Fix the hardcoded hex in `src/components/PipelineArt.astro`**

Find (line 15, inside a larger line — only the third `<i>` tag's style attribute changes):

```astro
<div class="top"><i style="background:var(--coral)"></i><i style="background:var(--amber)"></i><i style="background:#16a34a"></i><span class="mono t">delivery_order_pipeline</span></div>
```

Change to:

```astro
<div class="top"><i style="background:var(--coral)"></i><i style="background:var(--amber)"></i><i style="background:var(--green)"></i><span class="mono t">delivery_order_pipeline</span></div>
```

- [ ] **Step 11: Fix the stale demo count in `src/components/Hero.astro`**

Find:

```astro
      <p class="sub">{SITE.tagline} Three of them are live below — try them now.</p>
```

Change to:

```astro
      <p class="sub">{SITE.tagline} Two of them are live below — try them now.</p>
```

- [ ] **Step 12: Build**

Run: `npm run build`

Expected: build succeeds, 11 pages generated (9 before + 2 new `/work/webauthn-biometric-approval` and `/work/sales-order-platform` pages). The `prebuild` script's `generate:data` step must print `7 projects, 4 experience entries, 18 skills.` — if it prints a different project or skill count, an earlier step was skipped or mistyped; go back and check.

- [ ] **Step 13: Run the full unit test suite (regression check)**

Run: `npm test`

Expected: all existing tests still pass (105 at time of writing) — this task touches no server-side logic, only content and one CSS custom property reference.

- [ ] **Step 14: Grep-verify the two cleanup targets are gone**

Run: `grep -rn "TODO_GITHUB" src/` — expected: no output (zero matches).

Run: `grep -rn "#16a34a" src/` — expected: no output (zero matches).

- [ ] **Step 15: Commit**

```bash
git add src/site.ts src/content/experience.json src/content.config.ts src/styles/tokens.css src/content/projects/finance-ai-agent.md src/content/projects/sales-lifecycle-api.md src/content/projects/delivery-order-ocr.md src/content/projects/bank-recon-ad-onboarding.md src/content/projects/retail-cv-analytics.md src/content/projects/webauthn-biometric-approval.md src/content/projects/sales-order-platform.md src/components/PipelineArt.astro src/components/Hero.astro
git commit -m "feat: sync site content with resume V4 (new role details, 2 new projects)

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

### Task 2: Verify bento grid packing and RAG corpus propagation

**Files:**
- Modify (only if verification finds a packing problem): `order`/`span`/`row` frontmatter fields in one or more files under `src/content/projects/*.md` (the same files Task 1 touched — no new files).

**Interfaces:**
- Consumes: the 7 project files' `order`/`span`/`row`/`glow` values from Task 1 (see Global Constraints for the exact target `order` sequence).
- Produces: nothing consumed by a later task — this is the last task.

- [ ] **Step 1: Start a local preview server**

```bash
npm run build && npx astro preview --port 5400
```

Leave it running in the background for the remaining steps.

- [ ] **Step 2: Screenshot the bento grid (`#work` section) at 1280px, 820px, and 375px**

Write a throwaway Playwright script (outside the repo, delete when done) that navigates to `http://localhost:5400/`, scrolls the `#work` section into view (with a short wait to trigger `.reveal` animations), and screenshots it at all three widths.

- [ ] **Step 3: Verify full packing with no trailing gap at 1280px**

Look at the 1280px screenshot. Confirm: the grid reads as complete rows with no visible empty cell/gap at the end (per the plan's cell-budget math: hero=4 cells, `webauthn-biometric-approval`=2 cells, `bank-recon-ad-onboarding`=2 cells, the remaining 4 tiles=4 cells, total=12 cells=exactly 4 full rows of 3 columns). Also confirm no two tiles that are visually adjacent (touching edge, same row or column) share the same `glow` color.

If there IS a gap or an unwanted adjacency: adjust the `order` value(s) of the affected project file(s) in `src/content/projects/` (same files from Task 1, do not create new files), rebuild (`npm run build`), and re-screenshot until the grid is fully packed with no color clashes. Record what you changed and why in your task report.

- [ ] **Step 4: Verify no horizontal overflow at 375px and correct column collapse**

Using the same script, confirm `document.documentElement.scrollWidth === document.documentElement.clientWidth` (zero horizontal overflow) at 375px width, and that the grid has collapsed to a single column per the existing `@media(max-width:520px)` rule in `BentoGrid.astro` (unchanged by this plan — just confirming the new tile count doesn't break it).

- [ ] **Step 5: Verify the RAG corpus picked up the new content**

Run: `grep -o '"SkyRidge[^"]*"\|"TaskGenius[^"]*"\|"WebAuthn[^"]*"' src/server/data/content.generated.json`

Expected: at least one match for each of `SkyRidge`, `TaskGenius`, and `WebAuthn` (the exact surrounding text doesn't matter — this just confirms the new project bodies made it into the generated corpus file that `src/server/corpus.ts` reads at request time, without needing to invoke the live LLM).

- [ ] **Step 6: Clean up**

Stop the preview server (`npm run preview` process on port 5400) and delete the throwaway Playwright script and any screenshots it wrote.

- [ ] **Step 7: Commit (only if Step 3 required an `order` adjustment)**

If no files changed in Step 3, skip this commit — Task 1's commit already covers everything and there's nothing new to commit.

If Step 3 required changing one or more `order` values:

```bash
git add src/content/projects/
git commit -m "fix: adjust project order for full bento grid packing

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

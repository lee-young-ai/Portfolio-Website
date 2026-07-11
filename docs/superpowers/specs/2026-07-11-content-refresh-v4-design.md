# Content Refresh (Resume V4 Sync) — Design Spec

**Date:** 2026-07-11
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

The user's resume was updated to V4 (new Senior AI Software Engineer role details, richer skills list, real GitHub URL, two pieces of work with no site representation). The portfolio site's content — `site.ts`, `experience.json`, and the project case studies — has drifted out of sync with the resume, and one piece of home-page copy (Hero's "Three of them are live below") is a stale factual error left over from hiding Demo 03 earlier. This refresh brings the whole site's content back in line with the resume, including Demo 01's RAG-grounded chatbot, which is auto-generated from this same content and therefore updates for free.

**Success criteria:** every fact on the site (skills, experience, project claims, links) matches the resume; Demo 01's chatbot answers reflect the same facts (verified by asking it about the new role/projects); no stale or contradictory copy remains; the bento grid still reads as fully-packed with no trailing empty-space gaps.

## 2. Scope

**In scope:**
- `src/site.ts` — fix the `github` placeholder, expand `skills`.
- `src/content/experience.json` — enrich the SL Information System entry's `detail`.
- `src/content/projects/finance-ai-agent.md` — rewrite to remove the WebAuthn tie-in (now its own project) and correct the metric.
- `src/content/projects/sales-lifecycle-api.md` — rewrite body to match the resume's PM/commission-submission specifics.
- `src/content/projects/delivery-order-ocr.md`, `bank-recon-ad-onboarding.md`, `retail-cv-analytics.md` — renumber `order` only (content already accurate).
- Two new project files: `webauthn-biometric-approval.md`, `sales-order-platform.md`.
- `src/content.config.ts` — add `green` and `rose` to the `glow` enum.
- `src/styles/tokens.css` — add `--green`/`--green-text` and `--rose`/`--rose-text`.
- `src/components/PipelineArt.astro` — replace hardcoded `#16a34a` with `var(--green)` (bonus cleanup: this exact value already existed as an unconverted raw hex, flagged in an earlier review as a candidate for cleanup).
- `src/components/Hero.astro` — fix "Three of them are live below" → "Two of them are live below".

**Explicitly out of scope:**
- No changes to Demo 01/Demo 02's own code — `corpus.ts` already builds the RAG grounding data from `projects`, `experience`, and `site.ts` at build time, so content changes here propagate automatically.
- No new "portfolio site itself" project card (considered, declined by user).
- No visual redesign of `ProjectTile.astro` or `BentoGrid.astro` beyond the data-driven span/order changes below — the existing flow-strip/glow system already supports arbitrary colors and spans.
- No changes to `public/resume.pdf` (already updated to V4 in a prior task).

## 3. Design

### 3.1 `src/site.ts`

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

Only `github` and `skills` change; `tagline` stays (still accurate).

### 3.2 `src/content/experience.json`

The `sl` entry's `detail` is replaced (role/org/order unchanged):

```
"Engineered SkyRidge's LLM document-extraction module (Gemini 2.5, ~90% accuracy) and TaskGenius's WebAuthn biometric approval workflow, live with two customers. Built the Sales Order platform's order-submission flow and ERP sync (Angular, Java, PostgreSQL). Maintain 4 inherited RPA/IDP pipelines at 99.9% uptime."
```

`cr`, `meta`, `uum` entries are unchanged — already accurate against the resume.

### 3.3 Project case studies

**`finance-ai-agent.md`** — full rewrite (frontmatter `metric` changes `"+20%"` → `"90%"`; `tagline` changes to mention Gemini 2.5; `order`/`span`/`row`/`glow`/`icons` unchanged):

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

**`sales-lifecycle-api.md`** — body rewrite to match the resume's PM/commission-submission specifics (`order` changes `3` → `5`; `tagline`/`span`/`row`/`glow`/`icons` unchanged):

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

**`delivery-order-ocr.md`, `bank-recon-ad-onboarding.md`, `retail-cv-analytics.md`** — content already accurate; only `order` changes: `2→4`, `4→6`, `5→7` respectively. No other fields change.

### 3.4 New project files

**`src/content/projects/webauthn-biometric-approval.md`**:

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

**`src/content/projects/sales-order-platform.md`**:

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

Icon names verified against the installed `@iconify-json/lucide` package: `scan-face`, `shield-check`, `clipboard-check`, `file-plus`, `workflow`, `send-horizontal` all exist (checked directly, not guessed — `fingerprint` was tried first and does not exist in this icon set, hence `scan-face`).

### 3.5 Schema and design tokens

`src/content.config.ts` — `glow` enum gains two values:

```ts
glow: z.enum(['coral', 'amber', 'violet', 'indigo', 'teal', 'green', 'rose']),
```

`src/styles/tokens.css` — two new color pairs, inserted alongside the existing accent tokens:

```css
--green:#16a34a; --rose:#db2777;
--green-text:#146c34; --rose-text:#9d174d;
```

`--green` intentionally reuses the exact value already hardcoded in `PipelineArt.astro`'s third status dot (`#16a34a`) — see 3.6. Both new colors were chosen to sit in the two largest unused hue gaps in the existing 5-color palette (green ~142°, between amber's 38° and teal's 175°; rose ~330°, between violet's 258° and coral's 14°), keeping every project tile visually distinct. Both `-text` variants are AA-contrast-verified against `--bg`/`--card`, consistent with the existing `coral-text`/`amber-text`/`violet-text`/`teal-text` pattern (added for design-system consistency even though `ProjectTile.astro`'s glow icons use the base color, not the `-text` variant, matching how `--indigo` already has no `-text` counterpart today).

### 3.6 `src/components/PipelineArt.astro`

Line 15's hardcoded `background:#16a34a` becomes `background:var(--green)` — same rendered color, now token-driven. This was flagged as a known cleanup candidate in an earlier session's final review and is now naturally in scope since `--green` is being introduced anyway.

### 3.7 `src/components/Hero.astro`

`<p class="sub">{SITE.tagline} Three of them are live below — try them now.</p>` → `Two of them are live below — try them now.` (Demo 03 has been hidden from the home page since an earlier task; this line was never updated to match.)

### 3.8 Bento grid packing

7 project tiles total after this change. Cell budget: hero (`finance-ai-agent`, span2/row2) = 4 cells; `webauthn-biometric-approval` (span2) = 2 cells; `bank-recon-ad-onboarding` (span2, unchanged) = 2 cells; the remaining 4 tiles (span1 each) = 4 cells. Total = 12 cells = exactly 4 full rows of 3 columns, with no trailing gap — chosen deliberately (making exactly one of the two new tiles span2, on top of the existing span2 tile) to avoid the "empty space" problem the user has flagged twice before in this project. The `order` values in 3.3/3.4 above encode the intended reading order; actual CSS Grid auto-placement will be verified live (build + Playwright screenshot) during implementation, since auto-placement behavior with mixed spans is easy to get wrong by hand-calculation — `order` values will be adjusted then if the rendered result doesn't match intent.

## 4. Testing

- `npm run build` — confirms the schema change (`glow` enum) doesn't break existing projects, all 7 project pages generate, and `generate:data` (prebuild) regenerates `content.generated.json`/the RAG corpus without errors.
- `npm test` — regression check; no existing test asserts on skills-array length or specific project count, but this confirms nothing else broke.
- Manual/visual check: screenshot the bento grid at 1280px, 820px, 375px confirming full packing with no trailing gaps and no two adjacent tiles sharing a color.
- Demo 01 spot-check: ask the live (or locally previewed) chatbot a question like "What's your current role?" or "Tell me about the WebAuthn project" and confirm the answer reflects the new content — this is the most direct verification that the RAG corpus picked up the changes, since there's no automated test for chatbot answer content.
- Grep check: confirm zero remaining occurrences of `TODO_GITHUB` and the raw hex `#16a34a` in `src/`.

## 5. Out of scope / explicitly deferred

- A dedicated "portfolio website" project card (declined).
- Any UI surface for `SITE.github` (e.g., a GitHub link in `ContactCTA`/`Footer`/`Nav`) — the field is fixed to a real value but remains unused in the UI today, same as before this change; adding a visible GitHub link is a separate, undiscussed UI decision.
- Any further palette/token cleanup beyond the one `PipelineArt.astro` line identified above.

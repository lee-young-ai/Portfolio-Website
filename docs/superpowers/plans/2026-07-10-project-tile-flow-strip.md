# Project Tile Icon Flow Strip Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the empty top area of each home-page project tile with a small animated 3-icon flow strip depicting that project's actual input → process → output pipeline, and give every tile a distinct accent color (currently 3 of 5 have none).

**Architecture:** A content-schema change (adds a required `icons` 3-tuple, expands `glow` to 5 colors with no "none" option) drives a `ProjectTile.astro` rewrite that renders the strip using the same gradient-icon-badge + staggered-pulse-animation pattern already established in `AgentFlowTrace.astro`, but with all 3 nodes sharing one accent color per tile instead of 3 different hues.

**Tech Stack:** Astro 5 content collections (Zod schema), `astro-icon` + `@iconify-json/lucide` (already installed).

## Global Constraints

- Only `src/content.config.ts`, the 5 files in `src/content/projects/*.md`, and `src/components/ProjectTile.astro` change.
- No changes to `BentoGrid.astro`, `/work/[slug]` pages, or any other component.
- Exact per-project data (glow color + 3 icon names, all pre-verified against the installed `@iconify-json/lucide` package):

  | File | `glow` | `icons` |
  |---|---|---|
  | `finance-ai-agent.md` | `violet` | `file-text`, `brain`, `file-check-2` |
  | `delivery-order-ocr.md` | `amber` | `send`, `scan-text`, `database` |
  | `sales-lifecycle-api.md` | `indigo` | `refresh-cw`, `server`, `circle-check-big` |
  | `bank-recon-ad-onboarding.md` | `coral` | `landmark`, `workflow`, `user-plus` |
  | `retail-cv-analytics.md` | `teal` | `camera`, `scan-line`, `bar-chart-3` |
- All 3 nodes in a given tile's strip share that tile's single `glow` accent (not 3 different hues) — a deliberate difference from `AgentFlowTrace.astro`'s multi-hue arrows.
- Icons and connecting lines are `aria-hidden="true"` (decorative).

---

### Task 1: Schema + content data

**Files:**
- Modify: `src/content.config.ts:15`
- Modify: `src/content/projects/finance-ai-agent.md`
- Modify: `src/content/projects/delivery-order-ocr.md`
- Modify: `src/content/projects/sales-lifecycle-api.md`
- Modify: `src/content/projects/bank-recon-ad-onboarding.md`
- Modify: `src/content/projects/retail-cv-analytics.md`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `ProjectEntry['data']` (via `CollectionEntry<'projects'>`, already auto-derived in `src/lib/projects.ts` — no manual type to update) now has `data.icons: [string, string, string]` and `data.glow: 'coral' | 'amber' | 'violet' | 'indigo' | 'teal'` (no longer optional, no `'none'`). Task 2's `ProjectTile.astro` consumes both fields.

- [ ] **Step 1: Update the schema in `src/content.config.ts`**

Current (line 15):
```ts
    glow: z.enum(['amber', 'violet', 'none']).default('none'),
```
Replace with (add `icons` immediately before it, and drop the `.default('none')` from `glow` since a value is now always required):
```ts
    icons: z.tuple([z.string(), z.string(), z.string()]),
    glow: z.enum(['coral', 'amber', 'violet', 'indigo', 'teal']),
```

- [ ] **Step 2: Update `src/content/projects/finance-ai-agent.md` frontmatter**

Current (lines 1-11):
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
```
Add `icons` (glow value is unchanged, already `violet`):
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
icons: ["file-text", "brain", "file-check-2"]
---
```

- [ ] **Step 3: Update `src/content/projects/delivery-order-ocr.md` frontmatter**

Current (lines 1-11):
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
```
Add `icons` (glow value is unchanged, already `amber`):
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
icons: ["send", "scan-text", "database"]
---
```

- [ ] **Step 4: Update `src/content/projects/sales-lifecycle-api.md` frontmatter**

Current (lines 1-9):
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
```
Change `glow` from `none` to `indigo` and add `icons`:
```markdown
---
title: High-Throughput Sales Lifecycle API Orchestration
tagline: Backend Architecture · RPA
summary: High-availability API sync for sales registration/cancellation in IFCA property systems.
featured: true
order: 3
span: "1"
row: "1"
glow: indigo
icons: ["refresh-cw", "server", "circle-check-big"]
---
```

- [ ] **Step 5: Update `src/content/projects/bank-recon-ad-onboarding.md` frontmatter**

Current (lines 1-11):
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
```
Change `glow` from `amber` to `coral` (so it no longer duplicates `delivery-order-ocr.md`'s color) and add `icons`:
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
glow: coral
icons: ["landmark", "workflow", "user-plus"]
---
```

- [ ] **Step 6: Update `src/content/projects/retail-cv-analytics.md` frontmatter**

Current (lines 1-9):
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
```
Change `glow` from `none` to `teal` and add `icons`:
```markdown
---
title: Retail Computer Vision & Data Analytics
tagline: ML · Computer Vision
summary: Object-detection annotation and ML business analysis for large-scale retail.
featured: true
order: 5
span: "1"
row: "1"
glow: teal
icons: ["camera", "scan-line", "bar-chart-3"]
---
```

- [ ] **Step 7: Build to trigger Zod schema validation**

Run: `npm run build`
Expected: build **succeeds** — this confirms all 5 content files parse against the new schema (Zod validates `icons` is present with exactly 3 string entries, and `glow` is one of the 5 allowed values, throwing a build-time error naming the exact file if not). If the build fails with a Zod error, fix the frontmatter in whichever file it names.

Note: the *old* `ProjectTile.astro` (not yet rewritten — that's Task 2) doesn't reference `data.icons` at all, so it's unaffected by the new field. Its old glow logic (`data.glow !== 'none' ? \`glow-${data.glow}\` : ''`) will always produce a class name now (since no project uses `'none'` anymore), including `glow-indigo`/`glow-coral`/`glow-teal` for the 3 files that changed — but the old stylesheet has no matching CSS rules for those class names yet, so those 3 tiles will just render with a plain background until Task 2 adds the missing rules. This is an expected, harmless cosmetic gap for the duration between Task 1 and Task 2 — not a build error, and not something to fix in this task.

- [ ] **Step 8: Commit**

```bash
git add src/content.config.ts src/content/projects/finance-ai-agent.md src/content/projects/delivery-order-ocr.md src/content/projects/sales-lifecycle-api.md src/content/projects/bank-recon-ad-onboarding.md src/content/projects/retail-cv-analytics.md
git commit -m "feat: add icon flow-strip data and expand glow palette to all 5 project tiles

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

### Task 2: Render the flow strip in `ProjectTile.astro`

**Files:**
- Modify: `src/components/ProjectTile.astro` (full rewrite)

**Interfaces:**
- Consumes: `data.icons: [string, string, string]` and `data.glow: 'coral' | 'amber' | 'violet' | 'indigo' | 'teal'` from Task 1.
- Produces: nothing consumed elsewhere — this is the last task.

- [ ] **Step 1: Replace the entire content of `src/components/ProjectTile.astro`**

```astro
---
import type { ProjectEntry } from '../lib/projects.ts';
import { Icon } from 'astro-icon/components';
interface Props { project: ProjectEntry }
const { project } = Astro.props;
const { data } = project;
const cls = ['card', 'proj', `span-${data.span}`, `row-${data.row}`, `glow-${data.glow}`, 'reveal'].filter(Boolean).join(' ');
---
<a class={cls} href={`/work/${project.id}`}>
  <div class="flow" aria-hidden="true" style={`--accent:var(--${data.glow})`}>
    {data.icons.map((icon, i) => (
      <>
        <div class="node" style={`animation-delay:${i * 0.6}s`}>
          <Icon name={`lucide:${icon}`} width={14} height={14} />
        </div>
        {i < data.icons.length - 1 && <span class="link"></span>}
      </>
    ))}
  </div>
  <div class="text">
    <span class="tag mono">{data.tagline}</span>
    <h3>{data.title}</h3>
    <p>{data.summary}{data.metric && <> <span class="metric">{data.metric}</span></>}</p>
  </div>
</a>
<style>
  .card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:24px;box-shadow:0 8px 24px rgba(60,45,30,.05);display:flex;flex-direction:column;justify-content:space-between;transition:transform .25s,border-color .25s,box-shadow .25s}
  .card:hover{transform:translateY(-4px);border-color:color-mix(in srgb, var(--coral) 50%, transparent);box-shadow:0 16px 36px rgba(60,45,30,.10)}
  .span-2{grid-column:span 2}
  .row-2{grid-row:span 2}
  .glow-coral{background:radial-gradient(120% 120% at 100% 0%,color-mix(in srgb, var(--coral) 14%, transparent),transparent 55%),var(--card)}
  .glow-amber{background:radial-gradient(120% 120% at 100% 0%,color-mix(in srgb, var(--amber) 14%, transparent),transparent 55%),var(--card)}
  .glow-violet{background:radial-gradient(120% 120% at 0% 100%,color-mix(in srgb, var(--violet) 14%, transparent),transparent 55%),var(--card)}
  .glow-indigo{background:radial-gradient(120% 120% at 0% 100%,color-mix(in srgb, var(--indigo) 14%, transparent),transparent 55%),var(--card)}
  .glow-teal{background:radial-gradient(120% 120% at 100% 0%,color-mix(in srgb, var(--teal) 14%, transparent),transparent 55%),var(--card)}
  .flow{display:flex;align-items:center;gap:5px;margin-bottom:14px}
  .node{width:26px;height:26px;border-radius:8px;background:color-mix(in srgb, var(--accent) 15%, transparent);color:var(--accent);display:flex;align-items:center;justify-content:center;flex:0 0 auto;animation:tilepulse 2.4s linear infinite}
  .link{flex:0 0 14px;height:2px;background:color-mix(in srgb, var(--accent) 35%, transparent);border-radius:2px}
  @keyframes tilepulse{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb, var(--accent) 0%, transparent)}50%{box-shadow:0 0 0 3px color-mix(in srgb, var(--accent) 20%, transparent)}}
  .tag{font-size:11px;color:var(--muted)}
  h3{font-size:19px;font-weight:600;margin:6px 0}
  p{color:var(--muted);font-size:13px}
  .metric{font-family:var(--font-head);font-weight:700;color:var(--coral-text)}
  @media(max-width:820px){.span-2{grid-column:span 2}.row-2{grid-row:auto}}
  @media(max-width:520px){.span-2{grid-column:auto}}
</style>
```

Key changes from the previous version:
- `.card` changes from `justify-content:flex-end` to `justify-content:space-between` — with the flow strip and the text block now as two separate flex children (`.flow` and `.text`), `space-between` pins the strip to the top and the text to the bottom, filling the previously-empty gap between them. (The old version had `tag`/`h3`/`p` as three separate direct children with `flex-end`, which just bottom-aligned the whole group — now they're wrapped in one `.text` div so they stay together as a single flex item.)
- `glow` is applied unconditionally (`glow-${data.glow}`) since every project now has a real color — the old `data.glow !== 'none' ? ... : ''` conditional is removed.
- New `.flow`/`.node`/`.link` rules render the icon strip; `tilepulse` is a new keyframe name (distinct from `AgentFlowTrace.astro`'s `tracepulse` and `IdpFlowTrace.astro`'s own keyframe — Astro scopes each component's `<style>` block independently, so a shared name wouldn't actually collide, but distinct names avoid any confusion when reading the codebase).
- The `--accent` CSS custom property is set once on `.flow` via an inline `style` attribute (`--accent:var(--${data.glow})`) and referenced by both `.node` and `.link` and the `tilepulse` keyframe — same custom-property technique already used in `AgentFlowTrace.astro`'s `--pulse`.

- [ ] **Step 2: Build**

Run: `npm run build`
Expected: build succeeds, 9 pages generated (this also completes Task 1 Step 7's deferred validation — if Task 1's content files have any typo in `icons`/`glow`, this build will now fail with a Zod error naming the exact file; fix that file's frontmatter if so).

- [ ] **Step 3: Run the full unit test suite (regression check)**

Run: `npm test`
Expected: all existing tests still pass — this change touches no server-side logic, so the test count and results should be identical to the pre-task baseline (105 tests).

- [ ] **Step 4: Visual sanity check**

Start a local preview, view the home page's "Case studies & shipped systems" section, and confirm:
- All 5 tiles show a 3-icon animated strip at the top, each tile a different, plausible-looking icon set (not all identical).
- Each tile's strip and background glow use one consistent accent color per tile (not mixed hues within one tile), and no two tiles share the same accent color.
- No empty/blank space remains above the text in any tile.
- Text (tag/title/summary/metric) is still fully readable, positioned at the bottom of each tile as before.
- No horizontal scroll or layout breakage at 1280px, 820px (2-column breakpoint), and 375px (1-column breakpoint) viewport widths.

- [ ] **Step 5: Commit**

```bash
git add src/components/ProjectTile.astro
git commit -m "feat: render an animated icon flow strip on each project tile

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

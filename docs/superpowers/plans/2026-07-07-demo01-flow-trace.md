# Demo 01 Flow Trace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "how it works" 4-step pipeline trace card (Ask → Retrieve → Reason → Answer) to `/demos/ask-my-agent`, filling the empty gap between the status pill and the chat widget with real, accurate information about the RAG pipeline.

**Architecture:** A new self-contained Astro component (`AgentFlowTrace.astro`), styled and structured after the existing `PipelineArt.astro` homepage component (same netcard chrome, same staggered pulse-animation technique), rendered conditionally on the demo page only for the `ask-my-agent` slug.

**Tech Stack:** Astro 5, `astro-icon` + `@iconify-json/lucide` (already installed dependencies), Playwright for e2e verification.

## Global Constraints

- New file: `src/components/AgentFlowTrace.astro`. No props — content is hardcoded (same pattern as `PipelineArt.astro`), since it's specific to this one demo.
- Only `src/pages/demos/[slug].astro` (existing file) and `tests/e2e/site.spec.ts` (existing file) are modified besides the new component.
- Rendered only when `slug === 'ask-my-agent'` — `idp` and `automation-blueprint` must not render this component at all.
- Placement: immediately after `<div class="status mono">{demo.status}</div>` and before the chat widget's conditional block.
- 4 steps, exact content:
  | # | Icon (Lucide name, verified to exist in `@iconify-json/lucide`) | Label | Caption | Accent token |
  |---|---|---|---|---|
  | 1 | `message-circle-question-mark` | Ask | natural question | `--coral` |
  | 2 | `search` | Retrieve | Vectorize search | `--amber` |
  | 3 | `brain` | Reason | Llama 3.3 + tools | `--violet` |
  | 4 | `circle-check-big` | Answer | grounded + cited | `--teal` |
- Card header: 3 dots (colors `--coral`, `--amber`, `--teal`, matching `PipelineArt.astro`'s dot colors) + mono label `agent_pipeline.trace`.
- Desktop: horizontal 4-column row with a colored arrow between each pair of steps (arrow color = the departing step's accent token; step 4 has no outgoing arrow).
- Narrow (≤820px, the site's existing breakpoint for 3→2 column reflows): 2×2 grid, arrows hidden.
- All decorative elements (icons, arrows, header dots) are `aria-hidden="true"`. No component-level `prefers-reduced-motion` handling needed — the site's global rule in `src/styles/global.css` (`@media(prefers-reduced-motion:reduce){*{animation:none !important}}`) already disables all animations site-wide.
- Colors only via existing CSS variables / `color-mix()` — no new raw hex.

---

### Task 1: Build AgentFlowTrace component and wire it into the demo page

**Files:**
- Create: `src/components/AgentFlowTrace.astro`
- Modify: `src/pages/demos/[slug].astro:2-5` (add import), `src/pages/demos/[slug].astro:43-44` (insert render call)
- Test: `tests/e2e/site.spec.ts`

**Interfaces:**
- Consumes: nothing from other tasks — this is the only task.
- Produces: `AgentFlowTrace` — a zero-prop Astro component, default export via file-based convention (`import AgentFlowTrace from '../../components/AgentFlowTrace.astro';`), rendered as `<AgentFlowTrace />`.

- [ ] **Step 1: Create the component file**

Create `src/components/AgentFlowTrace.astro` with this exact content:

```astro
---
import { Icon } from 'astro-icon/components';
const steps = [
  { icon: 'lucide:message-circle-question-mark', title: 'Ask', sub: 'natural question', accent: '--coral' },
  { icon: 'lucide:search', title: 'Retrieve', sub: 'Vectorize search', accent: '--amber' },
  { icon: 'lucide:brain', title: 'Reason', sub: 'Llama 3.3 + tools', accent: '--violet' },
  { icon: 'lucide:circle-check-big', title: 'Answer', sub: 'grounded + cited', accent: '--teal' },
];
---
<div class="trace">
  <div class="top" aria-hidden="true">
    <i style="background:var(--coral)"></i><i style="background:var(--amber)"></i><i style="background:var(--teal)"></i>
    <span class="mono t">agent_pipeline.trace</span>
  </div>
  <div class="row">
    {steps.map((s, i) => (
      <>
        <div class="step" style={`animation-delay:${i * 0.6}s;--pulse:var(${s.accent})`}>
          <div class="ic" style={`background:color-mix(in srgb, var(${s.accent}) 13%, transparent)`} aria-hidden="true">
            <Icon name={s.icon} width={20} height={20} />
          </div>
          <b>{s.title}</b>
          <span class="mono">{s.sub}</span>
        </div>
        {i < steps.length - 1 && (
          <span class="arrow mono" style={`color:var(${s.accent})`} aria-hidden="true">→</span>
        )}
      </>
    ))}
  </div>
</div>
<style>
  .trace{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:16px 18px;margin:24px 0;box-shadow:0 10px 26px rgba(60,45,30,.08)}
  .top{display:flex;align-items:center;gap:6px;padding-bottom:12px}
  .top i{width:9px;height:9px;border-radius:50%;display:inline-block}
  .top .t{margin-left:6px;font-size:11px;color:var(--muted)}
  .row{display:flex;align-items:flex-start}
  .step{flex:1;text-align:center;padding:8px 4px;border-radius:12px;animation:tracepulse 2.4s linear infinite}
  .step .ic{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;margin:0 auto 8px}
  .step b{font-family:var(--font-head);font-size:13px;display:block}
  .step span{font-size:10px;color:var(--muted);display:block;margin-top:2px}
  .arrow{flex:0 0 auto;padding-top:22px;font-size:14px}
  @keyframes tracepulse{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb, var(--pulse) 0%, transparent)}50%{box-shadow:0 0 0 3px color-mix(in srgb, var(--pulse) 18%, transparent)}}
  @media(max-width:820px){
    .row{flex-wrap:wrap;gap:14px 0}
    .step{flex:0 0 50%}
    .arrow{display:none}
  }
</style>
```

Note: the component's own `<Icon>` usage and `astro-icon` import mirror `src/components/PipelineArt.astro` exactly — read that file first if anything here is unclear, it's the direct precedent for this component.

- [ ] **Step 2: Wire the import into the demo page**

In `src/pages/demos/[slug].astro`, the current top of the frontmatter (lines 1-5) is:

```astro
---
import Base from '../../layouts/Base.astro';
import Nav from '../../components/Nav.astro';
import Footer from '../../components/Footer.astro';
import { SITE } from '../../site.ts';
```

Add one import line so it becomes:

```astro
---
import Base from '../../layouts/Base.astro';
import Nav from '../../components/Nav.astro';
import Footer from '../../components/Footer.astro';
import AgentFlowTrace from '../../components/AgentFlowTrace.astro';
import { SITE } from '../../site.ts';
```

- [ ] **Step 3: Render it conditionally between the status pill and the chat widget**

Current lines 43-44:

```astro
    <div class="status mono">{demo.status}</div>
    {slug === 'ask-my-agent' && (
```

Change to:

```astro
    <div class="status mono">{demo.status}</div>
    {slug === 'ask-my-agent' && <AgentFlowTrace />}
    {slug === 'ask-my-agent' && (
```

(This adds one new line; the existing `{slug === 'ask-my-agent' && (` block for the chat widget on the following lines is untouched.)

- [ ] **Step 4: Add an e2e assertion covering the new content**

Open `tests/e2e/site.spec.ts`. It already imports `test` and `expect` from `@playwright/test` at the top (do not add a duplicate import). Add this test in the same file, after the existing `ask-my-agent article is wider than the idp article` test:

```ts
test('flow trace steps appear on ask-my-agent but not on idp', async ({ page }) => {
  await page.goto('/demos/ask-my-agent');
  await expect(page.getByText('Ask', { exact: true })).toBeVisible();
  await expect(page.getByText('Retrieve', { exact: true })).toBeVisible();
  await expect(page.getByText('Reason', { exact: true })).toBeVisible();
  await expect(page.getByText('Answer', { exact: true })).toBeVisible();

  await page.goto('/demos/idp');
  await expect(page.getByText('Retrieve', { exact: true })).not.toBeVisible();
});
```

- [ ] **Step 5: Run the full verification suite**

Run in order, all must pass:
```bash
npm run check
npm test
npm run build
npx playwright test
```
Expected: 0 type errors (astro-icon will fail the build at compile time if any icon name doesn't exist in the installed set — all 4 names in this plan were verified against `node_modules/@iconify-json/lucide/icons.json` before writing this plan), all unit tests pass (68 at time of writing), build produces all 9 pages, and all e2e tests pass including the new one from Step 4.

- [ ] **Step 6: Visual sanity check**

Start a local preview and screenshot `/demos/ask-my-agent` at two viewport widths:
- **1280px wide:** confirm the 4-step row renders horizontally with visible connecting arrows between steps, positioned between the status pill and the chat widget, and that the pulse animation runs (colors cycling through each step's accent — a static screenshot will just show one frame, that's fine, just confirm no layout breakage).
- **375px wide (mobile):** confirm the steps reflow into a 2×2 grid, arrows are not visible, and there's no horizontal scroll.

Also screenshot `/demos/idp` at 1280px and confirm no flow trace renders there at all (page looks exactly as before this task).

- [ ] **Step 7: Commit**

```bash
git add src/components/AgentFlowTrace.astro "src/pages/demos/[slug].astro" tests/e2e/site.spec.ts
git commit -m "feat: add agent pipeline flow trace to ask-my-agent demo page

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

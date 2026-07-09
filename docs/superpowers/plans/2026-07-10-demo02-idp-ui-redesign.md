# Demo 02 (IDP) UI Redesign — Width + Color Restraint Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Widen `/demos/idp` to match `/demos/ask-my-agent` (980px) and collapse its accent-color usage to a single amber, reserving other hues strictly for confidence-badge/validation semantics.

**Architecture:** Three independent, small styling edits across `src/pages/demos/[slug].astro`, `src/components/IdpResultPanel.astro`, `src/components/IdpUploadPanel.astro`, and `src/components/IdpFlowTrace.astro` — no new dependencies, no logic changes, no new CSS variables. Verified via `npm run build` + grep against the generated static HTML (this is a pure CSS/markup change with no unit-test surface) plus a final Playwright screenshot for visual confirmation.

**Tech Stack:** Astro 5, existing `tokens.css` design tokens, Playwright (already a project dependency, used for e2e/visual checks).

## Global Constraints

- No new colors or CSS variables — every change reuses existing tokens already defined in `src/styles/tokens.css` (`--amber`, `--ink`, etc.).
- No changes to markup structure, copy, component props/interfaces, or the extraction pipeline itself — this is styling-only.
- `ask-my-agent` and `automation-blueprint` demo pages must render unchanged (spec §2).
- Confidence-badge colors (`conf-high`/`conf-medium`/`conf-low`) and validation-check icon colors (`.check.pass`/`.check.warn`) in `IdpResultPanel.astro` stay exactly as-is — do not touch (spec §2, §3.2).
- The pipeline trace's 3 decorative "terminal window" dots at the top of `IdpFlowTrace.astro` (the `<i style="background:var(--coral)">` etc. row) stay exactly as-is — do not touch (spec §2).
- No unit or e2e test changes expected (spec §4) — verify via `npm run build` + grep against `dist/`, not new test files.
- Deploying to production (`lee-young.pages.dev`) needs the same explicit go-ahead already established in this project's working pattern — do not run the deploy step silently (matches this project's only deploy path: manual `wrangler pages deploy`, no Git-connected CI).

---

### Task 1: Widen `/demos/idp` to 980px

**Files:**
- Modify: `src/pages/demos/[slug].astro:42`

**Interfaces:**
- No new exports. Purely widens the existing `.article.wide{max-width:980px}` CSS rule (already defined at `src/pages/demos/[slug].astro:113`, unchanged) to apply to the `idp` page in addition to `ask-my-agent`.

- [ ] **Step 1: Make the edit**

In `src/pages/demos/[slug].astro`, replace:
```astro
  <main id="main" class={`wrap article${slug === 'ask-my-agent' ? ' wide' : ''}`}>
```
with:
```astro
  <main id="main" class={`wrap article${slug === 'ask-my-agent' || slug === 'idp' ? ' wide' : ''}`}>
```

- [ ] **Step 2: Build and verify the rendered class attribute**

Run: `npm run build`
Expected: build succeeds with no errors.

Run: `grep -o '<main id="main" class="[^"]*"' dist/demos/idp/index.html`
Expected: `<main id="main" class="wrap article wide"`

Run: `grep -o '<main id="main" class="[^"]*"' dist/demos/ask-my-agent/index.html`
Expected: `<main id="main" class="wrap article wide"` (regression check — unchanged)

Run: `grep -o '<main id="main" class="[^"]*"' dist/demos/automation-blueprint/index.html`
Expected: `<main id="main" class="wrap article"` (no `wide` — regression check per Global Constraints)

- [ ] **Step 3: Commit**

```bash
git add src/pages/demos/[slug].astro
git commit -m "feat: widen /demos/idp to match ask-my-agent's 980px layout"
```

---

### Task 2: Flatten action buttons to a single amber accent

**Files:**
- Modify: `src/components/IdpResultPanel.astro:77`
- Modify: `src/components/IdpUploadPanel.astro:54`

**Interfaces:**
- No new exports. Both files currently duplicate an identical `.btn` CSS rule; both get the identical edit.

- [ ] **Step 1: Make the edit in `IdpResultPanel.astro`**

Replace:
```css
  .btn{background:linear-gradient(135deg,var(--coral),var(--amber));color:var(--card);border:none;padding:9px 16px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer}
```
with:
```css
  .btn{background:var(--amber);color:var(--ink);border:none;padding:9px 16px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer}
```

- [ ] **Step 2: Make the same edit in `IdpUploadPanel.astro`**

Replace:
```css
  .btn{background:linear-gradient(135deg,var(--coral),var(--amber));color:var(--card);border:none;padding:9px 16px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer}
```
with:
```css
  .btn{background:var(--amber);color:var(--ink);border:none;padding:9px 16px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer}
```

- [ ] **Step 3: Build and verify**

Run: `npm run build`
Expected: build succeeds with no errors.

Run: `grep -rl 'linear-gradient(135deg,var(--coral),var(--amber))' dist/`
Expected: no output (no matches — the old gradient rule is gone from the built output).

Run: `grep -rl '\.btn{background:var(--amber);color:var(--ink)' dist/`
Expected: at least one match (the compiled CSS containing the new flat-amber rule).

- [ ] **Step 4: Commit**

```bash
git add src/components/IdpResultPanel.astro src/components/IdpUploadPanel.astro
git commit -m "fix: flatten IDP action buttons from coral-amber gradient to single amber accent"
```

---

### Task 3: Collapse pipeline trace to mono-amber

**Files:**
- Modify: `src/components/IdpFlowTrace.astro:3-7`

**Interfaces:**
- No new exports. The `steps` array's `accent` field drives both the icon background (`color-mix(in srgb, var(${s.accent}) 13%, transparent)`) and the `--pulse` CSS custom property consumed by the existing `.step` animation — neither of those consuming expressions changes, only the `accent` values passed into them.

- [ ] **Step 1: Make the edit**

Replace:
```ts
const steps = [
  { icon: 'lucide:scan-line', title: 'Ingest & Read', sub: 'vision OCR + extraction', accent: '--amber' },
  { icon: 'lucide:shield-check', title: 'Validate', sub: 'cross-checks totals & dates', accent: '--violet' },
  { icon: 'lucide:braces', title: 'Structured Output', sub: 'streamed reveal', accent: '--teal' },
];
```
with:
```ts
const steps = [
  { icon: 'lucide:scan-line', title: 'Ingest & Read', sub: 'vision OCR + extraction', accent: '--amber' },
  { icon: 'lucide:shield-check', title: 'Validate', sub: 'cross-checks totals & dates', accent: '--amber' },
  { icon: 'lucide:braces', title: 'Structured Output', sub: 'streamed reveal', accent: '--amber' },
];
```

- [ ] **Step 2: Build and verify**

Run: `npm run build`
Expected: build succeeds with no errors.

Run: `grep -o -- '--pulse:var(--[a-z]*)' dist/demos/idp/index.html | sort -u`
Expected: exactly one distinct value: `--pulse:var(--amber)` (previously this would have shown 3 distinct values: `--amber`, `--violet`, `--teal`).

Run: `grep -c -- 'var(--violet) 13%' dist/demos/idp/index.html`
Expected: `0`

Run: `grep -c -- 'var(--teal) 13%' dist/demos/idp/index.html`
Expected: `0`

- [ ] **Step 3: Commit**

```bash
git add src/components/IdpFlowTrace.astro
git commit -m "fix: collapse IDP pipeline trace from 3-hue to mono-amber accent"
```

---

### Task 4: Full verification, visual confirmation, build, and deploy

**Files:** None (verification + deploy only).

- [ ] **Step 1: Run the full unit test suite (regression check)**

Run: `npm test`
Expected: all existing tests still pass (this change touches no logic, so the test count and results should be identical to the pre-plan baseline).

- [ ] **Step 2: Full rebuild**

Run: `npm run build`
Expected: build succeeds; `/demos/idp`, `/demos/ask-my-agent`, and `/demos/automation-blueprint` all appear in the generated route list.

- [ ] **Step 3: Visual confirmation via Playwright screenshot**

Write a temporary (not committed) screenshot script:

```js
// scripts/.tmp-screenshot-idp.mjs — ephemeral, delete after running
import { chromium } from 'playwright';
import { preview } from 'astro';

const previewServer = await preview({ root: process.cwd() });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
await page.goto(`http://localhost:${previewServer.port}/demos/idp`, { waitUntil: 'domcontentloaded' });
await page.screenshot({ path: 'scripts/.tmp-idp-screenshot.png', fullPage: true });
await browser.close();
await previewServer.stop();
console.log('Wrote scripts/.tmp-idp-screenshot.png');
```

Run: `node scripts/.tmp-screenshot-idp.mjs`
Expected output: `Wrote scripts/.tmp-idp-screenshot.png`

Read `scripts/.tmp-idp-screenshot.png` with an image-capable tool and visually confirm:
- The page content area is visibly wider than the site's default text-page width (matches `/demos/ask-my-agent`'s width).
- The pipeline trace's 3 stage icons all glow/tint the same amber color (not 3 different hues).
- Any visible action buttons are flat amber (not a coral-to-amber gradient).
- Confidence badges (if a sample result is visible) still show their distinct teal/amber/coral colors — these must NOT have changed.

If anything looks wrong, do not proceed — go back to the relevant task (1, 2, or 3), fix it, rebuild, and re-screenshot.

- [ ] **Step 4: Clean up the temporary screenshot script and image**

```bash
rm scripts/.tmp-screenshot-idp.mjs scripts/.tmp-idp-screenshot.png
```

Confirm with `git status --short` that neither file appears (both ephemeral, never committed).

- [ ] **Step 5: Deploy**

This step deploys to the live production site (`lee-young.pages.dev`) — confirm explicitly with your human partner before running it, per Global Constraints.

Run: `npx wrangler pages deploy dist --project-name lee-young --branch master --commit-dirty=true`
Expected: `✨ Deployment complete!` with a deployment URL.

Run: `npx wrangler pages deployment list --project-name lee-young`
Expected: the newest entry's `Environment` is `Production` and `Branch` is `master`.

- [ ] **Step 6: Confirm live**

Run:
```bash
curl -sfL https://lee-young.pages.dev/demos/idp -o /dev/null -w "idp: %{http_code}\n" --max-time 15
curl -sfL https://lee-young.pages.dev/demos/ask-my-agent -o /dev/null -w "agent: %{http_code}\n" --max-time 15
curl -sfL https://lee-young.pages.dev/demos/automation-blueprint -o /dev/null -w "blueprint: %{http_code}\n" --max-time 15
```
Expected: all three print `200`.

- [ ] **Step 7: Final check**

Run: `git status --short`
Expected: clean (only the already-committed changes from Tasks 1–3 present in history; no stray files).

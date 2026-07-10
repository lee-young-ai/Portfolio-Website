# IDP Demo Processing Indicator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a clear "Analyzing your document…" processing indicator (plus the uploaded document itself) immediately when IDP extraction starts on `/demos/idp`, instead of leaving the visitor with no feedback until the first data streams back.

**Architecture:** Reveal the existing result panel (`#idp-result`) immediately instead of waiting for the first streamed field; add a new processing-indicator element that's visible during the wait and swapped for the real stats bar once data starts arriving; fix a latent stale-data bug this change would otherwise expose (field values weren't being reset between runs — invisible before only because the whole panel stayed hidden).

**Tech Stack:** Astro 5 (scoped `<style>`), vanilla TS client script, Playwright for e2e.

## Global Constraints

- Only `src/components/IdpResultPanel.astro` and `src/scripts/idp-demo.ts` (existing files) plus `tests/e2e/idp-demo.spec.ts` (existing file) change.
- No changes to `src/server/idp-handler.ts`, the SSE wire format, `IdpFlowTrace.astro`, or `IdpUploadPanel.astro`.
- No changes to any other demo page.
- The processing indicator reuses the exact `.typing-dot` three-dot pulse visual already established in the chat demo (`src/pages/demos/[slug].astro`) — same look, this component defines its own scoped copy (Astro styles don't share across components).
- Any CSS rule with an unconditional `display:` value on an element also toggled via the `hidden` attribute MUST include an explicit `[hidden]{display:none}` override — a prior bug in this codebase (Demo 01's `.verify-badge`) showed that author `display` rules always beat the browser's default `[hidden]{display:none}` rule regardless of specificity/order, so `hidden` silently does nothing without this override.
- Visibility state table (binding — implement exactly this):

  | Moment | `#idp-result` | `#idp-processing` | `#idp-summary` |
  |---|---|---|---|
  | Before any upload | `hidden` | — | — |
  | Extraction starts | visible | visible | `hidden` |
  | `'summary'` field event arrives | visible | `hidden` | visible |
  | Extraction errors | `hidden` again | — | — |

---

### Task 1: Add the processing indicator and wire up the visibility state machine

**Files:**
- Modify: `src/components/IdpResultPanel.astro`
- Modify: `src/scripts/idp-demo.ts`
- Test: `tests/e2e/idp-demo.spec.ts`

**Interfaces:**
- Consumes: nothing from other tasks — this is the only task.
- Produces: nothing consumed elsewhere — this is the only task.

- [ ] **Step 1: Add the processing indicator markup to `IdpResultPanel.astro`**

Current lines 3-11:
```astro
<div id="idp-result" class="result" hidden>
  <div class="summary" id="idp-summary">
    <div class="stat"><span class="n" id="idp-stat-fields">–</span><span class="l">Fields extracted</span></div>
    <div class="stat"><span class="n" id="idp-stat-items">–</span><span class="l">Line items</span></div>
    <div class="stat"><span class="n" id="idp-stat-confidence">–</span><span class="l">Avg. confidence</span></div>
    <div class="spacer"></div>
    <div class="badge-ok" id="idp-validated-badge" hidden>✓ Totals validated</div>
  </div>

  <div class="split">
```

Replace with:
```astro
<div id="idp-result" class="result" hidden>
  <div class="summary" id="idp-summary">
    <div class="stat"><span class="n" id="idp-stat-fields">–</span><span class="l">Fields extracted</span></div>
    <div class="stat"><span class="n" id="idp-stat-items">–</span><span class="l">Line items</span></div>
    <div class="stat"><span class="n" id="idp-stat-confidence">–</span><span class="l">Avg. confidence</span></div>
    <div class="spacer"></div>
    <div class="badge-ok" id="idp-validated-badge" hidden>✓ Totals validated</div>
  </div>
  <div class="processing" id="idp-processing" aria-live="polite" hidden>
    <span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>
    <span class="processing-text">Analyzing your document…</span>
  </div>

  <div class="split">
```

- [ ] **Step 2: Add the processing indicator's CSS to `IdpResultPanel.astro`**

Current line 51 (the `.summary` rule):
```css
  .summary{display:flex;align-items:center;gap:24px;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:14px 18px;margin-bottom:18px;flex-wrap:wrap}
```

Add these new rules immediately after it:
```css
  .summary{display:flex;align-items:center;gap:24px;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:14px 18px;margin-bottom:18px;flex-wrap:wrap}
  .processing{display:flex;align-items:center;gap:8px;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:14px 18px;margin-bottom:18px;color:var(--muted);font-size:13px}
  .processing[hidden]{display:none}
  .processing .typing-dot{display:inline-block;width:5px;height:5px;border-radius:50%;background:var(--amber);margin:0 1.5px;animation:idpblink 1.2s infinite}
  .processing .typing-dot:nth-child(2){animation-delay:.2s}
  .processing .typing-dot:nth-child(3){animation-delay:.4s}
  @keyframes idpblink{0%,60%,100%{opacity:.25}30%{opacity:1}}
  .processing-text{margin-left:2px}
```

Note: `.processing[hidden]{display:none}` is required per the Global Constraints note above — without it, the `hidden` attribute toggle in Step 4 below would silently do nothing, because `.processing{display:flex}` is an unconditional author rule.

- [ ] **Step 3: Update `resetResultPanel()` in `idp-demo.ts`**

Current (lines 106-114):
```ts
function resetResultPanel() {
  el<HTMLElement>('idp-result').hidden = true;
  const errorBox = el<HTMLElement>('idp-result-error');
  errorBox.hidden = true;
  errorBox.textContent = '';
  el<HTMLTableSectionElement>('idp-line-items').innerHTML = '';
  el<HTMLUListElement>('idp-checks').innerHTML = '';
  resetStages();
}
```

Replace with:
```ts
function resetResultPanel() {
  el<HTMLElement>('idp-result').hidden = false;
  el<HTMLElement>('idp-summary').hidden = true;
  el<HTMLElement>('idp-processing').hidden = false;
  const errorBox = el<HTMLElement>('idp-result-error');
  errorBox.hidden = true;
  errorBox.textContent = '';
  el<HTMLTableSectionElement>('idp-line-items').innerHTML = '';
  el<HTMLUListElement>('idp-checks').innerHTML = '';
  el<HTMLElement>('idp-field-vendor').textContent = '–';
  el<HTMLElement>('idp-field-documentNumber').textContent = '–';
  el<HTMLInputElement>('idp-field-date').value = '';
  el<HTMLElement>('idp-subtotal').textContent = '–';
  el<HTMLElement>('idp-tax').textContent = '–';
  el<HTMLElement>('idp-grand-total').textContent = '–';
  ['idp-conf-vendor', 'idp-conf-documentNumber', 'idp-conf-date'].forEach((id) => {
    const badge = document.getElementById(id);
    if (badge) { badge.textContent = ''; badge.className = 'conf'; }
  });
  el<HTMLElement>('idp-validated-badge').hidden = true;
  resetStages();
}
```

This is the stale-data fix from the spec: previously only the line-items table, checks list, and pipeline stages were cleared between runs, relying on the whole panel being invisible to hide the fact that vendor/documentNumber/date/totals/confidence badges kept their old values. Now that the panel is visible during processing (Step 4), those fields must be explicitly reset to their original placeholder state (matching `IdpResultPanel.astro`'s static markup defaults: `–` for text stats, empty string for the date `<input>`, bare `conf` class with no text for confidence badges, `hidden` for the validated badge).

- [ ] **Step 4: Update the `'summary'` branch of `handleField()` in `idp-demo.ts`**

Current (lines 123-134):
```ts
function handleField(event: RevealEvent) {
  if (event.field === 'summary') {
    const v = event.value as { fieldsCount: number; lineItemCount: number; avgConfidencePercent: number };
    el<HTMLElement>('idp-stat-fields').textContent = String(v.fieldsCount);
    el<HTMLElement>('idp-stat-items').textContent = String(v.lineItemCount);
    el<HTMLElement>('idp-stat-confidence').textContent = `${v.avgConfidencePercent}%`;
    el<HTMLElement>('idp-result').hidden = false;
    setStage(0, 'done');
    setStage(1, 'done');
    setStage(2, 'active');
    return;
  }
```

Replace with:
```ts
function handleField(event: RevealEvent) {
  if (event.field === 'summary') {
    const v = event.value as { fieldsCount: number; lineItemCount: number; avgConfidencePercent: number };
    el<HTMLElement>('idp-stat-fields').textContent = String(v.fieldsCount);
    el<HTMLElement>('idp-stat-items').textContent = String(v.lineItemCount);
    el<HTMLElement>('idp-stat-confidence').textContent = `${v.avgConfidencePercent}%`;
    el<HTMLElement>('idp-processing').hidden = true;
    el<HTMLElement>('idp-summary').hidden = false;
    setStage(0, 'done');
    setStage(1, 'done');
    setStage(2, 'active');
    return;
  }
```

`el<HTMLElement>('idp-result').hidden = false` is removed here because `resetResultPanel()` (Step 3) now makes `#idp-result` visible from the very start of extraction — it no longer needs to be (re-)revealed once data arrives.

- [ ] **Step 5: Confirm `startExtraction()` and `showResultError()` need no changes**

Read `src/scripts/idp-demo.ts` and confirm:
- `startExtraction()` (around line 165) still calls `resetResultPanel()` first, then sets `idp-doc-image.src` and `idp-doc-name.textContent` — this already satisfies "show the uploaded document immediately" once Step 3's `resetResultPanel()` makes the panel visible. No edit needed here.
- `showResultError()` (around line 116) still sets `el('idp-result').hidden = true` on error — this is still correct per the Global Constraints state table ("Extraction errors → `#idp-result` hidden again"). No edit needed here.

This step is a verification-only step (no code change) — its purpose is to make sure the implementer doesn't guess these need edits too.

- [ ] **Step 6: Add e2e tests to `tests/e2e/idp-demo.spec.ts`**

Add these two tests to the file (it already imports `test, expect` from `@playwright/test` at the top — do not add a duplicate import). Both use an artificial delay in the mocked route so the processing state is reliably observable (a real network response would otherwise likely resolve too fast for the test to catch the intermediate state):

```ts
test('shows a processing indicator immediately, before extracted data arrives', async ({ page }) => {
  await page.route('**/api/idp-extract', async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY });
  });

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');

  await expect(page.locator('#idp-processing')).toBeVisible();
  await expect(page.locator('#idp-summary')).toBeHidden();
  await expect(page.locator('#idp-doc-image')).toBeVisible();

  await expect(page.locator('#idp-summary')).toBeVisible();
  await expect(page.locator('#idp-processing')).toBeHidden();
  await expect(page.locator('#idp-field-vendor')).toHaveText('Acme Trading');
});

test('starting a second extraction clears stale data instead of flashing the previous result', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );
  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');
  await expect(page.locator('#idp-field-vendor')).toHaveText('Acme Trading');

  await page.route('**/api/idp-extract', async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY });
  });
  await page.click('.sample[data-sample="angled"]');

  await expect(page.locator('#idp-field-vendor')).toHaveText('–');
  await expect(page.locator('#idp-processing')).toBeVisible();
});
```

Both tests reuse the file's existing `REVEAL_BODY` constant (defined near the top of the file) — do not redefine it.

- [ ] **Step 7: Run the new tests and the full existing IDP e2e suite**

Run: `npx playwright test tests/e2e/idp-demo.spec.ts`
Expected: all tests in the file pass, including the 2 new ones and the 9 pre-existing ones (10 unaffected by this change, since none of them assert on `#idp-summary`/`#idp-processing` visibility timing in a way this change would break — verify this is actually true by reading the full output, not just the pass count).

- [ ] **Step 8: Run the full verification suite**

Run in order:
```bash
npm test
npm run build
npx playwright test
```
Expected: all unit tests pass (101 at time of writing), build succeeds (9 pages), and all e2e tests pass (should be 11 after Step 6 adds 2 to the existing 9 IDP tests, plus the rest of the suite).

Note: `npm run check` is known to be broken in this environment independent of this change (JS heap OOM, likely from `pdfjs-dist`'s type definitions) — do not run it as a gate for this task; it is not required by this plan.

- [ ] **Step 9: Visual sanity check**

Start a local preview, click a sample on `/demos/idp`, and confirm:
- The uploaded/sample document image appears immediately in the left column.
- A "Analyzing your document…" message with three pulsing dots appears where the stats bar will be, immediately (not after a delay).
- Once extraction completes, the pulsing-dots message is replaced by the real stats bar (fields extracted / line items / avg. confidence).
- Click a second, different sample — confirm the vendor/document-number/date/totals fields immediately go back to their `–`/empty placeholder state (not the first sample's stale values) while the processing indicator shows again.

- [ ] **Step 10: Commit**

```bash
git add src/components/IdpResultPanel.astro src/scripts/idp-demo.ts tests/e2e/idp-demo.spec.ts
git commit -m "feat: show a processing indicator and the uploaded doc immediately on IDP extraction

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

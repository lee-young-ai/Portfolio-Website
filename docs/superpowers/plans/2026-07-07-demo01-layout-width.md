# Demo 01 Layout Width Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Widen the `/demos/ask-my-agent` page's container from 760px to 980px so the chat widget fills a visibly larger portion of the page, without affecting the other two demo pages or the `/work/[slug]` template.

**Architecture:** A single conditional CSS class (`wide`) applied to `<main>` only when `slug === 'ask-my-agent'`, plus a matching CSS override rule and one height adjustment on the chat message thread. One file, one task.

**Tech Stack:** Astro 5 (`.astro` component, scoped `<style>` block), Playwright for e2e/visual verification.

## Global Constraints

- Only `src/pages/demos/[slug].astro` changes — no other file is touched.
- `idp` and `automation-blueprint` must render with the existing 760px width, unchanged.
- `src/pages/work/[slug].astro` is untouched (its `.article` rule is scoped independently).
- No changes to chat panel internals (bubbles, avatars, citations, Turnstile) — layout/width only.
- New container width: exactly `980px`. New chat thread height cap: exactly `420px`.

---

### Task 1: Widen the ask-my-agent container and rebalance the chat thread height

**Files:**
- Modify: `src/pages/demos/[slug].astro:38` (the `<main>` class attribute)
- Modify: `src/pages/demos/[slug].astro:95` (the `.article` CSS rule — add a new `.article.wide` override)
- Modify: `src/pages/demos/[slug].astro:114` (the `.chat-messages` CSS rule — `max-height`)
- Test: `tests/e2e/site.spec.ts` (new assertion), `tests/e2e/agent-chat.spec.ts` (unchanged — must keep passing)

**Interfaces:**
- Consumes: nothing from other tasks — this is the only task.
- Produces: nothing consumed elsewhere — this is the only task.

- [ ] **Step 1: Make the `<main>` class conditional**

Current line 38:
```astro
  <main id="main" class="wrap article">
```

Replace with:
```astro
  <main id="main" class={`wrap article${slug === 'ask-my-agent' ? ' wide' : ''}`}>
```

This renders `class="wrap article wide"` for `ask-my-agent` and `class="wrap article"` (unchanged) for `idp` and `automation-blueprint`.

- [ ] **Step 2: Add the `.article.wide` override and bump the chat thread height**

Current line 95:
```css
  .article{padding:120px 24px 80px;max-width:760px}
```

Change to:
```css
  .article{padding:120px 24px 80px;max-width:760px}
  .article.wide{max-width:980px}
```

Current line 114:
```css
  .chat-messages{max-height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:18px;background:var(--bg2)}
```

Change to:
```css
  .chat-messages{max-height:420px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:18px;background:var(--bg2)}
```

- [ ] **Step 3: Add an e2e assertion that the width actually changed per page**

Open `tests/e2e/site.spec.ts` and add this test (it reads the rendered `.article` element's computed width on both a widened and a non-widened demo page, confirming the conditional class took effect and the other page is unaffected):

```ts
test('ask-my-agent article is wider than the idp article', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.goto('/demos/ask-my-agent');
  const wideWidth = await page.locator('main.article').evaluate((el) => el.getBoundingClientRect().width);

  await page.goto('/demos/idp');
  const narrowWidth = await page.locator('main.article').evaluate((el) => el.getBoundingClientRect().width);

  expect(wideWidth).toBeGreaterThan(narrowWidth);
  expect(Math.round(narrowWidth)).toBe(760);
  expect(Math.round(wideWidth)).toBe(980);
});
```

Add this test in the same file as the existing `renders ... without serious a11y violations` tests (`tests/e2e/site.spec.ts`), so it shares the existing `test`/`expect` imports already at the top of that file — do not add a new import line if `expect` is already imported there.

- [ ] **Step 4: Run the test to verify it fails before the fix, then passes after**

Run: `npx playwright test tests/e2e/site.spec.ts -g "ask-my-agent article is wider"`

Before Step 1/2 are applied: FAIL (`wideWidth` equals `narrowWidth`, both 760).
After Step 1/2 are applied: PASS.

(Since Steps 1–2 are simple markup/CSS edits rather than a red/green TDD cycle, it's acceptable to write the test after making the edits — but you must still run it and see it pass, not just assume it does.)

- [ ] **Step 5: Run the full verification suite**

Run in order, all must pass:
```bash
npm run check
npm test
npm run build
npx playwright test
```
Expected: 0 type errors, all unit tests pass (68 at time of writing), build produces all 9 pages including the 3 demo routes, and all e2e tests pass including the new one from Step 3.

- [ ] **Step 6: Visual sanity check**

Start a local preview and take a screenshot comparing `/demos/ask-my-agent` (should look visibly wider) against `/demos/idp` (should look unchanged, still narrow) at a 1280px-wide viewport. Confirm:
- The chat card on `ask-my-agent` now spans close to 980px instead of 760px.
- `idp`'s content column is still visibly narrower — unchanged from before this task.
- No horizontal scrollbar appears on either page.
- The chat message thread doesn't look oddly short relative to its new width (the 360px→420px bump should make this look proportional, not stretched).

- [ ] **Step 7: Commit**

```bash
git add "src/pages/demos/[slug].astro" tests/e2e/site.spec.ts
git commit -m "feat: widen ask-my-agent demo layout from 760px to 980px

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

# Demo 01 Layout Width — Design Spec

**Date:** 2026-07-07
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

The `/demos/ask-my-agent` page reuses the same `.article{max-width:760px}` container as text-only pages (project case studies), which are tuned for prose reading width. On a normal desktop viewport this makes the chat widget look small, with large empty margins on either side. This change widens the container for that one page so the chat panel itself is bigger, addressing the core complaint directly (rather than adding a sidebar or other structural change — those were considered and explicitly rejected in favor of the simplest fix).

## 2. Scope

**In scope:** `src/pages/demos/[slug].astro` only — specifically the `ask-my-agent` branch's container width and the chat message thread's height.

**Explicitly out of scope:**
- `idp` and `automation-blueprint` demo pages keep the existing `760px` width (they're still "Coming in Phase 2" placeholders, consistent with the site's other text-style pages).
- `src/pages/work/[slug].astro` is untouched — its `.article` rule is scoped independently (per-page Astro style scoping) and was never part of this request.
- No changes to the chat panel's internal markup, bubble styling, avatars, or citations — those were redesigned and approved in a prior pass.
- No sidebar or two-column layout (considered as "Option B" during brainstorming; rejected in favor of the simpler single wider column).

## 3. Design

### 3.1 Container width
Add a `wide` modifier class to the page's `<main>` element, applied only when `slug === 'ask-my-agent'`:
```astro
<main id="main" class={`wrap article ${slug === 'ask-my-agent' ? 'wide' : ''}`}>
```
New CSS rule: `.article.wide{max-width:980px}`, which overrides the base `.article{max-width:760px}` for this page only (CSS class-combination specificity beats the single-class base rule). `idp` and `automation-blueprint` render with no `wide` class and keep the existing 760px width unchanged.

### 3.2 Chat thread proportion
At 980px the chat card becomes noticeably wider. To avoid a short-and-wide look, the message thread's height cap grows to match:
```css
.chat-messages{max-height:420px; ...}  /* was 360px */
```
No other element needs adjustment — bubbles, avatars, citation chips, the empty-state block, and the composer all already flow to fill the available width via existing flex/percentage rules.

## 4. Testing

- `npm run build` — confirm all 3 demo routes still render (idp/automation-blueprint unaffected).
- `npx playwright test` — existing e2e suite (chat streaming, chip auto-submit, a11y checks) should pass unchanged; no selectors or text content are affected by this change.
- Manual/visual check: screenshot `/demos/ask-my-agent` at a normal desktop width (e.g. 1280px) and confirm the chat widget now fills a visibly larger portion of the page, with `/demos/idp` unchanged for comparison.

## 5. Out of scope / explicitly deferred
- Sidebar layout (Option B) and full site-width column (Option C) — both considered, both rejected in favor of this simpler fix.
- Any change to `idp`/`automation-blueprint` layout — deferred until those demos actually ship.

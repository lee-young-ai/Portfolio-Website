# Demo 01 "How It Works" Flow Trace — Design Spec

**Date:** 2026-07-07
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

`/demos/ask-my-agent` feels sparse: after the recent width (760px→980px) and chat-panel height (420px→560px) changes, there's still a visible gap between the status pill and the chat widget with no supporting information, and the page reads as "just a chat box" rather than explaining what's actually happening technically. This adds a compact "how it works" visual — a 4-step trace of the RAG pipeline (Ask → Retrieve → Reason → Answer) — that gives the page more visual interest and helps a visitor understand what they're about to interact with before they type anything.

**Success criteria:** the page no longer has an empty gap above the chat widget; the new section educates the visitor about the RAG pipeline using real, accurate terminology (matching the existing "Under the hood" chip list); it matches the site's established visual language (reuses `PipelineArt.astro`'s netcard chrome, design tokens, icon set) rather than introducing a new one-off style.

## 2. Scope

**In scope:**
- New component: `src/components/AgentFlowTrace.astro`
- Modify: `src/pages/demos/[slug].astro` — render the new component conditionally for `slug === 'ask-my-agent'` only, placed between the status pill and the chat widget.

**Explicitly out of scope:**
- `idp` and `automation-blueprint` demo pages — unaffected, no flow trace added (they're still "Coming in Phase 2" placeholders).
- No changes to the chat panel itself, the "Under the hood" chip list, or any other existing component.
- No changes to `PipelineArt.astro` (the homepage's existing pipeline visual) — the new component is visually related but does not share code with it; each is independently maintainable.
- No sample-conversation preview or stats strip — considered during brainstorming and explicitly deferred (single focused addition, not a combined redesign).

## 3. Design

### 3.1 Component: `AgentFlowTrace.astro`

Self-contained, no props (content is hardcoded, same pattern as `PipelineArt.astro` — a specific, non-reusable visual for this one demo). Renders a card:

- **Header:** 3 traffic-light dots (coral / amber / teal, matching `PipelineArt`'s dot colors) + a mono filename label `agent_pipeline.trace`.
- **Body:** 4 steps in a horizontal row (desktop) with a connecting arrow between each pair:

| # | Icon (Lucide, via `astro-icon`) | Label | Caption | Icon bg tint | Arrow color (to next step) |
|---|---|---|---|---|---|
| 1 | `message-circle-question` | Ask | natural question | `color-mix(in srgb, var(--coral) 12%, transparent)` | `var(--coral)` |
| 2 | `search` | Retrieve | Vectorize search | `color-mix(in srgb, var(--amber) 14%, transparent)` | `var(--amber)` |
| 3 | `brain` | Reason | Llama 3.3 + tools | `color-mix(in srgb, var(--violet) 14%, transparent)` | `var(--violet)` |
| 4 | `circle-check-big` | Answer | grounded + cited | `color-mix(in srgb, var(--teal) 14%, transparent)` | — (last step, no outgoing arrow) |

- **Animation:** each step pulses a subtle box-shadow in its own accent color, staggered by index (`animation-delay: ${i * 0.6}s`) — same technique as `PipelineArt.astro`'s `.stage{animation:flow 2.4s linear infinite}`, but this component defines its own scoped `@keyframes` (e.g. `tracepulse`) rather than sharing `PipelineArt`'s, since Astro scopes component `<style>` blocks independently and there's no reason to couple the two files. Respects `prefers-reduced-motion` automatically via the site's existing global rule (`global.css`'s `@media(prefers-reduced-motion:reduce){*{animation:none !important}}` — no component-level work needed).
- **Accessibility:** icons and arrows are `aria-hidden="true"` (decorative); the visible text labels (`Ask`, `Retrieve`, `Reason`, `Answer`) and captions carry the actual information, so nothing is lost to assistive tech.

### 3.2 Placement

In `src/pages/demos/[slug].astro`, inserted immediately after the existing `<div class="status mono">{demo.status}</div>` line and before the `{slug === 'ask-my-agent' && (<div id="chat-widget" ...)}` block, wrapped in the same conditional:

```astro
{slug === 'ask-my-agent' && <AgentFlowTrace />}
```

### 3.3 Responsive behavior

- **Desktop (>820px, matching the site's existing bento/grid breakpoint convention):** horizontal 4-column row with arrows, as designed.
- **Narrow (≤820px):** reflows to a 2×2 grid. Arrows are hidden at this breakpoint (a 2×2 grid has no single left-to-right reading order for an arrow to point along); the numbered/ordered nature is still conveyed by the fixed left-to-right, top-to-bottom step order and labels. This differs from `PipelineArt.astro`'s mobile behavior (which hides entirely below 880px) because this component carries real informational content, not just decoration.

## 4. Testing

- `npm run build` — confirm `/demos/ask-my-agent` still builds and `idp`/`automation-blueprint` are unaffected (no `AgentFlowTrace` import/render on those pages).
- `npx playwright test` — existing e2e suite must keep passing unchanged (no existing selectors target this new content). Add one new assertion: the 4 step labels ("Ask", "Retrieve", "Reason", "Answer") are visible on `/demos/ask-my-agent`, and are absent on `/demos/idp`.
- Manual/visual check: screenshot `/demos/ask-my-agent` at desktop (1280px) and mobile (375px) widths, confirming the 4-column row at desktop and the 2×2 reflow at mobile, with no horizontal scroll introduced.

## 5. Out of scope / explicitly deferred

- Sample-conversation preview and stats strip (considered during brainstorming, deferred in favor of this single focused addition).
- Any change to `idp`/`automation-blueprint` — deferred until those demos ship.
- Any change to `PipelineArt.astro` or the homepage.

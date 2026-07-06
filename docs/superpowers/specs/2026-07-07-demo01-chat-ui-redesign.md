# Demo 01 Chat UI Redesign — Design Spec

**Date:** 2026-07-07
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

The live chat widget on `/demos/ask-my-agent` currently looks unfinished: the message area collapses to near-zero height when empty, and the Cloudflare Turnstile widget renders as a loud, default-styled box dropped inline in the form row, breaking the layout (see original screenshot: a dark rectangle overlapping the input). The backend (RAG, streaming, tool-calling, guardrails, rate-limiting) is fully live and verified — this redesign is purely about making the **frontend presentation** match that quality, so the demo reads as a professional, market-competitive product rather than a rough prototype.

**Success criteria:** the widget looks and feels like a polished support/chat product (Intercom/Linear-grade) using the site's existing warm-light design tokens; Turnstile no longer visually intrudes; the empty/loading/response states all have deliberate, designed treatments.

## 2. Scope

**In scope:** `src/pages/demos/[slug].astro` (the `ask-my-agent` branch's markup + styles) and `src/scripts/agent-chat.ts` (DOM-rendering code only).

**Explicitly out of scope (no changes):** the backend (`functions/api/agent.ts`, `src/server/**`), the SSE wire format/parsing logic in `agent-chat.ts`, any other demo page (`idp`, `automation-blueprint` teasers stay as-is), the rest of the site.

## 3. Design — "Product Card" chat panel

Approved via visual mockup comparison (Option A of two presented). Full structure:

### 3.1 Card container
A self-contained card (`border-radius: 20px`, existing `--border`/shadow tokens) replacing the current bare `.chat-widget` div. Three stacked regions: header, message thread, composer.

### 3.2 Header
- Small avatar square (gradient `--coral` → `--amber`, initials "LY")
- Name: "Finance AI Agent"
- Subtext: pulsing green status dot + "Online · Cloudflare Workers AI"
- Right-aligned mono badge: "● live" (indigo-tinted)

### 3.3 Message thread
- Each message: small avatar (bot = coral/amber gradient; user = indigo) + bubble
- Bot bubbles: card background, `--border` outline, rounded with a sharp corner facing the avatar (13px 13px 13px 3px)
- User bubbles: indigo gradient background, white text, mirrored corner rounding, right-aligned
- Grounded answers get a citation row underneath the bubble: small mono pill chips per source (teal-tinted), reusing the existing `citations` array already returned by the backend — no backend change needed, just render location
- Typing/streaming indicator: three-dot pulse bubble shown while the SSE stream is active, replaced by the real streamed text as deltas arrive (same incremental-render approach already in `agent-chat.ts`, just restyled)
- **Empty state** (before any message sent): centered icon + "Ask about a real project" + subtitle + 3 suggested-prompt chips (e.g. "Biggest impact?", "List your skills", "IDP accuracy?"). Clicking a chip **auto-fills and immediately submits** the form (fires the existing submit handler programmatically) — not just a fill-then-wait-for-manual-send.
- Container keeps `aria-live="polite"` on the scrollable thread element (already present today) so streamed responses are announced.

### 3.4 Composer
- Text input (unchanged behavior) + a small "Verified ✓" mono badge (teal) + circular gradient send button (replaces the current rectangular "Send" button)
- The "Verified" badge's presence is driven by Turnstile's own success callback — see §4.

### 3.5 "Under the hood" section (below the card)
- Replaces the current flat tag list with the same visual chip style but adds a "▾ show details" toggle line as a heading — **collapsed by default** on page load. Clicking toggles a `hidden` attribute on the chip row. Pure CSS/JS, no new dependency.

## 4. Turnstile — behavioral fix, not just cosmetic

**Root cause of the original bug:** the widget div has no `data-appearance` attribute, so Cloudflare Turnstile defaults to `always` (widget is permanently visible as a ~300×65px box) — this is what produced the dark rectangle in the screenshot.

**Fix:** set `data-appearance="interaction-only"` on the `.cf-turnstile` div. In this mode, Turnstile solves silently in the background for the common case and stays invisible; it only expands to show an interactive challenge if Cloudflare's risk engine flags the request as needing one. This is Cloudflare's standard recommended mode for exactly this "shouldn't visually intrude" use case.

**"Verified" badge wiring:** add a `data-callback="onTurnstileSuccess"` attribute pointing to a small global function (defined in `agent-chat.ts`) that toggles a CSS class showing the "Verified ✓" badge once Turnstile's token is actually issued. Before that point, the composer simply omits the badge (no fake/placeholder state needed — submitting before verification completes is already handled server-side via the existing `verifyTurnstile` check, which will correctly reject with the existing 403 flow if a user somehow submits before the token exists).

## 5. Implementation notes for `agent-chat.ts`

The networking/SSE-parsing logic (fetch call, stream reading, delta accumulation, citation parsing) is **unchanged**. Only the DOM-construction parts change:
- `appendMessage()` needs to also render an avatar element and (for bot messages) a citation-chip row container
- A new small helper renders the empty-state block and wires the 3 suggested-prompt chips' click → auto-submit behavior
- A new small helper wires the "▾ show details" toggle
- A new `onTurnstileSuccess` callback (exposed on `window` since Turnstile's `data-callback` is referenced by global function name, per Turnstile's API) sets the verified-badge visibility

No changes to `functions/api/agent.ts` or anything under `src/server/`.

## 6. Testing

- Existing `tests/e2e/agent-chat.spec.ts` (mocked `/api/agent` route) needs updates to match new selectors (avatar/citation markup) but the same 2 test cases (streamed reply renders, 4xx error renders) still apply unchanged in intent.
- Add one new e2e case: clicking a suggested-prompt chip auto-submits (asserts the user bubble appears with the chip's text, without a separate manual submit action).
- Manual verification: load the real deployed page, confirm Turnstile no longer shows a visible box in the normal case, confirm the "Verified" badge appears once solved.

## 7. Out of scope / explicitly deferred
- No changes to Demo 02/03 teaser pages.
- No changes to backend logic, rate limiting, guardrails, or the RAG/tool-calling pipeline — all already live and verified.
- No new design tokens — this reuses the existing warm-light two-tier token system exactly as-is.

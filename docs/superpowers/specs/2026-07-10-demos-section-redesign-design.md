# Home Page Live Demos Section Redesign — Design Spec

**Date:** 2026-07-10
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

The home page's "Live Demos" section (`src/components/DemosSection.astro`) was originally built for 3 demo teasers: one large "feature" card (Demo 01) beside a stacked column of two smaller cards (Demo 02, Demo 03). Demo 03 was recently hidden from this section (not being developed yet), leaving a single, visually sparse mini-card awkwardly filling a column meant for two — an unbalanced, unfinished-looking layout. This redesign treats the two remaining live demos as equally prominent, giving each an identical-structure "feature card" (badge, title, description, rich preview, CTA) side by side.

**Success criteria:** both demo cards read as equally substantial and polished; no leftover asymmetry from the old 3-slot layout; Demo 02's card gains a real visual preview (it currently has none) so it's not just enriched by size but by actual content richness, matching Demo 01's card.

## 2. Scope

**In scope:**
- `src/components/DemosSection.astro` — grid changes to equal 2 columns; Demo 02's markup is rebuilt inline to mirror Demo 01's card structure exactly (same classes: `card feature reveal`, `badge`, `term`/`bar`/`body`, `run`); new preview widget for Demo 02 (document icon + 3 extracted-field rows with confidence dots, styled consistently with the real IDP demo's confidence-indicator colors).
- `src/components/DemoCard.astro` — deleted. It's used exactly once after this change (Demo 02), and that usage needs full bespoke markup rather than the generic mini-card template it was built for — keeping it around as a one-callsite wrapper would be unnecessary indirection.

**Explicitly out of scope:**
- No changes to the actual `/demos/ask-my-agent` or `/demos/idp` pages themselves.
- No changes to the section's intro copy (eyebrow/heading/paragraph).
- No re-adding Demo 03 to this section (still hidden per the earlier decision).

## 3. Design

### 3.1 Layout

`.grid` changes from `grid-template-columns:1.5fr 1fr` to `grid-template-columns:1fr 1fr` — two equal columns. The `<div class="minis">` wrapper is removed entirely (it existed to stack multiple small cards in the narrow column; with one card per column now, both are direct grid children, matching Demo 01's existing structure). The `.minis` CSS rule and the stretch-fix rule added in the previous task (`.minis :global(.card){flex:1;...}`) are both removed as dead code.

### 3.2 Demo 01's card

Unchanged in markup and content — only its effective width changes (from 1.5fr's larger share to an equal 1fr share of the row).

### 3.3 Demo 02's card (rebuilt)

Reuses Demo 01's exact class structure so both cards are styled by the same CSS rules (`.feature h3`, `.term`, `.bar`, `.body`, `.run`, etc.) — true visual parity, not just similar-looking duplicated CSS:

```
<a class="card feature reveal" href="/demos/idp">
  badge: "● Demo 02 — IDP"
  h3: "Document → structured data"
  p.muted: "Paste an invoice / delivery order — watch it extract clean JSON."
  .term (dot header: amber/teal/indigo dots, label "delivery-order.jpg → extract"):
    .body containing:
      - a document icon badge (Lucide `file-text`, amber-tinted, matching the site's established icon-badge pattern)
      - 3 field rows, each with a label, a sample value, and a confidence dot:
        - Vendor: "Acme Trading" — high confidence (teal dot)
        - Total: "RM 1,240.00" — high confidence (teal dot)
        - Date: "18 Feb 2026" — medium confidence (amber dot)
  .run: "▶ open demo →"
</a>
```

The mixed confidence levels (2 high, 1 medium) are deliberate — showing a uniform "all perfect" preview would undersell what the confidence-indicator feature actually demonstrates on the real demo page.

### 3.4 Cleanup

Delete `src/components/DemoCard.astro` (confirmed via grep to have exactly one remaining usage, which is being replaced by inline markup per §3.3 — no other file imports it).

## 4. Testing

- `npm run build` — confirms no broken import (the `DemoCard` import is removed from `DemosSection.astro`, and the file itself is deleted).
- `npm test` — regression check, no server-side logic touched so results should be unchanged.
- Manual/visual check: screenshot the home page's Live Demos section at 1280px, 820px (2-column breakpoint), and 375px, confirming both cards look equally substantial with no leftover empty space, and that Demo 02's new preview renders correctly (icon + 3 field rows + confidence dots in the right colors).
- No new automated test is required for this purely presentational content change, consistent with how the prior project-tile redesign was tested.

## 5. Out of scope / explicitly deferred

- Re-introducing Demo 03 to this section — deferred until it's actually built.
- Any change to the individual demo pages themselves.

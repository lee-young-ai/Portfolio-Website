# Demo 02 (IDP) — Layout Width + Color Restraint — Design Spec

**Date:** 2026-07-10
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

`/demos/idp` currently renders at the site's default `760px` text-page width and uses five accent colors (coral, amber, violet, teal, plus their `-text` variants) across its upload panel, pipeline trace, and result view. Two problems reported:

1. **Too narrow.** The result view is a two-column split (document image + structured fields/table), which needs more room than prose. `/demos/ask-my-agent` already solved an analogous problem with a `.article.wide` (`980px`) modifier; `idp` was explicitly excluded from that change at the time because it was still a placeholder (see `docs/superpowers/specs/2026-07-07-demo01-layout-width-design.md` §2). It is no longer a placeholder.
2. **Doesn't read as a serious data tool.** Multiple accent hues (coral/amber gradient buttons, a 3-color amber/violet/teal pipeline trace, teal/amber/coral confidence badges) appear at once in a small area, closer to a marketing page than a document-extraction product like Docsumo/Rossum/Textract.

**Success criteria:** `/demos/idp` matches `/demos/ask-my-agent`'s width, and reads as a restrained, single-accent data tool — with color reserved for functional signal (confidence/validation state), not decoration.

## 2. Scope

**In scope:**
- `src/pages/demos/[slug].astro` — extend the existing `.wide` (`980px`) modifier to `slug === 'idp'` (currently only `ask-my-agent`)
- `src/components/IdpResultPanel.astro` — replace the coral→amber gradient action buttons with flat amber
- `src/components/IdpUploadPanel.astro` — replace the same coral→amber gradient on the PDF-preview `.btn` ("Use this page") with flat amber, matching §3.2. Its dropzone/sample hover states are already amber-only and need no change.
- `src/components/IdpFlowTrace.astro` — collapse the 3 pipeline stages from amber/violet/teal to a single amber accent, differentiated only by the existing active/done opacity state (no new CSS mechanism)

**Explicitly out of scope:**
- `IdpUploadPanel.astro`'s dropzone/sample hover states — already amber-only, no changes needed there
- Confidence badges (`conf-high`/`conf-medium`/`conf-low`) and validation-check icons (`✓`/`!`) in `IdpResultPanel.astro` — teal/amber/coral stay exactly as-is here; this is the one place multiple hues are semantically required (they encode extraction confidence and validation pass/warn state, not decoration) and is unaffected by this change
- The pipeline trace's 3 small "terminal window" dots (`<i style="background:var(--coral/amber/teal)">`) at the top of `IdpFlowTrace.astro` — kept as-is. These mimic the conventional macOS traffic-light window-chrome motif (a widely recognized "this is technical output" visual cue), are 9px and purely decorative, and don't compete with the data below. If this reads as inconsistent with the "single accent" rule once implemented, it's a one-line follow-up change (`background:var(--amber)` on all three)
- No new colors or CSS variables — every change reuses existing tokens from `tokens.css`
- `ask-my-agent` and `automation-blueprint` demo pages — untouched
- No changes to markup structure, copy, or the extraction pipeline itself — this spec is styling-only

## 3. Design

### 3.1 Width

Add `'idp'` to the existing ternary in `src/pages/demos/[slug].astro`:
```astro
<main id="main" class={`wrap article${slug === 'ask-my-agent' || slug === 'idp' ? ' wide' : ''}`}>
```
`.article.wide{max-width:980px}` already exists (from the Demo 01 width change) and needs no modification. `automation-blueprint` is unaffected (stays `760px`, still a placeholder). The result panel's internal breakpoint (`@media(max-width:780px){.split{grid-template-columns:1fr}}`) is unaffected since `980px` is well above it.

### 3.2 Restrained single-accent color treatment

**Action buttons** (`IdpResultPanel.astro`, and the matching `.btn` rule duplicated in `IdpUploadPanel.astro` for the PDF-preview "Use this page" button):
```css
/* was: */
.btn{background:linear-gradient(135deg,var(--coral),var(--amber));color:var(--card); ...}
/* becomes: */
.btn{background:var(--amber);color:var(--ink); ...}
```
Apply this same edit in both files — they currently duplicate the identical `.btn` rule. (`.btn.ghost` and `.btn.disabled` are already neutral/gray and need no change.) Dark ink text on flat amber keeps contrast comfortably above the site's existing pattern (the same `--ink`-on-`--amber` pairing the design already uses elsewhere for legibility), whereas the previous white-on-gradient text was the weaker-contrast option of the two.

**Pipeline trace** (`IdpFlowTrace.astro`): the `steps` array's per-stage `accent` currently varies (`--amber` / `--violet` / `--teal`); change all three to `--amber`. The existing `.step{opacity:.45}` / `.step.active,.step.done{opacity:1}` rule already differentiates pipeline progress without color, so no other CSS changes are needed — the pulse glow (`--pulse`) and icon tint simply resolve to amber for every stage instead of three different hues.

**Everything else is unchanged**, including all confidence-badge and validation-check colors, which are the one place multiple hues remain (see §2, out of scope) because they encode real extraction/validation state rather than decoration.

## 4. Testing

- `npm run build` — confirm `/demos/idp` builds and `ask-my-agent`/`automation-blueprint` are unaffected.
- Manual/visual: screenshot `/demos/idp` at 1280px desktop width before/after, confirming (a) the page now matches `ask-my-agent`'s width and (b) buttons and pipeline trace show a single amber accent with confidence badges as the only other colors present.
- No unit or e2e test changes expected — this is a pure CSS/markup styling change with no behavioral or DOM-structure impact; existing Playwright IDP tests (selectors, not colors) should pass unchanged.

## 5. Out of scope / explicitly deferred

- Traffic-light dots in the pipeline trace header — kept as a deliberate exception (see §2); revisit only if it reads as inconsistent once shipped.
- Any change to the confidence-badge or validation-check color coding.
- Any change to `ask-my-agent` or `automation-blueprint`.
- The OCR→LLM extraction architecture question raised alongside this request — tracked as a separate, independent brainstorm/spec (backend concern, not addressed here).

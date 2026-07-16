# Demo 3 (Agent Observability Dashboard) — Professional Redesign

## Problem

Demo 3's current UI (`src/components/ObservabilityDashboard.astro` +
`src/scripts/observability.ts`) works correctly but doesn't read as a
professional monitoring dashboard:

- The 14-day trend chart combines chat and IDP request counts into a single
  bar per day, even though the API (`dailySeries`) already returns them as
  separate `chatCount`/`idpCount` fields — real information is discarded
  before it reaches the chart.
- Loading state is a single line of plain text ("Loading live telemetry…")
  with no structure, so content pops in abruptly once the fetch resolves.
- Data loads once on page view and never updates — for a page explicitly
  framed as "live telemetry," it doesn't feel live.
- Stats and chart are loosely stacked with `<h2>` headers rather than
  grouped into bounded panels, and numbers have no visual health signal
  (a 0.4% guardrail block rate and a 20% one render identically).
- Errors render as a bare red sentence with no recovery action.

## Goals

1. Redesign the layout as a proper dashboard: bounded KPI panels, tabular
   figures, color-coded health status — while staying inside the site's
   existing warm token system (no new palette, no dark mode).
2. Fix the trend chart to show chat vs. IDP as two distinct series.
3. Fix perceived and actual "liveness": skeleton loading state, and
   auto-refresh with a visible "updated Xs ago" indicator.
4. No new dependencies, no backend/API changes — this is scoped entirely to
   `ObservabilityDashboard.astro` and `observability.ts`.

## Non-goals

- No dark mode / alternate theme system.
- No charting library (Chart.js, Recharts, etc.) — stays hand-rolled inline
  SVG, consistent with the project's zero-heavy-dependency approach.
- No changes to `src/server/observability-handler.ts` or the `/api/observability`
  response shape — `dailySeries` already contains everything needed.

## Design

### 1. Layout & visual structure

Reorganize into bounded panels (bordered sections with headers) instead of
loosely stacked stats:

- **Hero KPI row** (4 cards): Total requests, 7d requests, Avg latency,
  Guardrail block rate. Numbers render in tabular/monospace figures
  (JetBrains Mono, already in the type system). Each card gets a small
  color-coded status dot:
  - Guardrail block rate: green &lt;2%, amber 2–5%, red &gt;5%
  - Avg latency: green &lt;500ms, amber 500ms–1.5s, red &gt;1.5s (thresholds
    are a starting point — tune after seeing real production numbers)
  - Total/7d request cards: no status color (no "healthy" threshold applies
    to raw counts) — status dots only appear where a health judgment makes
    sense, never decoratively.
- **"Request Trend" panel**: the two-series chart (see §2) with a legend.
- **"Finance AI Agent" panel**: existing tool-usage chips, moved inside a
  bordered panel with a header (same chip styling as today).
- **"Document Extraction (IDP)" panel**: the 3 existing IDP stats (total
  extractions, avg confidence, validation pass rate), same tabular-number
  treatment as the hero row.

Colors stay within existing tokens only: `--card`, `--border`, `--indigo`,
`--coral`, `--teal`, `--amber`, `--green`/`--green-text` (new use — status
dots), plus a red/danger tone. **`tokens.css` currently has no explicit
danger/red token** (`--coral` is an orange-red brand color, not a semantic
danger color) — this design adds one dedicated CSS custom property for the
red status state (e.g. `--danger: #dc2626`) rather than repurposing
`--coral`, so brand color and semantic "something's wrong" color don't
collide.

### 2. Chart rework

Replace the CSS-grid-of-divs bar chart with a hand-rolled inline SVG
line/area chart showing two series:

- Indigo line = Finance AI Agent (chat) requests/day, ~15% opacity fill
  underneath
- Coral line = IDP requests/day, ~15% opacity fill underneath
- Legend labeling both series by name (not color-only, per WCAG
  color-not-only guidance)
- Hover/tap on a point shows both series' exact values for that day (an
  extension of the existing single-value tooltip pattern — same CSS-based
  tooltip technique already used in the current `.obs-bar`, generalized to
  a point marker)
- Falls back to the existing "not enough data yet" empty state when both
  series are entirely zero

`observability.ts`'s `renderDashboard()` changes from building 14 `<div class="obs-bar">`
elements to building a single inline `<svg>` with two `<polyline>` (or
`<path>`) elements plus per-point hit targets for the tooltip. No new
libraries; SVG generation stays string/DOM-based like the rest of the file.

### 3. Loading, live-refresh & error handling

- **Loading state**: a skeleton — gray placeholder blocks shaped like the
  real KPI cards/panels/chart, shown immediately on page load and replaced
  by real content once the fetch resolves. Pure CSS (shimmer via
  `@keyframes` + `background-position`), no JS/bundle cost. Skeleton
  dimensions match final content sizes to avoid layout shift.
- **Live refresh**: `loadObservability()` re-runs on a 60s interval
  (matches the server's existing `Cache-Control: public, max-age=60`, so
  polling doesn't outpace the server's own cache freshness). A small
  "● live · updated Xs ago" indicator near the top of the dashboard updates
  each tick. Polling **pauses when `document.visibilityState !== 'visible'`**
  and resumes (with an immediate refresh) when the tab becomes visible
  again, via a `visibilitychange` listener — avoids wasted background
  requests.
- **Error handling**: on fetch failure, render a bordered error panel
  (matching the new panel style) with the existing error copy plus a
  **Retry** button that re-triggers `loadObservability()` immediately,
  instead of today's bare sentence with no recovery path.
- **Reduced motion**: skeleton shimmer and the live-pulse dot animation
  both respect `prefers-reduced-motion` (existing site convention, see
  `.head-sub .dot` in `demos/[slug].astro` and `.obs-bar` transitions in
  the current dashboard).

### Testing

- `tests/e2e/site.spec.ts` already covers this page: an axe-core a11y check
  on `/demos/agent-observability`, and a no-horizontal-scroll check at
  375px specifically for the trend chart. Both must keep passing against
  the new panel/chart/skeleton markup — verified against real rendered
  content, not assumed from the design alone. Update test selectors only
  if the new DOM structure genuinely requires it (e.g. if `.obs-trend`'s
  children change shape).
- New unit-testable logic: the two-series SVG path/polyline builder (pure
  function: `dailySeries` → point coordinates) and the status-color
  threshold function (`avgLatencyMs`/`guardrailBlockRate` → green/amber/red)
  should each get direct Vitest coverage, consistent with the project's
  existing pattern of testing pure logic separately from DOM rendering.
- Manual check: auto-refresh actually pauses on tab-hide and resumes on
  tab-show (not easily covered by the existing Playwright suite without a
  new test using `page.evaluate` to fire `visibilitychange` — worth adding
  if time allows, not blocking).

## Open items for the implementation plan

- Exact green/amber/red thresholds for latency are a starting guess (§1) —
  fine to ship and tune once real production latency data is visible on
  the redesigned dashboard itself.
- Whether the "updated Xs ago" text needs an `aria-live="polite"` region
  (likely yes, to announce updates to screen reader users without being
  disruptive) — implementation detail to confirm during the plan.

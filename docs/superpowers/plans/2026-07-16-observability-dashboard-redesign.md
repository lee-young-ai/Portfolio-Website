# Demo 3 Dashboard Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rework the Agent Observability Dashboard (Demo 3) into a professional monitoring-dashboard UI — bounded KPI panels with color-coded health status, a real two-series (chat vs IDP) trend chart, skeleton loading, and 60s auto-refresh — without leaving the site's existing warm token system or adding dependencies.

**Architecture:** All changes are client-side and confined to `src/components/ObservabilityDashboard.astro` (markup/CSS) and `src/scripts/observability.ts` (rendering/data logic), plus one small token addition to `src/styles/tokens.css`. No backend or `/api/observability` response-shape changes — `dailySeries` already carries `chatCount`/`idpCount` separately.

**Tech Stack:** Astro 5, TypeScript, hand-rolled inline SVG (no charting library), Vitest for unit tests, Playwright + axe-core for e2e/a11y.

## Global Constraints

- No new npm dependencies (spec §Non-goals).
- No dark mode / new color palette — reuse existing tokens (`--card`, `--border`, `--indigo`, `--coral`, `--teal`, `--amber`, `--green`) plus one new `--danger` token (spec §1).
- No backend or `/api/observability` schema changes (spec §Non-goals).
- Auto-refresh interval is 60s, matching the server's existing `Cache-Control: public, max-age=60` (spec §3).
- Refresh must pause when `document.visibilityState !== 'visible'` and resume on visibility return (spec §3).
- All new animations (skeleton shimmer, live-pulse dot) must respect `prefers-reduced-motion` (spec §3).
- Numeric KPI values render in monospace/tabular figures via the existing global `.mono` utility class (spec §1).
- `tests/e2e/site.spec.ts`'s existing a11y sweep and the `agent-observability trend chart has no horizontal scroll at 375px` test must keep passing (spec §Testing).

---

### Task 1: `buildTrendChart` — two-series SVG point builder

**Files:**
- Modify: `src/scripts/observability.ts` (add types + function near the top, after the existing `ObservabilityResponse`-adjacent types)
- Test: `src/scripts/observability.test.ts` (new file)

**Interfaces:**
- Produces: `export interface DailyPoint { date: string; chatCount: number; idpCount: number }`
- Produces: `export interface TrendPoint { x: number; date: string; chatCount: number; chatY: number; idpCount: number; idpY: number }`
- Produces: `export interface TrendChartData { chatLine: string; chatArea: string; idpLine: string; idpArea: string; maxCount: number; points: TrendPoint[] }`
- Produces: `export const CHART_WIDTH = 280`, `export const CHART_HEIGHT = 100`, `export const CHART_PAD_TOP = 10`
- Produces: `export function buildTrendChart(dailySeries: DailyPoint[]): TrendChartData`

- [ ] **Step 1: Create the test file with a failing test for a two-point series**

Create `src/scripts/observability.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { buildTrendChart, CHART_WIDTH, CHART_HEIGHT, CHART_PAD_TOP } from './observability';

describe('buildTrendChart', () => {
  it('scales both series against the max of either series (not their sum)', () => {
    const result = buildTrendChart([
      { date: '2026-07-01', chatCount: 0, idpCount: 0 },
      { date: '2026-07-02', chatCount: 10, idpCount: 2 },
    ]);
    expect(result.maxCount).toBe(10);
    // Second point's chat value is the max -> sits at the top (y = CHART_PAD_TOP)
    expect(result.points[1].chatY).toBe(CHART_PAD_TOP);
    // First point's chat value is 0 -> sits at the bottom (y = CHART_HEIGHT)
    expect(result.points[0].chatY).toBe(CHART_HEIGHT);
    // idp=2 of max=10 -> 20% up from the bottom
    const usable = CHART_HEIGHT - CHART_PAD_TOP;
    expect(result.points[1].idpY).toBeCloseTo(CHART_PAD_TOP + (1 - 2 / 10) * usable, 1);
  });

  it('spaces x coordinates evenly across CHART_WIDTH', () => {
    const series = Array.from({ length: 4 }, (_, i) => ({ date: `d${i}`, chatCount: 1, idpCount: 1 }));
    const result = buildTrendChart(series);
    expect(result.points.map((p) => p.x)).toEqual([0, CHART_WIDTH / 3, (CHART_WIDTH / 3) * 2, CHART_WIDTH]);
  });

  it('treats an all-zero series as maxCount=1 (avoids division by zero)', () => {
    const result = buildTrendChart([{ date: '2026-07-01', chatCount: 0, idpCount: 0 }]);
    expect(result.maxCount).toBe(1);
    expect(result.points[0].chatY).toBe(CHART_HEIGHT);
  });

  it('builds closed-polygon area strings ending at the two bottom corners', () => {
    const result = buildTrendChart([{ date: '2026-07-01', chatCount: 1, idpCount: 1 }]);
    expect(result.chatArea.endsWith(`${CHART_WIDTH},${CHART_HEIGHT} 0,${CHART_HEIGHT}`)).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/scripts/observability.test.ts`
Expected: FAIL — `buildTrendChart` is not exported from `./observability` (or the module doesn't export it yet).

- [ ] **Step 3: Add the types and function to `observability.ts`**

At the top of `src/scripts/observability.ts`, replace the existing `interface ObservabilityResponse { ... }` block (lines 1-20) with:

```typescript
export interface DailyPoint {
  date: string;
  chatCount: number;
  idpCount: number;
}

interface ObservabilityResponse {
  chat: {
    totalRequests: number;
    totalRequests7d: number;
    avgLatencyMs: number | null;
    guardrailBlockRate: number;
    rateLimitedRate: number;
    toolUsage: { tool: string; count: number }[];
  };
  idp: {
    totalRequests: number;
    totalRequests7d: number;
    avgLatencyMs: number | null;
    avgConfidence: number | null;
    validationPassRate: number | null;
    guardrailBlockRate: number;
    rateLimitedRate: number;
  };
  dailySeries: DailyPoint[];
}

export interface TrendPoint {
  x: number;
  date: string;
  chatCount: number;
  chatY: number;
  idpCount: number;
  idpY: number;
}

export interface TrendChartData {
  chatLine: string;
  chatArea: string;
  idpLine: string;
  idpArea: string;
  maxCount: number;
  points: TrendPoint[];
}

export const CHART_WIDTH = 280;
export const CHART_HEIGHT = 100;
export const CHART_PAD_TOP = 10;

export function buildTrendChart(dailySeries: DailyPoint[]): TrendChartData {
  const maxCount = Math.max(1, ...dailySeries.map((d) => Math.max(d.chatCount, d.idpCount)));
  const usableHeight = CHART_HEIGHT - CHART_PAD_TOP;
  const stepX = dailySeries.length > 1 ? CHART_WIDTH / (dailySeries.length - 1) : 0;
  const toY = (count: number): number => Number((CHART_PAD_TOP + (1 - count / maxCount) * usableHeight).toFixed(1));

  const points: TrendPoint[] = dailySeries.map((d, i) => ({
    x: Number((i * stepX).toFixed(1)),
    date: d.date,
    chatCount: d.chatCount,
    chatY: toY(d.chatCount),
    idpCount: d.idpCount,
    idpY: toY(d.idpCount),
  }));

  const chatLine = points.map((p) => `${p.x},${p.chatY}`).join(' ');
  const idpLine = points.map((p) => `${p.x},${p.idpY}`).join(' ');
  const chatArea = `${chatLine} ${CHART_WIDTH},${CHART_HEIGHT} 0,${CHART_HEIGHT}`;
  const idpArea = `${idpLine} ${CHART_WIDTH},${CHART_HEIGHT} 0,${CHART_HEIGHT}`;

  return { chatLine, chatArea, idpLine, idpArea, maxCount, points };
}
```

Leave the rest of the file (from `function el(id: string)` onward) unchanged for now — later tasks modify it.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/scripts/observability.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/scripts/observability.ts src/scripts/observability.test.ts
git commit -m "feat: add buildTrendChart pure function for two-series trend data"
```

---

### Task 2: Status-threshold pure functions

**Files:**
- Modify: `src/scripts/observability.ts`
- Test: `src/scripts/observability.test.ts`

**Interfaces:**
- Consumes: nothing from Task 1
- Produces: `export type Status = 'good' | 'warn' | 'bad'`
- Produces: `export function statusForBlockRate(rate: number): Status`
- Produces: `export function statusForLatency(ms: number | null): Status | 'none'`

- [ ] **Step 1: Add failing tests**

Append to `src/scripts/observability.test.ts`:

```typescript
import { statusForBlockRate, statusForLatency } from './observability';

describe('statusForBlockRate', () => {
  it('is good under 2%', () => {
    expect(statusForBlockRate(0.01)).toBe('good');
  });
  it('is warn between 2% and 5%', () => {
    expect(statusForBlockRate(0.02)).toBe('warn');
    expect(statusForBlockRate(0.05)).toBe('warn');
  });
  it('is bad above 5%', () => {
    expect(statusForBlockRate(0.051)).toBe('bad');
  });
});

describe('statusForLatency', () => {
  it('is none when latency is null (no data yet)', () => {
    expect(statusForLatency(null)).toBe('none');
  });
  it('is good under 500ms', () => {
    expect(statusForLatency(499)).toBe('good');
  });
  it('is warn between 500ms and 1500ms', () => {
    expect(statusForLatency(500)).toBe('warn');
    expect(statusForLatency(1500)).toBe('warn');
  });
  it('is bad above 1500ms', () => {
    expect(statusForLatency(1501)).toBe('bad');
  });
});
```

(Add the `statusForBlockRate, statusForLatency` names to the existing `import { buildTrendChart, ... } from './observability';` line at the top of the test file rather than a second import statement.)

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/scripts/observability.test.ts`
Expected: FAIL — `statusForBlockRate`/`statusForLatency` not exported.

- [ ] **Step 3: Implement in `observability.ts`**

Add directly below the `buildTrendChart` function from Task 1:

```typescript
export type Status = 'good' | 'warn' | 'bad';

export function statusForBlockRate(rate: number): Status {
  if (rate > 0.05) return 'bad';
  if (rate >= 0.02) return 'warn';
  return 'good';
}

export function statusForLatency(ms: number | null): Status | 'none' {
  if (ms === null) return 'none';
  if (ms > 1500) return 'bad';
  if (ms >= 500) return 'warn';
  return 'good';
}
```

- [ ] **Step 4: Run to verify all tests pass**

Run: `npx vitest run src/scripts/observability.test.ts`
Expected: PASS (11 tests total)

- [ ] **Step 5: Commit**

```bash
git add src/scripts/observability.ts src/scripts/observability.test.ts
git commit -m "feat: add statusForBlockRate/statusForLatency threshold functions"
```

---

### Task 3: Rewrite dashboard markup, styles, and rendering

This is the integration task: the new panel-based markup and the JS that
populates it are tightly coupled (the JS writes into specific element IDs
the markup defines), so they change together as one reviewable unit.

**Files:**
- Modify: `src/styles/tokens.css`
- Modify: `src/components/ObservabilityDashboard.astro` (full rewrite of body + `<style>`)
- Modify: `src/scripts/observability.ts` (rewrite `renderDashboard`, add `renderTrendChart`, `setStatusDot`, `bindRetry`; `renderHomePreview` and `loadObservability`'s happy path are unchanged in shape but `loadObservability`'s catch branch changes)
- Modify: `tests/e2e/site.spec.ts` (update the trend-chart selector; add the observability page to the a11y sweep)

**Interfaces:**
- Consumes: `buildTrendChart`, `TrendPoint`, `TrendChartData`, `CHART_WIDTH`, `CHART_HEIGHT` (Task 1); `Status`, `statusForBlockRate`, `statusForLatency` (Task 2)
- Produces: `function renderTrendChart(dailySeries: DailyPoint[]): void` (module-private, used by `renderDashboard`)
- Produces: `function setStatusDot(id: string, status: Status | 'none'): void` (module-private)
- Produces: `function bindRetry(): void` (module-private, called once at module load)
- Produces (for Task 4 to consume): module-level `let hasLoadedOnce = false` flag inside `observability.ts`, and the element IDs `obs-skeleton`, `obs-content`, `obs-error`, `obs-retry`, `obs-updated` in the rendered markup

- [ ] **Step 1: Add the `--danger` token**

In `src/styles/tokens.css`, in the line starting `--coral:#f0653b; --amber:#f59e0b; ...`, add `--danger:#dc2626;` immediately after `--rose:#db2777;`:

```css
:root {
  --bg:#faf3e8; --bg2:#f3e8d6; --card:#fffdf9; --ink:#231d18; --muted:#6b6156;
  --border:rgba(60,45,30,0.12);
  --coral:#f0653b; --amber:#f59e0b; --violet:#8b5cf6; --indigo:#5b4be8; --teal:#0d9488; --green:#16a34a; --rose:#db2777; --danger:#dc2626;
  --coral-text:#b23a0c; --amber-text:#9a4508; --violet-text:#6d3fd6; --teal-text:#0a6f66; --green-text:#146c34; --rose-text:#9d174d;
  --radius:18px;
  --font-head:'Space Grotesk', system-ui, sans-serif;
  --font-body:'DM Sans', system-ui, sans-serif;
  --font-mono:'JetBrains Mono', ui-monospace, monospace;
  --wrap:1120px;
}
```

- [ ] **Step 2: Replace `ObservabilityDashboard.astro` entirely**

Replace the full contents of `src/components/ObservabilityDashboard.astro` with:

```astro
---
---
<div id="obs-dashboard" class="obs-dashboard">
  <p class="obs-mcp-note">This same data is also available as a real <a href="https://modelcontextprotocol.io/" target="_blank" rel="noopener noreferrer">MCP</a> server — <code>https://lee-young-mcp.l-young0428-ly.workers.dev/mcp</code> — try it in Claude Desktop or any MCP client.</p>

  <div class="obs-skel-wrap" id="obs-skeleton" aria-hidden="true">
    <div class="obs-skel-row">
      <div class="obs-skel obs-skel-card"></div>
      <div class="obs-skel obs-skel-card"></div>
      <div class="obs-skel obs-skel-card"></div>
      <div class="obs-skel obs-skel-card"></div>
    </div>
    <div class="obs-skel obs-skel-panel"></div>
    <div class="obs-skel obs-skel-panel"></div>
  </div>

  <div class="obs-content" id="obs-content" hidden>
    <div class="obs-live mono" id="obs-updated" aria-live="polite"><span class="obs-live-dot"></span> live</div>

    <div class="obs-kpi-row">
      <div class="obs-panel obs-kpi"><span class="obs-n mono" id="obs-stat-total">–</span><span class="obs-l">Total requests</span></div>
      <div class="obs-panel obs-kpi"><span class="obs-n mono" id="obs-stat-7d">–</span><span class="obs-l">Requests (7d)</span></div>
      <div class="obs-panel obs-kpi"><span class="obs-status" id="obs-status-latency"></span><span class="obs-n mono" id="obs-stat-latency">–</span><span class="obs-l">Avg. latency</span></div>
      <div class="obs-panel obs-kpi"><span class="obs-status" id="obs-status-blocked"></span><span class="obs-n mono" id="obs-stat-blocked">–</span><span class="obs-l">Guardrail block rate</span></div>
    </div>

    <div class="obs-panel obs-section">
      <h2>Request trend <span class="obs-l">— last 14 days</span></h2>
      <div class="obs-trend" id="obs-trend"></div>
      <p class="obs-empty" id="obs-trend-empty" hidden>Not enough data yet — check back after a few more visitors try the demos.</p>
      <div class="obs-legend">
        <span class="obs-legend-item"><i class="obs-legend-dot obs-legend-chat"></i>Finance AI Agent</span>
        <span class="obs-legend-item"><i class="obs-legend-dot obs-legend-idp"></i>IDP extraction</span>
      </div>
    </div>

    <div class="obs-panel obs-section">
      <h2>Tool usage — Finance AI Agent</h2>
      <ul class="obs-tools" id="obs-tools"></ul>
      <p class="obs-empty" id="obs-tools-empty" hidden>No tool calls recorded yet.</p>
    </div>

    <div class="obs-panel obs-section">
      <h2>Document extraction — IDP</h2>
      <div class="obs-kpi-row">
        <div class="obs-kpi"><span class="obs-n mono" id="obs-stat-idp-total">–</span><span class="obs-l">Total extractions</span></div>
        <div class="obs-kpi"><span class="obs-n mono" id="obs-stat-idp-confidence">–</span><span class="obs-l">Avg. confidence</span></div>
        <div class="obs-kpi"><span class="obs-n mono" id="obs-stat-idp-validated">–</span><span class="obs-l">Validation pass rate</span></div>
      </div>
    </div>
  </div>

  <div class="obs-panel obs-error" id="obs-error" hidden>
    <p>Couldn't load live telemetry right now.</p>
    <button type="button" class="btn btn-ghost obs-retry" id="obs-retry">Retry</button>
  </div>
</div>
<style>
  .obs-dashboard{margin:24px 0}
  .obs-mcp-note{color:var(--muted);font-size:13px;margin-bottom:14px;padding:10px 14px;background:var(--bg2);border:1px solid var(--border);border-radius:10px}
  .obs-mcp-note a{color:var(--indigo);text-decoration:underline}
  .obs-mcp-note code{font-family:var(--font-mono);font-size:12px;background:color-mix(in srgb, var(--ink) 6%, transparent);padding:2px 5px;border-radius:4px}

  .obs-skel-wrap[hidden],.obs-error[hidden],.obs-content[hidden]{display:none}
  .obs-skel-row{display:flex;gap:16px;margin-bottom:20px;flex-wrap:wrap}
  .obs-skel{background:linear-gradient(90deg, var(--bg2) 25%, var(--card) 50%, var(--bg2) 75%);background-size:200% 100%;animation:obs-shimmer 1.6s ease-in-out infinite;border-radius:14px;border:1px solid var(--border)}
  .obs-skel-card{flex:1 1 160px;height:76px}
  .obs-skel-panel{height:180px;margin-bottom:20px}
  @keyframes obs-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}

  .obs-live{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--muted);margin-bottom:14px}
  .obs-live-dot{width:6px;height:6px;border-radius:50%;background:var(--teal);box-shadow:0 0 0 0 color-mix(in srgb, var(--teal) 50%, transparent);animation:obs-pulse 2s infinite}
  @keyframes obs-pulse{70%{box-shadow:0 0 0 6px color-mix(in srgb, var(--teal) 0%, transparent)}}

  .obs-panel{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px 18px}
  .obs-kpi-row{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:20px}
  .obs-kpi{flex:1 1 160px;position:relative}
  .obs-n{display:block;font-family:var(--font-head);font-size:24px;font-weight:700;color:var(--ink)}
  .obs-l{color:var(--muted);font-size:12px}
  .obs-section{margin-bottom:20px}
  .obs-section h2{font-size:15px;margin-bottom:12px;font-weight:600}

  .obs-status{position:absolute;top:16px;right:16px;width:8px;height:8px;border-radius:50%;background:var(--muted)}
  .obs-status.status-good{background:var(--green)}
  .obs-status.status-warn{background:var(--amber)}
  .obs-status.status-bad{background:var(--danger)}
  .obs-status.status-none{display:none}

  .obs-trend{height:140px;background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:10px}
  /* :global() is required on every SVG-related rule below — the chart is
     built via document.createElementNS() in observability.ts, so it never
     receives Astro's build-time data-astro-cid-* scoping attribute. Same
     reason documented for .obs-bar/.msg-row elsewhere in this codebase. */
  :global(.obs-chart-svg){width:100%;height:100%;display:block}
  :global(.obs-area-chat){fill:var(--indigo);opacity:.15}
  :global(.obs-area-idp){fill:var(--coral);opacity:.15}
  :global(.obs-line-chat){fill:none;stroke:var(--indigo);stroke-width:2}
  :global(.obs-line-idp){fill:none;stroke:var(--coral);stroke-width:2}
  :global(.obs-point){transition:opacity .15s ease}
  :global(.obs-point-chat){fill:var(--indigo);opacity:0}
  :global(.obs-point-idp){fill:var(--coral);opacity:0}
  :global(.obs-point-chat:hover),:global(.obs-point-idp:hover){opacity:1}

  .obs-legend{display:flex;gap:16px;margin-top:10px;font-size:11px;color:var(--muted)}
  .obs-legend-item{display:inline-flex;align-items:center;gap:6px}
  .obs-legend-dot{width:8px;height:8px;border-radius:50%;display:inline-block}
  .obs-legend-chat{background:var(--indigo)}
  .obs-legend-idp{background:var(--coral)}

  .obs-tools{list-style:none;display:flex;flex-wrap:wrap;gap:9px}
  :global(.obs-tools li){font-size:12px;font-family:var(--font-mono);background:color-mix(in srgb, var(--card) 70%, transparent);border:1px solid var(--border);padding:6px 12px;border-radius:9px}
  .obs-empty{color:var(--muted);font-size:13px}

  .obs-error{text-align:center;color:var(--coral-text)}
  .obs-error p{margin-bottom:12px}

  @media (prefers-reduced-motion: reduce) {
    .obs-skel{animation:none;background:var(--bg2)}
    .obs-live-dot{animation:none}
    :global(.obs-point){transition:none}
  }
</style>
```

- [ ] **Step 3: Rewrite the rendering logic in `observability.ts`**

Replace the block from `function renderDashboard(data: ObservabilityResponse): void {` through the end of that function (originally ending at the closing brace before `function renderHomePreview`) with:

```typescript
function setStatusDot(id: string, status: Status | 'none'): void {
  const node = el(id);
  if (!node) return;
  node.classList.remove('status-good', 'status-warn', 'status-bad', 'status-none');
  node.classList.add(`status-${status}`);
}

function renderTrendChart(dailySeries: DailyPoint[]): void {
  const container = el('obs-trend');
  const empty = el('obs-trend-empty');
  if (!container) return;

  const hasAnyData = dailySeries.some((d) => d.chatCount + d.idpCount > 0);
  if (!hasAnyData) {
    container.hidden = true;
    if (empty) empty.hidden = false;
    return;
  }
  if (empty) empty.hidden = true;
  container.hidden = false;

  const chart = buildTrendChart(dailySeries);
  const svgNS = 'http://www.w3.org/2000/svg';

  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'obs-chart-svg');

  const shape = (tag: 'polygon' | 'polyline', points: string, cls: string): SVGElement => {
    const node = document.createElementNS(svgNS, tag);
    node.setAttribute('points', points);
    node.setAttribute('class', cls);
    return node;
  };

  svg.appendChild(shape('polygon', chart.chatArea, 'obs-area obs-area-chat'));
  svg.appendChild(shape('polygon', chart.idpArea, 'obs-area obs-area-idp'));
  svg.appendChild(shape('polyline', chart.chatLine, 'obs-line obs-line-chat'));
  svg.appendChild(shape('polyline', chart.idpLine, 'obs-line obs-line-idp'));

  const addPoint = (x: number, y: number, cls: string, label: string): void => {
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', String(x));
    circle.setAttribute('cy', String(y));
    circle.setAttribute('r', '5');
    circle.setAttribute('class', `obs-point ${cls}`);
    const title = document.createElementNS(svgNS, 'title');
    title.textContent = label;
    circle.appendChild(title);
    svg.appendChild(circle);
  };

  for (const p of chart.points) {
    addPoint(p.x, p.chatY, 'obs-point-chat', `${p.date}: ${p.chatCount} agent request${p.chatCount === 1 ? '' : 's'}`);
    addPoint(p.x, p.idpY, 'obs-point-idp', `${p.date}: ${p.idpCount} IDP extraction${p.idpCount === 1 ? '' : 's'}`);
  }

  container.innerHTML = '';
  container.appendChild(svg);
}

let hasLoadedOnce = false;

function renderDashboard(data: ObservabilityResponse): void {
  const content = el('obs-content');
  if (!content) return; // dashboard not on this page
  const skeleton = el('obs-skeleton');
  if (skeleton) skeleton.hidden = true;
  const errorPanel = el('obs-error');
  if (errorPanel) errorPanel.hidden = true;
  content.hidden = false;

  const totalCombined = data.chat.totalRequests + data.idp.totalRequests;
  const total7dCombined = data.chat.totalRequests7d + data.idp.totalRequests7d;
  setText('obs-stat-total', String(totalCombined));
  setText('obs-stat-7d', String(total7dCombined));
  setText('obs-stat-latency', fmtMs(data.chat.avgLatencyMs));
  setText('obs-stat-blocked', fmtPct(data.chat.guardrailBlockRate));
  setStatusDot('obs-status-latency', statusForLatency(data.chat.avgLatencyMs));
  setStatusDot('obs-status-blocked', statusForBlockRate(data.chat.guardrailBlockRate));

  setText('obs-stat-idp-total', String(data.idp.totalRequests));
  setText('obs-stat-idp-confidence', data.idp.avgConfidence !== null ? `${Math.round(data.idp.avgConfidence * 100)}%` : '–');
  setText('obs-stat-idp-validated', data.idp.validationPassRate !== null ? fmtPct(data.idp.validationPassRate) : '–');

  const toolsList = el('obs-tools');
  const toolsEmpty = el('obs-tools-empty');
  if (toolsList) {
    toolsList.innerHTML = '';
    if (data.chat.toolUsage.length === 0) {
      if (toolsEmpty) toolsEmpty.hidden = false;
    } else {
      if (toolsEmpty) toolsEmpty.hidden = true;
      for (const t of data.chat.toolUsage) {
        const li = document.createElement('li');
        li.textContent = `${t.tool}: ${t.count}`;
        toolsList.appendChild(li);
      }
    }
  }

  renderTrendChart(data.dailySeries);
}
```

**Why `toolsEmpty.hidden` is now set in both branches:** the original code only ever ran once, so `toolsEmpty.hidden = false` never needed to be undone. With Task 4's auto-refresh, `renderDashboard` runs repeatedly — if tool usage starts empty and later has entries, the empty-state message must be hidden again, and vice versa. Same idempotency requirement applies to `toolsList.innerHTML = ''`, now hoisted above the branch so stale `<li>`s never survive a refresh into the empty state.

- [ ] **Step 4: Update `loadObservability` and add `bindRetry`**

Replace the existing `async function loadObservability(): Promise<void> { ... }` with:

```typescript
async function loadObservability(): Promise<void> {
  try {
    const res = await fetch('/api/observability');
    if (!res.ok) throw new Error(`status ${res.status}`);
    const data = (await res.json()) as ObservabilityResponse;
    renderDashboard(data);
    renderHomePreview(data);
    hasLoadedOnce = true;
  } catch (e) {
    console.error('observability: failed to load', e);
    if (!hasLoadedOnce) {
      const err = el('obs-error');
      const skeleton = el('obs-skeleton');
      if (skeleton) skeleton.hidden = true;
      if (err) err.hidden = false;
    }
    // A refresh failure *after* a successful initial load leaves the last
    // good render on screen instead of replacing it with an error panel —
    // the next scheduled refresh (or the tab becoming visible again) retries
    // automatically. Only a failure on the very first load shows the error
    // panel, since there's nothing else on screen to preserve.
  }
}

function bindRetry(): void {
  const btn = el('obs-retry');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const err = el('obs-error');
    const skeleton = el('obs-skeleton');
    if (err) err.hidden = true;
    if (skeleton) skeleton.hidden = false;
    void loadObservability();
  });
}
```

Then update the bottom of the file — replace the final line `loadObservability();` with:

```typescript
bindRetry();
loadObservability();
```

(Task 4 adds one more line after this.)

- [ ] **Step 5: Update the existing e2e test's selector**

In `tests/e2e/site.spec.ts`, the `agent-observability trend chart has no horizontal scroll at 375px` test currently does `await page.waitForSelector('.obs-bar', { state: 'attached' });`. That class no longer exists. Change that line to:

```typescript
  await page.waitForSelector('.obs-chart-svg', { state: 'attached' });
```

- [ ] **Step 6: Add the observability page to the a11y sweep**

In `tests/e2e/site.spec.ts`, change:

```typescript
const routes = ['/', '/work/finance-ai-agent', '/demos/ask-my-agent'];
```

to:

```typescript
const routes = ['/', '/work/finance-ai-agent', '/demos/ask-my-agent', '/demos/agent-observability'];
```

This page wasn't in the automated a11y sweep before. Since `npm run preview` serves the static build without the Cloudflare Pages Functions backing `/api/observability`, this route will hit the (accessible) error-panel-with-retry-button state during the a11y scan — which is exactly the state worth verifying, since it's new in this redesign.

- [ ] **Step 7: Run the full build and test suite**

Run: `npm run build`
Expected: succeeds, 12 pages generated, no errors.

Run: `npx vitest run`
Expected: all tests pass (115 + 11 new = 126).

Run: `npx playwright test`
Expected: all tests pass, including the two updated/added ones for `/demos/agent-observability`.

- [ ] **Step 8: Commit**

```bash
git add src/styles/tokens.css src/components/ObservabilityDashboard.astro src/scripts/observability.ts tests/e2e/site.spec.ts
git commit -m "feat: redesign Demo 3 dashboard with panels, status dots, and a real two-series chart"
```

---

### Task 4: Live auto-refresh with visibility-aware pausing

**Files:**
- Modify: `src/scripts/observability.ts`
- Test: `src/scripts/observability.test.ts`

**Interfaces:**
- Consumes: `hasLoadedOnce`, `loadObservability`, `bindRetry` (Task 3); the `obs-updated` element ID (Task 3's markup)
- Produces: `export function formatAgoLabel(lastUpdatedMs: number, nowMs: number): string`
- Produces (module-private, side-effecting, not unit tested — see Step 5): `updateAgoLabel`, `startAutoRefresh`, `stopAutoRefresh`, `initVisibilityHandling`

- [ ] **Step 1: Add a failing test for the pure label-formatting function**

Append to `src/scripts/observability.test.ts` (add `formatAgoLabel` to the existing import from `'./observability'`):

```typescript
describe('formatAgoLabel', () => {
  it('returns an empty string before the first successful load', () => {
    expect(formatAgoLabel(0, Date.now())).toBe('');
  });
  it('says "updated just now" within the first 2 seconds', () => {
    const now = 1_000_000;
    expect(formatAgoLabel(now - 1000, now)).toBe('updated just now');
  });
  it('shows an exact second count after that', () => {
    const now = 1_000_000;
    expect(formatAgoLabel(now - 45_000, now)).toBe('updated 45s ago');
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/scripts/observability.test.ts`
Expected: FAIL — `formatAgoLabel` not exported.

- [ ] **Step 3: Implement `formatAgoLabel` and the refresh/visibility wiring**

Add near the bottom of `src/scripts/observability.ts`, above the final `bindRetry(); loadObservability();` lines:

```typescript
export function formatAgoLabel(lastUpdatedMs: number, nowMs: number): string {
  if (lastUpdatedMs === 0) return '';
  const secs = Math.max(0, Math.round((nowMs - lastUpdatedMs) / 1000));
  return secs < 2 ? 'updated just now' : `updated ${secs}s ago`;
}

const REFRESH_INTERVAL_MS = 60_000;
let refreshTimer: ReturnType<typeof setInterval> | null = null;
let agoTimer: ReturnType<typeof setInterval> | null = null;
let lastUpdated = 0;

function updateAgoLabel(): void {
  const node = el('obs-updated');
  if (!node) return;
  const label = formatAgoLabel(lastUpdated, Date.now());
  if (label) node.textContent = label;
}

function startAutoRefresh(): void {
  if (refreshTimer === null) {
    refreshTimer = setInterval(() => {
      void loadObservability();
    }, REFRESH_INTERVAL_MS);
  }
  if (agoTimer === null) {
    agoTimer = setInterval(updateAgoLabel, 1000);
  }
}

function stopAutoRefresh(): void {
  if (refreshTimer !== null) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
  if (agoTimer !== null) {
    clearInterval(agoTimer);
    agoTimer = null;
  }
}

function initVisibilityHandling(): void {
  if (typeof document.visibilityState === 'undefined' || document.visibilityState === 'visible') {
    startAutoRefresh();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void loadObservability();
      startAutoRefresh();
    } else {
      stopAutoRefresh();
    }
  });
}
```

Now update `renderDashboard` to stamp `lastUpdated` after a successful render — add this as the final line inside `renderDashboard`, right after the `renderTrendChart(data.dailySeries);` call:

```typescript
  renderTrendChart(data.dailySeries);
  lastUpdated = Date.now();
  updateAgoLabel();
```

Finally, replace the file's last two lines:

```typescript
bindRetry();
loadObservability();
```

with:

```typescript
bindRetry();
loadObservability();
initVisibilityHandling();
```

- [ ] **Step 4: Run to verify the new unit tests pass**

Run: `npx vitest run src/scripts/observability.test.ts`
Expected: PASS (14 tests total in this file; 129 total across the suite)

- [ ] **Step 5: Manual verification of the timer/visibility behavior**

The `setInterval`/`visibilitychange`/`fetch` wiring itself isn't unit-tested — this matches the codebase's existing convention (`enhance.ts`'s `IntersectionObserver`/scroll-listener wiring is untested by Vitest too; only its pure `activeHref` helper is). Verify manually instead:

Run: `npm run build && npx wrangler pages dev dist --remote`

Open `/demos/agent-observability` in a browser. Confirm:
- The "● live" label changes to "updated Xs ago" and counts up.
- Switching to another browser tab for 70+ seconds, then returning, triggers an immediate refresh (the "updated" counter resets near 0 instead of showing 70+).
- Clicking "Retry" while offline (disable network in devtools) shows the error panel again, and re-enabling the network + clicking Retry recovers the dashboard.

- [ ] **Step 6: Commit**

```bash
git add src/scripts/observability.ts src/scripts/observability.test.ts
git commit -m "feat: add 60s auto-refresh with visibility-aware pausing to Demo 3 dashboard"
```

---

## Self-Review Notes

- **Spec coverage:** §1 (panels, tabular figures, status dots) → Task 3. §2 (two-series chart, legend, tooltips, empty state) → Tasks 1 & 3. §3 (skeleton, live refresh, error+retry, reduced motion) → Tasks 3 & 4. Testing section (e2e selector update, a11y sweep, unit tests for pure logic) → Tasks 1, 2, 4 (unit) and Task 3 (e2e).
- **Type consistency checked:** `DailyPoint` (Task 1) is reused verbatim as `ObservabilityResponse['dailySeries']`'s element type and as `renderTrendChart`'s parameter type (Task 3) and `bindRetry`/`initVisibilityHandling` don't take parameters, matching their call sites. `Status` (Task 2) is the exact return type consumed by `setStatusDot` (Task 3).
- **No placeholders:** every step above contains complete, real code — no "add error handling" or "implement the rest" steps.

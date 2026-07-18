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
    x: i * stepX,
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

export interface TrendLabel {
  xPercent: number;
  text: string;
}

/** `peakSeries` is set only on the single date label that corresponds to
 * the overall highest value on the chart (whichever of chatPeak/idpPeak is
 * larger) — used to render that one x-axis pill highlighted, so there's
 * always a real point being called out rather than an arbitrary day. */
export interface DateAxisLabel extends TrendLabel {
  peakSeries: 'chat' | 'idp' | null;
}

export interface TrendPeakLabel extends TrendLabel {
  yPercent: number;
  index: number;
}

export interface TrendYAxisTick {
  value: number;
  yPercent: number;
}

export interface TrendAxisData {
  dateLabels: DateAxisLabel[];
  yAxisTicks: TrendYAxisTick[];
  chatPeak: TrendPeakLabel | null;
  idpPeak: TrendPeakLabel | null;
}

const X_AXIS_LABEL_COUNT = 4;
const Y_AXIS_TICK_COUNT = 5;

function findPeak(points: TrendPoint[], countKey: 'chatCount' | 'idpCount', yKey: 'chatY' | 'idpY'): TrendPeakLabel | null {
  let bestIndex = -1;
  let bestValue = 0;
  for (let i = 0; i < points.length; i++) {
    if (points[i][countKey] > bestValue) {
      bestValue = points[i][countKey];
      bestIndex = i;
    }
  }
  if (bestIndex === -1) return null;
  const best = points[bestIndex];
  return {
    xPercent: (best.x / CHART_WIDTH) * 100,
    yPercent: (best[yKey] / CHART_HEIGHT) * 100,
    text: String(best[countKey]),
    index: bestIndex,
  };
}

export function buildTrendAxisLabels(chart: TrendChartData): TrendAxisData {
  const points = chart.points;
  const n = points.length;

  const indices = new Set<number>();
  for (let i = 0; i < Math.min(X_AXIS_LABEL_COUNT, n); i++) {
    indices.add(n > 1 ? Math.round((i * (n - 1)) / (X_AXIS_LABEL_COUNT - 1)) : 0);
  }
  const labelIndices = [...indices].sort((a, b) => a - b);

  const chatPeak = findPeak(points, 'chatCount', 'chatY');
  const idpPeak = findPeak(points, 'idpCount', 'idpY');

  // The "hero" day is whichever series' peak has the larger absolute value —
  // ties go to chat. It's guaranteed to appear as one of the shown date
  // labels (swapping in for whichever evenly-spaced label is numerically
  // closest to it), rather than only highlighting a peak when it happens to
  // coincidentally fall on an already-shown day.
  let heroSeries: 'chat' | 'idp' | null = null;
  let heroIndex = -1;
  if (chatPeak && (!idpPeak || Number(chatPeak.text) >= Number(idpPeak.text))) {
    heroSeries = 'chat';
    heroIndex = chatPeak.index;
  } else if (idpPeak) {
    heroSeries = 'idp';
    heroIndex = idpPeak.index;
  }
  if (heroIndex !== -1 && !labelIndices.includes(heroIndex)) {
    let closest = 0;
    for (let i = 1; i < labelIndices.length; i++) {
      if (Math.abs(labelIndices[i] - heroIndex) < Math.abs(labelIndices[closest] - heroIndex)) closest = i;
    }
    labelIndices[closest] = heroIndex;
    labelIndices.sort((a, b) => a - b);
  }

  const dateLabels: DateAxisLabel[] = labelIndices.map((i) => {
    const p = points[i];
    const [, month, day] = p.date.split('-').map(Number);
    return {
      xPercent: (p.x / CHART_WIDTH) * 100,
      text: `${month}/${day}`,
      peakSeries: i === heroIndex ? heroSeries : null,
    };
  });

  const usableHeight = CHART_HEIGHT - CHART_PAD_TOP;
  const yAxisTicks: TrendYAxisTick[] = Array.from({ length: Y_AXIS_TICK_COUNT }, (_, i) => {
    const value = Math.round((chart.maxCount * (Y_AXIS_TICK_COUNT - 1 - i)) / (Y_AXIS_TICK_COUNT - 1));
    const y = CHART_PAD_TOP + (1 - value / chart.maxCount) * usableHeight;
    return { value, yPercent: (y / CHART_HEIGHT) * 100 };
  });

  return { dateLabels, yAxisTicks, chatPeak, idpPeak };
}

/** Maps a horizontal position (0 = left edge, 1 = right edge) to the nearest
 * data point index, for crosshair-on-hover. `fraction` is clamped to [0, 1]
 * so a mouse position slightly outside the chart (sub-pixel rounding at the
 * edges) still resolves to a valid index instead of going out of bounds. */
export function nearestPointIndex(fraction: number, pointCount: number): number {
  if (pointCount <= 1) return 0;
  const clamped = Math.min(1, Math.max(0, fraction));
  return Math.round(clamped * (pointCount - 1));
}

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

function el(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function setText(id: string, text: string): void {
  const node = el(id);
  if (node) node.textContent = text;
}

function setStat(id: string, text: string, isPlaceholder: boolean): void {
  const node = el(id);
  if (!node) return;
  node.textContent = text;
  node.classList.toggle('obs-n-muted', isPlaceholder);
}

function fmtMs(ms: number | null): string {
  return ms === null ? 'No data yet' : `${Math.round(ms)}ms`;
}

function fmtPct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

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
  const axis = buildTrendAxisLabels(chart);
  const svgNS = 'http://www.w3.org/2000/svg';

  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'obs-chart-svg');

  // Fade-to-transparent gradients (not flat opacity) so the two series'
  // area fills don't blend into a muddy overlap where they cross — near the
  // baseline both fills are nearly invisible, so the overlap stays light.
  const defs = document.createElementNS(svgNS, 'defs');
  const makeGradient = (id: string, cls: string): void => {
    const grad = document.createElementNS(svgNS, 'linearGradient');
    grad.setAttribute('id', id);
    grad.setAttribute('x1', '0');
    grad.setAttribute('y1', '0');
    grad.setAttribute('x2', '0');
    grad.setAttribute('y2', '1');
    grad.setAttribute('class', cls);
    const stopTop = document.createElementNS(svgNS, 'stop');
    stopTop.setAttribute('offset', '0%');
    stopTop.setAttribute('class', 'obs-gradient-stop-top');
    const stopBottom = document.createElementNS(svgNS, 'stop');
    stopBottom.setAttribute('offset', '100%');
    stopBottom.setAttribute('class', 'obs-gradient-stop-bottom');
    grad.append(stopTop, stopBottom);
    defs.appendChild(grad);
  };
  makeGradient('obsGradChat', 'obs-gradient-chat');
  makeGradient('obsGradIdp', 'obs-gradient-idp');
  svg.appendChild(defs);

  for (const tick of axis.yAxisTicks) {
    const y = (tick.yPercent / 100) * CHART_HEIGHT;
    const gridline = document.createElementNS(svgNS, 'line');
    gridline.setAttribute('x1', '0');
    gridline.setAttribute('y1', String(y));
    gridline.setAttribute('x2', String(CHART_WIDTH));
    gridline.setAttribute('y2', String(y));
    gridline.setAttribute('class', 'obs-gridline');
    svg.appendChild(gridline);
  }

  const shape = (tag: 'polygon' | 'polyline', points: string, cls: string): SVGElement => {
    const node = document.createElementNS(svgNS, tag);
    node.setAttribute('points', points);
    node.setAttribute('class', cls);
    return node;
  };

  svg.appendChild(shape('polygon', chart.idpArea, 'obs-area-idp'));
  svg.appendChild(shape('polyline', chart.idpLine, 'obs-line-idp'));
  svg.appendChild(shape('polygon', chart.chatArea, 'obs-area-chat'));
  svg.appendChild(shape('polyline', chart.chatLine, 'obs-line-chat'));

  const addDropLine = (peak: TrendPeakLabel | null, cls: string): void => {
    if (!peak) return;
    const x = (peak.xPercent / 100) * CHART_WIDTH;
    const y = (peak.yPercent / 100) * CHART_HEIGHT;
    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', String(x));
    line.setAttribute('y1', String(y));
    line.setAttribute('x2', String(x));
    line.setAttribute('y2', String(CHART_HEIGHT));
    line.setAttribute('class', `obs-drop-line ${cls}`);
    svg.appendChild(line);
  };
  addDropLine(axis.idpPeak, 'obs-drop-line-idp');
  addDropLine(axis.chatPeak, 'obs-drop-line-chat');

  const addPoint = (x: number, y: number, cls: string, isPeak: boolean, label: string): void => {
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', String(x));
    circle.setAttribute('cy', String(y));
    circle.setAttribute('r', isPeak ? '3' : '2');
    circle.setAttribute('class', `obs-point ${cls}`);
    const title = document.createElementNS(svgNS, 'title');
    title.textContent = label;
    circle.appendChild(title);
    svg.appendChild(circle);
  };

  for (const [i, p] of chart.points.entries()) {
    addPoint(p.x, p.idpY, 'obs-point-idp', i === axis.idpPeak?.index, `${p.date}: ${p.idpCount} IDP extraction${p.idpCount === 1 ? '' : 's'}`);
  }
  for (const [i, p] of chart.points.entries()) {
    addPoint(p.x, p.chatY, 'obs-point-chat', i === axis.chatPeak?.index, `${p.date}: ${p.chatCount} agent request${p.chatCount === 1 ? '' : 's'}`);
  }

  const overlay = document.createElement('div');
  overlay.className = 'obs-trend-overlay';

  const yAxis = document.createElement('div');
  yAxis.className = 'obs-axis-y';
  for (const tick of axis.yAxisTicks) {
    const span = document.createElement('span');
    span.textContent = String(tick.value);
    yAxis.appendChild(span);
  }
  overlay.appendChild(yAxis);

  const crosshairLine = document.createElement('div');
  crosshairLine.className = 'obs-crosshair-line';
  const crosshairReadout = document.createElement('div');
  crosshairReadout.className = 'obs-crosshair-readout';
  overlay.append(crosshairLine, crosshairReadout);

  const moveCrosshair = (clientX: number): void => {
    const rect = svg.getBoundingClientRect();
    const fraction = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    const idx = nearestPointIndex(fraction, chart.points.length);
    const p = chart.points[idx];
    const xPercent = (p.x / CHART_WIDTH) * 100;

    crosshairLine.style.left = `${xPercent}%`;
    crosshairLine.classList.add('is-visible');

    crosshairReadout.style.left = `${xPercent}%`;
    crosshairReadout.style.transform = xPercent < 8 ? 'translateX(0)' : xPercent > 92 ? 'translateX(-100%)' : 'translateX(-50%)';
    crosshairReadout.textContent = `${p.date} · Agent ${p.chatCount} · IDP ${p.idpCount}`;
    crosshairReadout.classList.add('is-visible');
  };
  const hideCrosshair = (): void => {
    crosshairLine.classList.remove('is-visible');
    crosshairReadout.classList.remove('is-visible');
  };
  svg.addEventListener('mousemove', (e) => moveCrosshair(e.clientX));
  svg.addEventListener('mouseleave', hideCrosshair);

  container.innerHTML = '';
  container.appendChild(svg);
  container.appendChild(overlay);

  const xAxis = el('obs-axis-x');
  if (xAxis) {
    xAxis.innerHTML = '';
    for (const [i, label] of axis.dateLabels.entries()) {
      const span = document.createElement('span');
      span.className = 'obs-axis-x-label';
      if (label.peakSeries) span.classList.add(`is-peak-${label.peakSeries}`);
      span.textContent = label.text;
      if (i === 0) {
        span.style.left = '0';
        span.classList.add('obs-axis-x-label-start');
      } else if (i === axis.dateLabels.length - 1) {
        span.style.right = '0';
        span.classList.add('obs-axis-x-label-end');
      } else {
        span.style.left = `${label.xPercent}%`;
      }
      xAxis.appendChild(span);
    }
  }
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
  setStat('obs-stat-latency', fmtMs(data.chat.avgLatencyMs), data.chat.avgLatencyMs === null);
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
  lastUpdated = Date.now();
  updateAgoLabel();
}

function renderHomePreview(data: ObservabilityResponse): void {
  const target = el('demos-preview-requests');
  if (!target) return; // preview card not on this page
  const totalCombined = data.chat.totalRequests + data.idp.totalRequests;
  setText('demos-preview-requests', totalCombined > 0 ? String(totalCombined) : 'just launched');
  setText('demos-preview-latency', fmtMs(data.chat.avgLatencyMs));
  setText('demos-preview-blocked', fmtPct(data.chat.guardrailBlockRate));
}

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
  const node = el('obs-updated-text');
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

// Module-level init — runs only in the browser (guards against `document`
// being undefined when this module is imported for its pure functions in
// the Node-environment unit tests; same pattern as enhance.ts/agent-chat.ts).
if (typeof document !== 'undefined') {
  bindRetry();
  loadObservability();
  initVisibilityHandling();
}

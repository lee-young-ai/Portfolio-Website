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

function fmtMs(ms: number | null): string {
  return ms === null ? '–' : `${Math.round(ms)}ms`;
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

// Module-level init — runs only in the browser (guards against `document`
// being undefined when this module is imported for its pure functions in
// the Node-environment unit tests; same pattern as enhance.ts/agent-chat.ts).
if (typeof document !== 'undefined') {
  bindRetry();
  loadObservability();
  initVisibilityHandling();
}

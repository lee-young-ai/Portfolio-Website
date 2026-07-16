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

function renderDashboard(data: ObservabilityResponse): void {
  const content = el('obs-content');
  if (!content) return; // dashboard not on this page
  const loading = el('obs-loading');
  if (loading) loading.hidden = true;
  content.hidden = false;

  const totalCombined = data.chat.totalRequests + data.idp.totalRequests;
  const total7dCombined = data.chat.totalRequests7d + data.idp.totalRequests7d;
  setText('obs-stat-total', String(totalCombined));
  setText('obs-stat-7d', String(total7dCombined));
  setText('obs-stat-latency', fmtMs(data.chat.avgLatencyMs));
  setText('obs-stat-blocked', fmtPct(data.chat.guardrailBlockRate));
  setText('obs-stat-idp-total', String(data.idp.totalRequests));
  setText('obs-stat-idp-confidence', data.idp.avgConfidence !== null ? `${Math.round(data.idp.avgConfidence * 100)}%` : '–');
  setText('obs-stat-idp-validated', data.idp.validationPassRate !== null ? fmtPct(data.idp.validationPassRate) : '–');

  const toolsList = el('obs-tools');
  const toolsEmpty = el('obs-tools-empty');
  if (toolsList) {
    if (data.chat.toolUsage.length === 0) {
      if (toolsEmpty) toolsEmpty.hidden = false;
    } else {
      toolsList.innerHTML = '';
      for (const t of data.chat.toolUsage) {
        const li = document.createElement('li');
        li.textContent = `${t.tool}: ${t.count}`;
        toolsList.appendChild(li);
      }
    }
  }

  const trend = el('obs-trend');
  const trendEmpty = el('obs-trend-empty');
  if (trend) {
    const hasAnyData = data.dailySeries.some((d) => d.chatCount + d.idpCount > 0);
    if (!hasAnyData) {
      if (trendEmpty) trendEmpty.hidden = false;
    } else {
      const maxCount = Math.max(1, ...data.dailySeries.map((d) => d.chatCount + d.idpCount));
      trend.innerHTML = '';
      for (const day of data.dailySeries) {
        const count = day.chatCount + day.idpCount;
        const bar = document.createElement('div');
        bar.className = 'obs-bar';
        bar.style.height = `${Math.max(4, (count / maxCount) * 100)}px`;
        bar.title = `${day.date}: ${count} request${count === 1 ? '' : 's'}`;
        trend.appendChild(bar);
      }
    }
  }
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
  } catch (e) {
    const err = el('obs-error');
    if (err) err.hidden = false;
    console.error('observability: failed to load', e);
  }
}

loadObservability();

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
  dailySeries: { date: string; chatCount: number; idpCount: number }[];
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

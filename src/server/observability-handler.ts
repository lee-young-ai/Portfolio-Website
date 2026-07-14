import type { D1Binding } from './types';

export interface ObservabilityEnv {
  DB: D1Binding;
}

export interface ObservabilityStats {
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

interface ToolUsageRow {
  used_tool: string;
  c: number;
}
interface CountRow {
  c: number;
}
interface AvgRow {
  avg: number | null;
}
interface DailyCountRow {
  day: string;
  c: number;
}

async function countAll(db: D1Binding, sql: string): Promise<number> {
  const row = (await db.prepare(sql).bind().first()) as CountRow | null;
  return row?.c ?? 0;
}

async function avgOf(db: D1Binding, sql: string): Promise<number | null> {
  const row = (await db.prepare(sql).bind().first()) as AvgRow | null;
  return row?.avg ?? null;
}

function last14Dates(): string[] {
  const dates: string[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export async function getObservabilityStats(db: D1Binding): Promise<ObservabilityStats> {
  const chatTotal = await countAll(db, 'SELECT COUNT(*) as c FROM usage_log');
  const chatTotal7d = await countAll(db, "SELECT COUNT(*) as c FROM usage_log WHERE created_at >= datetime('now', '-7 days')");
  const chatBlocked = await countAll(db, 'SELECT COUNT(*) as c FROM usage_log WHERE guardrail_blocked = 1');
  const chatRateLimited = await countAll(db, 'SELECT COUNT(*) as c FROM usage_log WHERE rate_limited = 1');
  const chatAvgLatency = await avgOf(db, 'SELECT AVG(latency_ms) as avg FROM usage_log WHERE latency_ms IS NOT NULL');

  const toolRows = (
    (await db
      .prepare('SELECT used_tool, COUNT(*) as c FROM usage_log WHERE used_tool IS NOT NULL GROUP BY used_tool ORDER BY c DESC')
      .bind()
      .all()) as { results: ToolUsageRow[] }
  ).results;

  const idpTotal = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log');
  const idpTotal7d = await countAll(db, "SELECT COUNT(*) as c FROM idp_usage_log WHERE created_at >= datetime('now', '-7 days')");
  const idpBlocked = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log WHERE guardrail_blocked = 1');
  const idpRateLimited = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log WHERE rate_limited = 1');
  const idpAvgLatency = await avgOf(db, 'SELECT AVG(latency_ms) as avg FROM idp_usage_log WHERE latency_ms IS NOT NULL');
  const idpAvgConfidence = await avgOf(db, 'SELECT AVG(avg_confidence) as avg FROM idp_usage_log WHERE avg_confidence IS NOT NULL');
  const idpAttempted = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log WHERE avg_confidence IS NOT NULL');
  const idpValidated = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log WHERE avg_confidence IS NOT NULL AND validation_passed = 1');

  const chatDailyRows = (
    (await db
      .prepare("SELECT date(created_at) as day, COUNT(*) as c FROM usage_log WHERE created_at >= datetime('now', '-14 days') GROUP BY day")
      .bind()
      .all()) as { results: DailyCountRow[] }
  ).results;
  const idpDailyRows = (
    (await db
      .prepare("SELECT date(created_at) as day, COUNT(*) as c FROM idp_usage_log WHERE created_at >= datetime('now', '-14 days') GROUP BY day")
      .bind()
      .all()) as { results: DailyCountRow[] }
  ).results;

  const chatByDay = new Map(chatDailyRows.map((r) => [r.day, r.c]));
  const idpByDay = new Map(idpDailyRows.map((r) => [r.day, r.c]));
  const dailySeries = last14Dates().map((date) => ({
    date,
    chatCount: chatByDay.get(date) ?? 0,
    idpCount: idpByDay.get(date) ?? 0,
  }));

  return {
    chat: {
      totalRequests: chatTotal,
      totalRequests7d: chatTotal7d,
      avgLatencyMs: chatAvgLatency,
      guardrailBlockRate: chatTotal > 0 ? chatBlocked / chatTotal : 0,
      rateLimitedRate: chatTotal > 0 ? chatRateLimited / chatTotal : 0,
      toolUsage: toolRows.map((r) => ({ tool: r.used_tool, count: r.c })),
    },
    idp: {
      totalRequests: idpTotal,
      totalRequests7d: idpTotal7d,
      avgLatencyMs: idpAvgLatency,
      avgConfidence: idpAvgConfidence,
      validationPassRate: idpAttempted > 0 ? idpValidated / idpAttempted : null,
      guardrailBlockRate: idpTotal > 0 ? idpBlocked / idpTotal : 0,
      rateLimitedRate: idpTotal > 0 ? idpRateLimited / idpTotal : 0,
    },
    dailySeries,
  };
}

export async function handleObservabilityRequest(env: ObservabilityEnv): Promise<Response> {
  const body = await getObservabilityStats(env.DB);
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
  });
}

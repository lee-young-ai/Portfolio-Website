import type { D1Binding } from '../types';

export interface UsageLogEntry {
  ip: string;
  messageLength: number;
  usedTool: string | null;
  rateLimited: boolean;
  guardrailBlocked: boolean;
  latencyMs: number;
}

export async function hashIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function logUsage(db: D1Binding, entry: UsageLogEntry): Promise<void> {
  const ipHash = await hashIp(entry.ip);
  await db
    .prepare('INSERT INTO usage_log (ip_hash, message_length, used_tool, rate_limited, guardrail_blocked, latency_ms) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(ipHash, entry.messageLength, entry.usedTool, entry.rateLimited ? 1 : 0, entry.guardrailBlocked ? 1 : 0, entry.latencyMs)
    .run();
}

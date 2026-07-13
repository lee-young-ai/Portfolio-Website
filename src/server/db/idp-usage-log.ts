import type { D1Binding } from '../types';
import { hashIp } from './usage-log';

export interface IdpUsageLogEntry {
  ip: string;
  docSource: 'sample' | 'upload';
  avgConfidence: number | null;
  validationPassed: boolean;
  rateLimited: boolean;
  guardrailBlocked: boolean;
  latencyMs: number;
}

export async function logIdpUsage(db: D1Binding, entry: IdpUsageLogEntry): Promise<void> {
  const ipHash = await hashIp(entry.ip);
  await db
    .prepare(
      'INSERT INTO idp_usage_log (ip_hash, doc_source, avg_confidence, validation_passed, rate_limited, guardrail_blocked, latency_ms) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(ipHash, entry.docSource, entry.avgConfidence, entry.validationPassed ? 1 : 0, entry.rateLimited ? 1 : 0, entry.guardrailBlocked ? 1 : 0, entry.latencyMs)
    .run();
}

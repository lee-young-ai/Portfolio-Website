import type { KvBinding } from './types';

export function minuteBucketKey(ip: string, now: number): string {
  return `rate:min:${ip}:${Math.floor(now / 60_000)}`;
}

export function lifetimeKey(ip: string): string {
  return `rate:lifetime:${ip}`;
}

async function incrementAndCheck(kv: KvBinding, key: string, limit: number, ttlSeconds?: number): Promise<boolean> {
  const current = parseInt((await kv.get(key)) ?? '0', 10);
  if (current >= limit) return false;
  await kv.put(key, String(current + 1), ttlSeconds ? { expirationTtl: ttlSeconds } : undefined);
  return true;
}

async function checkOnly(kv: KvBinding, key: string, limit: number): Promise<boolean> {
  const current = parseInt((await kv.get(key)) ?? '0', 10);
  return current < limit;
}

export type UsageLimitResult = 'ok' | 'minute-limited' | 'lifetime-limited';

export async function checkUsageLimit(
  kv: KvBinding,
  ip: string,
  now: number,
  perMinuteLimit: number,
  lifetimeLimit: number
): Promise<UsageLimitResult> {
  // The per-minute counter increments eagerly regardless of outcome — its
  // job is throttling request *volume*, not genuine successes.
  const minuteOk = await incrementAndCheck(kv, minuteBucketKey(ip, now), perMinuteLimit, 120);
  if (!minuteOk) return 'minute-limited';
  // The lifetime counter is read-only here. It's only actually spent by
  // recordLifetimeUse, called once a request has genuinely succeeded — a
  // request that gets guardrail-blocked, hits a model failure, or fails to
  // parse shouldn't cost a visitor one of their real tries just because it
  // got past this gate.
  const lifetimeOk = await checkOnly(kv, lifetimeKey(ip), lifetimeLimit);
  return lifetimeOk ? 'ok' : 'lifetime-limited';
}

// Spends one of the visitor's lifetime tries. Call this only on genuine
// success — a real answer was generated, or a document was genuinely
// extracted — never on a path that returns an error to the visitor.
export async function recordLifetimeUse(kv: KvBinding, ip: string): Promise<void> {
  const key = lifetimeKey(ip);
  const current = parseInt((await kv.get(key)) ?? '0', 10);
  await kv.put(key, String(current + 1));
}

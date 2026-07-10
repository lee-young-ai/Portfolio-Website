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

export type UsageLimitResult = 'ok' | 'minute-limited' | 'lifetime-limited';

export async function checkUsageLimit(
  kv: KvBinding,
  ip: string,
  now: number,
  perMinuteLimit: number,
  lifetimeLimit: number
): Promise<UsageLimitResult> {
  const minuteOk = await incrementAndCheck(kv, minuteBucketKey(ip, now), perMinuteLimit, 120);
  if (!minuteOk) return 'minute-limited';
  const lifetimeOk = await incrementAndCheck(kv, lifetimeKey(ip), lifetimeLimit);
  return lifetimeOk ? 'ok' : 'lifetime-limited';
}

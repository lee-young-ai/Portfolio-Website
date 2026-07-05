import type { KvBinding } from './types';

export function minuteBucketKey(ip: string, now: number): string {
  return `rate:min:${ip}:${Math.floor(now / 60_000)}`;
}

export function dayBucketKey(ip: string, now: number): string {
  return `rate:day:${ip}:${Math.floor(now / 86_400_000)}`;
}

async function incrementAndCheck(kv: KvBinding, key: string, limit: number, ttlSeconds: number): Promise<boolean> {
  const current = parseInt((await kv.get(key)) ?? '0', 10);
  if (current >= limit) return false;
  await kv.put(key, String(current + 1), { expirationTtl: ttlSeconds });
  return true;
}

export async function checkRateLimit(
  kv: KvBinding,
  ip: string,
  now: number,
  perMinuteLimit: number,
  perDayLimit: number
): Promise<boolean> {
  const minuteOk = await incrementAndCheck(kv, minuteBucketKey(ip, now), perMinuteLimit, 120);
  if (!minuteOk) return false;
  return incrementAndCheck(kv, dayBucketKey(ip, now), perDayLimit, 90_000);
}

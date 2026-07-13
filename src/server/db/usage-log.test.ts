import { describe, it, expect, vi } from 'vitest';
import { hashIp, logUsage } from './usage-log';
import type { D1Binding } from '../types';

describe('hashIp', () => {
  it('produces a consistent 64-char hex SHA-256 digest', async () => {
    const a = await hashIp('1.2.3.4');
    const b = await hashIp('1.2.3.4');
    const c = await hashIp('5.6.7.8');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe('logUsage', () => {
  it('inserts a row with the hashed IP and provided fields', async () => {
    const run = vi.fn().mockResolvedValue({ success: true });
    const bind = vi.fn().mockReturnValue({ run });
    const prepare = vi.fn().mockReturnValue({ bind });
    const db: D1Binding = { prepare };

    await logUsage(db, { ip: '1.2.3.4', messageLength: 42, usedTool: 'get_project', rateLimited: false, guardrailBlocked: false, latencyMs: 340 });

    expect(prepare).toHaveBeenCalledWith(
      'INSERT INTO usage_log (ip_hash, message_length, used_tool, rate_limited, guardrail_blocked, latency_ms) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const expectedHash = await hashIp('1.2.3.4');
    expect(bind).toHaveBeenCalledWith(expectedHash, 42, 'get_project', 0, 0, 340);
    expect(run).toHaveBeenCalled();
  });

  it('stores booleans as 0/1 and null tool as null', async () => {
    const run = vi.fn().mockResolvedValue({ success: true });
    const bind = vi.fn().mockReturnValue({ run });
    const db: D1Binding = { prepare: vi.fn().mockReturnValue({ bind }) };

    await logUsage(db, { ip: '1.2.3.4', messageLength: 5, usedTool: null, rateLimited: true, guardrailBlocked: true, latencyMs: 12 });

    expect(bind).toHaveBeenCalledWith(expect.any(String), 5, null, 1, 1, 12);
  });
});

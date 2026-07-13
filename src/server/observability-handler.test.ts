import { describe, it, expect, vi } from 'vitest';
import { handleObservabilityRequest } from './observability-handler';
import type { D1Binding } from './types';

function makeDb(overrides: Partial<{ firstResults: Record<string, unknown>[]; allResults: unknown[][] }> = {}): D1Binding {
  const firstQueue = [...(overrides.firstResults ?? [])];
  const allQueue = [...(overrides.allResults ?? [])];
  return {
    prepare: vi.fn().mockReturnValue({
      bind: vi.fn().mockReturnValue({
        first: vi.fn(async () => firstQueue.shift() ?? { c: 0, avg: null }),
        all: vi.fn(async () => ({ results: allQueue.shift() ?? [] })),
        run: vi.fn(),
      }),
    }),
  };
}

describe('handleObservabilityRequest', () => {
  it('returns 200 with chat, idp, and a 14-entry dailySeries', async () => {
    const db = makeDb();
    const res = await handleObservabilityRequest({ DB: db });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/json');
    const json = await res.json();
    expect(json).toHaveProperty('chat');
    expect(json).toHaveProperty('idp');
    expect(json.dailySeries).toHaveLength(14);
  });

  it('never includes ip_hash or any per-row identifying field in the response', async () => {
    const db = makeDb();
    const res = await handleObservabilityRequest({ DB: db });
    const text = await res.text();
    expect(text).not.toContain('ip_hash');
    expect(text).not.toContain('ipHash');
  });

  it('computes guardrailBlockRate as blocked/total, not a raw count', async () => {
    // Mocks each `first()` call in the exact order handleObservabilityRequest
    // issues them: chatTotal, chatTotal7d, chatBlocked, chatRateLimited, chatAvgLatency, ...
    const db = makeDb({
      firstResults: [
        { c: 10 }, // chatTotal
        { c: 3 },  // chatTotal7d
        { c: 2 },  // chatBlocked
        { c: 1 },  // chatRateLimited
        { avg: 250 }, // chatAvgLatency
      ],
    });
    const res = await handleObservabilityRequest({ DB: db });
    const json = await res.json();
    expect(json.chat.guardrailBlockRate).toBe(0.2);
  });

  it('returns null averages and 0 counts gracefully when there is no data yet', async () => {
    const db = makeDb();
    const res = await handleObservabilityRequest({ DB: db });
    const json = await res.json();
    expect(json.chat.totalRequests).toBe(0);
    expect(json.chat.avgLatencyMs).toBeNull();
    expect(json.chat.guardrailBlockRate).toBe(0);
    expect(json.idp.validationPassRate).toBeNull();
  });
});

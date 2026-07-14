import { describe, it, expect, vi } from 'vitest';
import { getObservabilityStats } from '../../src/server/observability-handler';
import type { D1Binding } from '../../src/server/types';

function makeDb(): D1Binding {
  return {
    prepare: vi.fn().mockReturnValue({
      bind: vi.fn().mockReturnValue({
        first: vi.fn(async () => ({ c: 0, avg: null })),
        all: vi.fn(async () => ({ results: [] })),
        run: vi.fn(),
      }),
    }),
  };
}

describe('get_agent_telemetry tool logic', () => {
  it('getObservabilityStats returns a shape that JSON.stringify/parse round-trips cleanly for MCP content', async () => {
    const db = makeDb();
    const stats = await getObservabilityStats(db);
    const content = [{ type: 'text' as const, text: JSON.stringify(stats) }];
    const roundTripped = JSON.parse(content[0].text);
    expect(roundTripped).toHaveProperty('chat');
    expect(roundTripped).toHaveProperty('idp');
    expect(roundTripped).toHaveProperty('dailySeries');
    expect(roundTripped.dailySeries).toHaveLength(14);
  });
});

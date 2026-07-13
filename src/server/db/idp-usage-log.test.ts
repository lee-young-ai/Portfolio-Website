import { describe, it, expect, vi } from 'vitest';
import { logIdpUsage } from './idp-usage-log';
import { hashIp } from './usage-log';
import type { D1Binding } from '../types';

describe('logIdpUsage', () => {
  it('inserts a row with the hashed IP and provided fields', async () => {
    const run = vi.fn().mockResolvedValue({ success: true });
    const bind = vi.fn().mockReturnValue({ run });
    const db: D1Binding = { prepare: vi.fn().mockReturnValue({ bind }) };

    await logIdpUsage(db, {
      ip: '1.2.3.4',
      docSource: 'sample',
      avgConfidence: 0.9,
      validationPassed: true,
      rateLimited: false,
      guardrailBlocked: false,
      latencyMs: 890,
    });

    const expectedHash = await hashIp('1.2.3.4');
    expect(bind).toHaveBeenCalledWith(expectedHash, 'sample', 0.9, 1, 0, 0, 890);
    expect(run).toHaveBeenCalled();
  });

  it('stores a null avgConfidence and booleans as 0/1', async () => {
    const run = vi.fn().mockResolvedValue({ success: true });
    const bind = vi.fn().mockReturnValue({ run });
    const db: D1Binding = { prepare: vi.fn().mockReturnValue({ bind }) };

    await logIdpUsage(db, {
      ip: '1.2.3.4',
      docSource: 'upload',
      avgConfidence: null,
      validationPassed: false,
      rateLimited: true,
      guardrailBlocked: false,
      latencyMs: 15,
    });

    expect(bind).toHaveBeenCalledWith(expect.any(String), 'upload', null, 0, 1, 0, 15);
  });
});

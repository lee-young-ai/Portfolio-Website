import { describe, it, expect, vi } from 'vitest';
import { logError } from './error-log';
import type { D1Binding } from '../types';

describe('logError', () => {
  it('inserts a row with the given source and message', async () => {
    const run = vi.fn().mockResolvedValue({ success: true });
    const bind = vi.fn().mockReturnValue({ run });
    const prepare = vi.fn().mockReturnValue({ bind });
    const db: D1Binding = { prepare };

    await logError(db, 'agent-chat', 'Workers AI call timed out after 20000ms');

    expect(prepare).toHaveBeenCalledWith('INSERT INTO error_log (source, message) VALUES (?, ?)');
    expect(bind).toHaveBeenCalledWith('agent-chat', 'Workers AI call timed out after 20000ms');
    expect(run).toHaveBeenCalled();
  });
});

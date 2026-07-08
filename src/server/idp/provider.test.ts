import { describe, it, expect, vi } from 'vitest';
import { runVisionExtraction, DEFAULT_VISION_MODEL } from './provider';
import type { AiBinding } from '../types';

describe('runVisionExtraction', () => {
  it('calls ai.run with the resolved model, messages (incl. image), max_tokens, and gateway option', async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"vendor":"Acme"}' });
    const ai: AiBinding = { run };

    const result = await runVisionExtraction(ai, 'gw-1', undefined, 'data:image/jpeg;base64,ABC');

    expect(run).toHaveBeenCalledWith(
      DEFAULT_VISION_MODEL,
      expect.objectContaining({ max_tokens: 1024, messages: expect.any(Array) }),
      { gateway: { id: 'gw-1' } }
    );
    expect(result).toBe('{"vendor":"Acme"}');
  });

  it('uses a model override instead of the default', async () => {
    const ai: AiBinding = { run: vi.fn().mockResolvedValue({ response: 'ok' }) };
    await runVisionExtraction(ai, 'gw-1', '@cf/custom/vision-model', 'data:image/jpeg;base64,ABC');
    expect(ai.run).toHaveBeenCalledWith('@cf/custom/vision-model', expect.anything(), expect.anything());
  });

  it('returns an empty string when the model returns no response field', async () => {
    const ai: AiBinding = { run: vi.fn().mockResolvedValue({}) };
    const result = await runVisionExtraction(ai, 'gw-1', undefined, 'data:image/jpeg;base64,ABC');
    expect(result).toBe('');
  });
});

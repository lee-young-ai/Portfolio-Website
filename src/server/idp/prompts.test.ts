import { describe, it, expect } from 'vitest';
import { buildExtractionMessages, buildReformatMessages } from './prompts';

describe('buildExtractionMessages', () => {
  it('returns a system message describing the JSON schema, and a user message with text + image_url parts', () => {
    const messages = buildExtractionMessages('data:image/jpeg;base64,ABC123');

    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toEqual(expect.stringContaining('"vendor"'));
    expect(messages[0].content).toEqual(expect.stringContaining('"lineItems"'));

    expect(messages[1].role).toBe('user');
    const content = messages[1].content;
    if (!Array.isArray(content)) throw new Error('expected array content');
    expect(content[0]).toEqual({ type: 'text', text: expect.any(String) });
    expect(content[1]).toEqual({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,ABC123' } });
  });

  it('instructs that tax/subtotal/grandTotal are amounts, never a percentage rate', () => {
    const messages = buildExtractionMessages('data:image/jpeg;base64,ABC123');
    const systemContent = messages[0].content as string;
    expect(systemContent.toLowerCase()).toContain('never percentages');
    expect(systemContent).toContain('tax = subtotal × rate');
  });
});

describe('buildReformatMessages', () => {
  it('returns a system message with no image requirement, and a user message embedding the notes and JSON schema', () => {
    const messages = buildReformatMessages('**Vendor:** Acme Inc');

    expect(messages[0].role).toBe('system');
    expect(messages[1].role).toBe('user');
    expect(messages[1].content).toEqual(expect.stringContaining('"vendor"'));
    expect(messages[1].content).toEqual(expect.stringContaining('**Vendor:** Acme Inc'));
  });
});

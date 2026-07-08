import { describe, it, expect } from 'vitest';
import { buildExtractionMessages } from './prompts';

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
});

import { describe, it, expect } from 'vitest';
import { retrieve } from './retrieve';
import type { VectorizeBinding } from '../types';

describe('retrieve', () => {
  it('queries with the given embedding and topK, mapping matches to text/source', async () => {
    const query = async (vector: number[], options: { topK: number; returnMetadata?: string }) => {
      expect(vector).toEqual([0.1, 0.2]);
      expect(options).toEqual({ topK: 4, returnMetadata: 'all' });
      return {
        matches: [
          { id: 'project:finance-ai-agent', score: 0.9, metadata: { text: 'Finance Agent details.', source: 'Finance Agent' } },
          { id: 'experience:0', score: 0.8, metadata: { text: 'Senior AI Engineer role.', source: 'Senior AI Engineer (SL Info Sys)' } },
        ],
      };
    };
    const vectorize: VectorizeBinding = { query, upsert: async () => ({}) };

    const result = await retrieve(vectorize, [0.1, 0.2], 4);

    expect(result).toEqual([
      { text: 'Finance Agent details.', source: 'Finance Agent' },
      { text: 'Senior AI Engineer role.', source: 'Senior AI Engineer (SL Info Sys)' },
    ]);
  });

  it('filters out matches with missing or malformed metadata rather than throwing', async () => {
    const vectorize: VectorizeBinding = {
      query: async () => ({
        matches: [
          { id: 'a', score: 0.5, metadata: { text: 'ok', source: 'OK Source' } },
          { id: 'b', score: 0.4 },
          { id: 'c', score: 0.3, metadata: { text: 123, source: 'Bad' } },
        ],
      }),
      upsert: async () => ({}),
    };
    const result = await retrieve(vectorize, [0.1], 4);
    expect(result).toEqual([{ text: 'ok', source: 'OK Source' }]);
  });

  it('returns an empty array when there are no matches', async () => {
    const vectorize: VectorizeBinding = { query: async () => ({ matches: [] }), upsert: async () => ({}) };
    expect(await retrieve(vectorize, [0.1], 4)).toEqual([]);
  });
});

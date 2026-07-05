import type { VectorizeBinding } from '../types';
import type { RetrievedChunk } from '../prompts';

export async function retrieve(vectorize: VectorizeBinding, queryEmbedding: number[], topK: number): Promise<RetrievedChunk[]> {
  const result = await vectorize.query(queryEmbedding, { topK, returnMetadata: 'all' });
  return result.matches
    .filter((m) => typeof m.metadata?.text === 'string' && typeof m.metadata?.source === 'string')
    .map((m) => ({ text: m.metadata!.text as string, source: m.metadata!.source as string }));
}

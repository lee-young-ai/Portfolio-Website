/// <reference path="../../../worker-configuration.d.ts" />
import { buildCorpusChunks } from '../../../src/server/corpus';
import { embed } from '../../../src/server/ai/provider';
import content from '../../../src/server/data/content.generated.json' with { type: 'json' };
import type { GeneratedContent } from '../../../src/server/data/build-content';
import type { AiBinding, VectorizeBinding } from '../../../src/server/types';

interface SeedEnv {
  AI: AiBinding;
  VECTORIZE: VectorizeBinding;
  AI_GATEWAY_ID: string;
  SEED_SECRET: string;
}

export const onRequestPost: PagesFunction<SeedEnv> = async (ctx) => {
  const providedSecret = ctx.request.headers.get('X-Seed-Secret');
  if (!providedSecret || providedSecret !== ctx.env.SEED_SECRET) {
    return new Response('Forbidden', { status: 403 });
  }

  const chunks = buildCorpusChunks(content as GeneratedContent);
  const vectors = await embed(ctx.env.AI, ctx.env.AI_GATEWAY_ID, chunks.map((c) => c.text));

  await ctx.env.VECTORIZE.upsert(
    chunks.map((c, i) => ({ id: c.id, values: vectors[i], metadata: { text: c.text, source: c.source } }))
  );

  return Response.json({ seeded: chunks.length });
};

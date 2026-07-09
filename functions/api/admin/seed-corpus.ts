/// <reference path="../../../worker-configuration.d.ts" />
import { buildCorpusChunks } from '../../../src/server/corpus';
import { embed } from '../../../src/server/ai/provider';
import content from '../../../src/server/data/content.generated.json' with { type: 'json' };
import type { GeneratedContent } from '../../../src/server/data/build-content';
import type { AiBinding, VectorizeBinding } from '../../../src/server/types';
import { errorMessage } from '../../../src/server/log';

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

  try {
    const chunks = buildCorpusChunks(content as GeneratedContent);
    const vectors = await embed(ctx.env.AI, ctx.env.AI_GATEWAY_ID, chunks.map((c) => c.text));

    await ctx.env.VECTORIZE.upsert(
      chunks.map((c, i) => ({ id: c.id, values: vectors[i], metadata: { text: c.text, source: c.source } }))
    );

    return Response.json({ seeded: chunks.length });
  } catch (e) {
    console.error('seed-corpus: failed to embed/upsert corpus', errorMessage(e));
    return new Response(JSON.stringify({ error: 'Something went wrong. Please try again.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};

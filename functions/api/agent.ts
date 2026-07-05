/// <reference path="../../worker-configuration.d.ts" />
import { handleAgentRequest, type AgentEnv } from '../../src/server/agent-handler';
import content from '../../src/server/data/content.generated.json' with { type: 'json' };
import type { GeneratedContent } from '../../src/server/data/build-content';

export const onRequestPost: PagesFunction<AgentEnv> = (ctx) =>
  handleAgentRequest(ctx.request, ctx.env, content as GeneratedContent, ctx.waitUntil.bind(ctx));

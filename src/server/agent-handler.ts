import type { AiBinding, VectorizeBinding, D1Binding, KvBinding, ChatMessage } from './types';
import { checkInput } from './guardrails';
import { checkUsageLimit, recordLifetimeUse } from './ratelimit';
import { verifyTurnstile } from './turnstile';
import { errorMessage, isDailyNeuronQuotaExceeded, recordError } from './log';
import { logUsage } from './db/usage-log';
import { embed, generateText, generateStream } from './ai/provider';
import { retrieve } from './rag/retrieve';
import { TOOL_DEFINITIONS, buildSystemPrompt } from './prompts';
import { executeTool } from './tools';
import { createSseStream, extractWorkersAiDelta } from './sse';
import type { GeneratedContent } from './data/build-content';

export interface AgentEnv {
  AI: AiBinding;
  VECTORIZE: VectorizeBinding;
  DB: D1Binding;
  RATE_LIMIT_KV: KvBinding;
  TURNSTILE_SECRET: string;
  AI_GATEWAY_ID: string;
  LLM_MODEL?: string;
  CHAT_LIFETIME_LIMIT?: string;
}

export interface AgentRequestBody {
  message: string;
  history?: ChatMessage[];
  turnstileToken: string;
}

const RATE_LIMIT_PER_MINUTE = 5;
const DEFAULT_LIFETIME_LIMIT = 8;
const RETRIEVAL_TOP_K = 4;
const DAILY_QUOTA_MESSAGE =
  "This demo has reached today's free usage cap across all visitors — nothing's broken, it just resets at 00:00 UTC. Feel free to explore the case studies in the meantime, or check back after the reset.";

function resolveLifetimeLimit(envValue: string | undefined): number {
  const parsed = envValue ? parseInt(envValue, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_LIFETIME_LIMIT;
}

function jsonError(status: number, error: string, extra?: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ error, ...extra }), { status, headers: { 'Content-Type': 'application/json' } });
}

export async function handleAgentRequest(
  request: Request,
  env: AgentEnv,
  content: GeneratedContent,
  waitUntil: (promise: Promise<unknown>) => void
): Promise<Response> {
  let body: AgentRequestBody;
  try {
    body = (await request.json()) as AgentRequestBody;
  } catch {
    return jsonError(400, 'Invalid JSON body');
  }
  if (!body.message || typeof body.message !== 'string') {
    return jsonError(400, 'Missing message');
  }

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const now = Date.now();

  const turnstileOk = await verifyTurnstile(body.turnstileToken, env.TURNSTILE_SECRET, ip);
  if (!turnstileOk) {
    recordError(env.DB, waitUntil, 'agent-chat: turnstile verification failed', 'siteverify rejected the client-submitted token');
    return jsonError(403, 'Verification failed');
  }

  const lifetimeLimit = resolveLifetimeLimit(env.CHAT_LIFETIME_LIMIT);
  const usageResult = await checkUsageLimit(env.RATE_LIMIT_KV, ip, now, RATE_LIMIT_PER_MINUTE, lifetimeLimit);
  if (usageResult !== 'ok') {
    waitUntil(
      logUsage(env.DB, { ip, messageLength: body.message.length, usedTool: null, rateLimited: true, guardrailBlocked: false, latencyMs: Date.now() - now })
        .catch((e) => console.error('agent-chat: usage log write failed', errorMessage(e)))
    );
    if (usageResult === 'lifetime-limited') {
      return jsonError(
        429,
        `You've used all ${lifetimeLimit} free chats with my AI assistant. Enjoyed it? I'd love to hear from you — whether that's about a role or anything else.`,
        { limitReached: true }
      );
    }
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }

  const guardrail = checkInput(body.message);
  if (!guardrail.ok) {
    waitUntil(
      logUsage(env.DB, { ip, messageLength: body.message.length, usedTool: null, rateLimited: false, guardrailBlocked: true, latencyMs: Date.now() - now })
        .catch((e) => console.error('agent-chat: usage log write failed', errorMessage(e)))
    );
    return jsonError(400, guardrail.reason);
  }

  try {
    const [queryEmbedding] = await embed(env.AI, env.AI_GATEWAY_ID, [body.message]);
    const retrieved = await retrieve(env.VECTORIZE, queryEmbedding, RETRIEVAL_TOP_K);
    const systemPrompt = buildSystemPrompt(retrieved);

    const history = body.history ?? [];
    const baseMessages: ChatMessage[] = [{ role: 'system', content: systemPrompt }, ...history, { role: 'user', content: body.message }];

    const decision = await generateText(env.AI, env.AI_GATEWAY_ID, env.LLM_MODEL, baseMessages, TOOL_DEFINITIONS);

    let finalMessages: ChatMessage[] = baseMessages;
    let usedTool: string | null = null;

    if (decision.toolCalls.length > 0) {
      const call = decision.toolCalls[0];
      const toolResult = executeTool(call.name, call.arguments, content);
      usedTool = call.name;
      finalMessages = [
        ...baseMessages,
        { role: 'assistant', content: `Calling tool ${call.name}` },
        { role: 'tool', name: call.name, content: JSON.stringify(toolResult) },
      ];
    }

    const stream = await generateStream(env.AI, env.AI_GATEWAY_ID, env.LLM_MODEL, finalMessages);
    const citations = retrieved.map((r) => r.source);
    const sse = createSseStream(stream, extractWorkersAiDelta, { citations });

    waitUntil(
      // latencyMs measures time-to-stream-start (embedding + retrieval +
      // tool-decision + SSE stream initiation), not full generation time —
      // the handler hands the stream to the client here and can't measure
      // past that point.
      logUsage(env.DB, { ip, messageLength: body.message.length, usedTool, rateLimited: false, guardrailBlocked: false, latencyMs: Date.now() - now })
        .catch((e) => console.error('agent-chat: usage log write failed', errorMessage(e)))
    );
    waitUntil(
      recordLifetimeUse(env.RATE_LIMIT_KV, ip).catch((e) => console.error('agent-chat: lifetime-use record failed', errorMessage(e)))
    );

    return new Response(sse, {
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' },
    });
  } catch (e) {
    if (isDailyNeuronQuotaExceeded(e)) {
      recordError(env.DB, waitUntil, 'agent-chat: daily Workers AI quota exhausted', errorMessage(e));
      return jsonError(503, DAILY_QUOTA_MESSAGE, { dailyQuotaExceeded: true });
    }
    recordError(env.DB, waitUntil, 'agent-chat: request failed', errorMessage(e));
    return jsonError(500, 'Something went wrong. Please try again.');
  }
}

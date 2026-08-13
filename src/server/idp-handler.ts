import type { AiBinding, D1Binding, KvBinding } from './types';
import { checkUsageLimit, recordLifetimeUse } from './ratelimit';
import { verifyTurnstile } from './turnstile';
import { logIdpUsage } from './db/idp-usage-log';
import { runVisionExtraction, reformatAsJson } from './idp/provider';
import { parseExtraction } from './idp/parse';
import { validateExtraction } from './idp/validate';
import { createIdpRevealStream, createIdpErrorStream } from './idp/reveal-stream';
import { errorMessage, isDailyNeuronQuotaExceeded, recordError } from './log';

export interface IdpEnv {
  AI: AiBinding;
  DB: D1Binding;
  RATE_LIMIT_KV: KvBinding;
  TURNSTILE_SECRET: string;
  AI_GATEWAY_ID: string;
  IDP_VISION_MODEL?: string;
  IDP_LIFETIME_LIMIT?: string;
}

export interface IdpRequestBody {
  imageDataUrl: string;
  docSource: 'sample' | 'upload';
  turnstileToken: string;
}

const RATE_LIMIT_PER_MINUTE = 3;
const DEFAULT_LIFETIME_LIMIT = 5;
const MAX_DATA_URL_LENGTH = 7_000_000;
const UNREADABLE_MESSAGE = "Couldn't read this document — try another sample.";
const DAILY_QUOTA_MESSAGE =
  "This demo has reached today's free usage cap across all visitors — nothing's broken, it just resets at 00:00 UTC. Feel free to explore the case studies in the meantime, or check back after the reset.";

function resolveLifetimeLimit(envValue: string | undefined): number {
  const parsed = envValue ? parseInt(envValue, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_LIFETIME_LIMIT;
}

function jsonError(status: number, error: string, extra?: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ error, ...extra }), { status, headers: { 'Content-Type': 'application/json' } });
}

function sseResponse(stream: ReadableStream<Uint8Array>): Response {
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' },
  });
}

export async function handleIdpRequest(
  request: Request,
  env: IdpEnv,
  waitUntil: (promise: Promise<unknown>) => void
): Promise<Response> {
  let body: IdpRequestBody;
  try {
    body = (await request.json()) as IdpRequestBody;
  } catch {
    return jsonError(400, 'Invalid JSON body');
  }

  if (!body.imageDataUrl || typeof body.imageDataUrl !== 'string' || !body.imageDataUrl.startsWith('data:image/')) {
    return jsonError(400, 'Missing or invalid image');
  }
  if (body.imageDataUrl.length > MAX_DATA_URL_LENGTH) {
    return jsonError(400, 'Image too large (max 5MB)');
  }
  if (body.docSource !== 'sample' && body.docSource !== 'upload') {
    return jsonError(400, 'Invalid docSource');
  }

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const now = Date.now();

  const turnstileOk = await verifyTurnstile(body.turnstileToken, env.TURNSTILE_SECRET, ip);
  if (!turnstileOk) {
    recordError(env.DB, waitUntil, 'idp-extract: turnstile verification failed', 'siteverify rejected the client-submitted token');
    return jsonError(403, 'Verification failed');
  }

  // Namespace the rate-limit key so this endpoint doesn't share a KV counter
  // with Demo 01's agent-handler (which uses the same checkRateLimit against
  // the same RATE_LIMIT_KV, keyed only on bare IP). Without this, a visitor
  // who hits Demo 01 first can trip IDP's stricter limit on a counter IDP
  // never incremented itself. `ip` itself is left untouched for logging.
  const lifetimeLimit = resolveLifetimeLimit(env.IDP_LIFETIME_LIMIT);
  const usageResult = await checkUsageLimit(env.RATE_LIMIT_KV, `idp:${ip}`, now, RATE_LIMIT_PER_MINUTE, lifetimeLimit);
  if (usageResult !== 'ok') {
    waitUntil(
      logIdpUsage(env.DB, {
        ip, docSource: body.docSource, avgConfidence: null, validationPassed: false, rateLimited: true, guardrailBlocked: false, latencyMs: Date.now() - now,
      }).catch((e) => console.error('idp-extract: usage log write failed', errorMessage(e)))
    );
    if (usageResult === 'lifetime-limited') {
      return jsonError(
        429,
        `You've used all ${lifetimeLimit} free document extractions. Enjoyed it? I'd love to hear from you — whether that's about a role or anything else.`,
        { limitReached: true }
      );
    }
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }

  try {
    const rawText = await runVisionExtraction(env.AI, env.AI_GATEWAY_ID, env.IDP_VISION_MODEL, body.imageDataUrl);

    try {
      let extraction;
      try {
        extraction = parseExtraction(rawText);
      } catch {
        // The vision model answered in prose instead of JSON — ask a text
        // model to reformat its own notes rather than giving up immediately.
        const reformatted = await reformatAsJson(env.AI, env.AI_GATEWAY_ID, rawText);
        extraction = parseExtraction(reformatted);
      }
      const validated = validateExtraction(extraction);
      waitUntil(
        logIdpUsage(env.DB, {
          ip, docSource: body.docSource, avgConfidence: validated.avgConfidenceScore,
          validationPassed: validated.allPassed, rateLimited: false, guardrailBlocked: false, latencyMs: Date.now() - now,
        }).catch((e) => console.error('idp-extract: usage log write failed', errorMessage(e)))
      );
      waitUntil(
        recordLifetimeUse(env.RATE_LIMIT_KV, `idp:${ip}`).catch((e) => console.error('idp-extract: lifetime-use record failed', errorMessage(e)))
      );
      return sseResponse(createIdpRevealStream(validated));
    } catch (e) {
      waitUntil(
        logIdpUsage(env.DB, {
          ip, docSource: body.docSource, avgConfidence: null, validationPassed: false, rateLimited: false, guardrailBlocked: false, latencyMs: Date.now() - now,
        }).catch((e2) => console.error('idp-extract: usage log write failed', errorMessage(e2)))
      );
      if (isDailyNeuronQuotaExceeded(e)) {
        recordError(env.DB, waitUntil, 'idp-extract: daily Workers AI quota exhausted (reformat fallback)', errorMessage(e));
        return sseResponse(createIdpErrorStream(DAILY_QUOTA_MESSAGE));
      }
      recordError(env.DB, waitUntil, 'idp-extract: model output failed to parse/validate', errorMessage(e));
      return sseResponse(createIdpErrorStream(UNREADABLE_MESSAGE));
    }
  } catch (e) {
    if (isDailyNeuronQuotaExceeded(e)) {
      recordError(env.DB, waitUntil, 'idp-extract: daily Workers AI quota exhausted', errorMessage(e));
      return jsonError(503, DAILY_QUOTA_MESSAGE, { dailyQuotaExceeded: true });
    }
    recordError(env.DB, waitUntil, 'idp-extract: vision extraction request failed', errorMessage(e));
    return jsonError(500, 'Something went wrong. Please try again.');
  }
}

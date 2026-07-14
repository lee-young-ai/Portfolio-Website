# Standalone MCP Telemetry Server — Design Spec

**Date:** 2026-07-13
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

The user wants to demonstrate a current (2026), genuinely differentiating AI engineering skill — building a real Model Context Protocol (MCP) server — as part of their portfolio's interview story, distinct from and complementary to Demo 03's human-facing observability dashboard. This is the first of two build cycles (agreed with the user): this spec covers only the standalone MCP server itself, independently valuable and externally testable on its own ("here's a real MCP server, try it in Claude Desktop"). A second, later cycle will wire the site's existing Finance AI Agent chatbot into this server as an MCP client — out of scope here, tracked as a known follow-up.

**Success criteria:** a real, spec-compliant MCP server (built with Cloudflare's own `McpAgent` class, not a hand-rolled protocol implementation) is deployed to a public URL; it exposes one tool, `get_agent_telemetry`, returning the exact same live production data Demo 03's dashboard shows; the tool is genuinely callable by an external MCP client (verified live, not just unit-tested); the data-fetching logic is shared with (not duplicated from) the existing `/api/observability` endpoint; the server's existence and URL are discoverable from the live site, not just from the resume.

## 2. Scope

**In scope:**
- A new, independently-deployed Cloudflare Worker (`mcp-server/`) hosting an `McpAgent`-based MCP server, reachable over Streamable HTTP at a `*.workers.dev` URL.
- One MCP tool: `get_agent_telemetry` (no input parameters), returning the same aggregate stats `/api/observability` returns today.
- Extracting the pure D1-query logic already in `src/server/observability-handler.ts` into a reusable function, so both the existing Pages Function and the new MCP server call the identical code — not two copies.
- A short, discoverable mention of the MCP server's URL on the Demo 03 dashboard page.
- The new Worker reads from the *same* production D1 database (`lee-young-rag-db`) the main site already uses — no new database, no data duplication.

**Explicitly out of scope (tracked as a follow-up, not this spec):**
- Wiring the existing Finance AI Agent chatbot (`agent-handler.ts`) to consume this server as an MCP client. That's a separate, later brainstorm/spec/plan cycle, once this server exists and has a real URL to point at.
- Any MCP resources or prompts (only one tool, per YAGNI — nothing else was asked for).
- Any input parameters/filtering on `get_agent_telemetry` — it always returns everything, matching the "one simple read-only data-fetching tool" framing from the original request.
- A custom domain for the MCP server (user confirmed the free `*.workers.dev` URL is fine).
- Any changes to Demo 01's or Demo 02's own behavior.

## 3. Design

### 3.1 New Worker project: `mcp-server/`

A new top-level directory, sibling to `src/`, `functions/`, and `migrations/`, structured as its own independently deployable Cloudflare Worker — **not** part of the Pages project, deployed via `wrangler deploy` (run from inside `mcp-server/`), never `wrangler pages deploy`. It gets its own `package.json` (dependencies: `@modelcontextprotocol/sdk`, `agents`, `zod`; devDependency: `wrangler`), its own `wrangler.jsonc`, and its own `tsconfig.json`. This keeps the new server's dependency tree and deploy pipeline fully separate from the Astro site's, while still living in the same git repository/branch history.

`wrangler.jsonc`:
```jsonc
{
  "name": "lee-young-mcp",
  "main": "src/index.ts",
  "compatibility_date": "2026-07-05",
  "compatibility_flags": ["nodejs_compat"],
  "durable_objects": {
    "bindings": [{ "name": "MCP_OBJECT", "class_name": "TelemetryMcp" }]
  },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["TelemetryMcp"] }],
  "d1_databases": [
    { "binding": "DB", "database_name": "lee-young-rag-db", "database_id": "deb3f3d4-f8ab-4522-8e8b-c4b4e164fd36" }
  ]
}
```

This is a fresh Durable Object class (`TelemetryMcp`) defined and deployed entirely within this new project — no `script_name` cross-reference needed, since it isn't being called from the Pages project via a binding in this spec (that's the follow-up cycle's concern, and even then the follow-up would likely just call this server's public HTTP URL rather than a DO binding — see spec §2 out-of-scope). The `d1_databases` entry uses the exact same `database_id` already in the main site's `wrangler.toml`, so this Worker reads the same live data, not a copy.

Deployed, this Worker gets Cloudflare's automatic `lee-young-mcp.<account-subdomain>.workers.dev` URL — the exact subdomain isn't known until first deploy; the implementation plan's live-verification step will record and document the actual URL once deployed.

### 3.2 Sharing the D1 query logic (no duplication)

`src/server/observability-handler.ts` currently does all its aggregation inline inside `handleObservabilityRequest(env): Promise<Response>`. Extract everything between resolving `db` and building the `body` object into a new exported function:

```ts
export interface ObservabilityStats {
  chat: {
    totalRequests: number;
    totalRequests7d: number;
    avgLatencyMs: number | null;
    guardrailBlockRate: number;
    rateLimitedRate: number;
    toolUsage: { tool: string; count: number }[];
  };
  idp: {
    totalRequests: number;
    totalRequests7d: number;
    avgLatencyMs: number | null;
    avgConfidence: number | null;
    validationPassRate: number | null;
    guardrailBlockRate: number;
    rateLimitedRate: number;
  };
  dailySeries: { date: string; chatCount: number; idpCount: number }[];
}

export async function getObservabilityStats(db: D1Binding): Promise<ObservabilityStats> {
  // ...exact existing query logic, returning `body` directly instead of constructing a Response...
}
```

`handleObservabilityRequest` becomes a thin wrapper:

```ts
export async function handleObservabilityRequest(env: ObservabilityEnv): Promise<Response> {
  const body = await getObservabilityStats(env.DB);
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
  });
}
```

Zero behavior change for the existing endpoint — its own tests keep passing unmodified. `mcp-server/src/index.ts` imports `getObservabilityStats` and the `D1Binding`/`ObservabilityStats` types via a relative path (`../../src/server/observability-handler`, `../../src/server/types`) — safe because that file has no Astro or Pages-specific dependencies today, confirmed by reading it.

### 3.3 The MCP server itself

```ts
// mcp-server/src/index.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpAgent } from 'agents/mcp';
import { getObservabilityStats } from '../../src/server/observability-handler';
import type { D1Binding } from '../../src/server/types';

interface Env {
  DB: D1Binding;
}

export class TelemetryMcp extends McpAgent<Env, {}, {}> {
  server = new McpServer({ name: 'lee-young-telemetry', version: '1.0.0' });
  initialState = {};

  async init() {
    this.server.registerTool(
      'get_agent_telemetry',
      {
        description:
          "Real, live production telemetry for Lee Young's two public AI demos: a RAG-grounded Finance AI Agent chatbot and a document-extraction (IDP) tool. Returns request counts (all-time and last 7 days), average latency, guardrail-block rate, rate-limit-hit rate, and tool-usage breakdown for the chatbot; and request counts, average latency, average extraction confidence, and validation pass rate for the IDP tool; plus a 14-day daily request trend for both. Read-only, no parameters, aggregate statistics only (no personal or per-visitor data).",
        inputSchema: {},
      },
      async () => {
        const stats = await getObservabilityStats(this.env.DB);
        return { content: [{ type: 'text', text: JSON.stringify(stats) }] };
      }
    );
  }
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/mcp')) {
      return TelemetryMcp.serve('/mcp', { binding: 'MCP_OBJECT' }).fetch(request, env, ctx);
    }
    return new Response('Not found', { status: 404 });
  },
};
```

Streamable HTTP only (`serve`, not `serveSSE`) — Cloudflare's docs recommend this for any server meant for external/public clients; SSE is legacy. No auth, no rate-limiting — same reasoning as `/api/observability` today: read-only, aggregate-only, no AI-inference cost, so none of the mechanisms that exist elsewhere in this codebase to guard against LLM cost or abuse are needed here.

### 3.4 Discoverability on the live site

`src/components/ObservabilityDashboard.astro` gains one short line near the top of its content (not buried at the bottom) mentioning the MCP server exists and giving its URL, e.g. "This same data is also available as a real MCP server — `https://lee-young-mcp.<subdomain>.workers.dev/mcp` — try it in Claude Desktop or any MCP client." The exact URL gets filled in once the implementation plan's deploy step confirms it.

### 3.5 What does NOT change

Demo 01, Demo 02, `/api/observability`'s public response shape, the home page's three demo cards, and the D1 schema are all untouched by this spec. This is additive infrastructure only.

## 4. Testing

- `npm test` (main project): confirm `observability-handler.test.ts` still passes unmodified after the extraction (proves zero behavior change) — plus it already exercises `getObservabilityStats`'s logic indirectly via `handleObservabilityRequest`.
- New test in `mcp-server/`: a unit test for the tool's callback function in isolation (mocked `D1Binding`, asserting the returned `content` array's shape and that `JSON.parse(content[0].text)` matches the expected `ObservabilityStats` shape) — not a full MCP-protocol integration test, since `McpAgent`/`McpServer` own that framing and this project isn't in the business of re-testing Cloudflare's SDK.
- Live verification (the important one, since this is genuinely new protocol territory for this project): after deploying, connect a real MCP client to the deployed server's URL and call `get_agent_telemetry`, confirming a real, correctly-shaped response comes back — not just a unit test passing in isolation.

## 5. Out of scope / explicitly deferred

- Chatbot-as-MCP-client wiring (separate follow-up cycle).
- MCP resources/prompts, input parameters/filtering on the tool, custom domain — all declined per §2.

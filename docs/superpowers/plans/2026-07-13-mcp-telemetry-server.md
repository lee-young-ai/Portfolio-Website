# Standalone MCP Telemetry Server Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a real, spec-compliant MCP server — a new, independently-deployed Cloudflare Worker exposing one tool (`get_agent_telemetry`) that returns the same live production data Demo 03's dashboard shows — plus a discoverability line on that dashboard pointing at it.

**Architecture:** Three layers. (1) A safe, zero-behavior-change refactor of the existing `observability-handler.ts` to expose its D1 query logic as a reusable function, plus the new standalone Worker (`mcp-server/`) that imports and wraps it in an `McpAgent`-based MCP tool. (2) Live verification that a real MCP client can call the deployed tool and get a correctly-shaped response — the primary trust check, since MCP protocol correctness can't be fully unit-tested. (3) A one-line addition to the existing dashboard page linking to the new server once its real URL is known.

**Tech Stack:** Cloudflare Workers, Durable Objects, `agents` SDK (`McpAgent`), `@modelcontextprotocol/sdk`, TypeScript, Vitest.

## Global Constraints

- `getObservabilityStats`'s extraction from `observability-handler.ts` must be zero-behavior-change — the existing `observability-handler.test.ts` must keep passing completely unmodified, proving nothing shifted.
- The new Worker is deployed via `wrangler deploy` from inside `mcp-server/`, never `wrangler pages deploy` — it is not part of the Astro/Pages project's deploy pipeline.
- `mcp-server/`'s D1 binding must point at the exact same database the main site uses: `database_name: "lee-young-rag-db"`, `database_id: "deb3f3d4-f8ab-4522-8e8b-c4b4e164fd36"` — no new database, no data duplication.
- The `get_agent_telemetry` tool takes zero input parameters and returns the exact same JSON shape `/api/observability` already returns.
- Transport is Streamable HTTP only (`.serve()`), not SSE (`.serveSSE()` is legacy/deprecated) — no auth, no rate-limiting on the MCP server, matching `/api/observability`'s existing reasoning (read-only, aggregate-only, no AI-inference cost).
- No changes to any file under `src/pages/`, `src/components/DemosSection.astro`, or the existing chatbot (`agent-handler.ts`/`tools.ts`/`prompts.ts`) — this plan is scoped to the standalone server only; wiring the chatbot to consume it is a deferred, separate follow-up.
- This is the first Durable Object / MCP / standalone-Worker deliverable in this project. Anywhere this plan's code samples touch unfamiliar territory, the relevant step says so explicitly and asks the implementer to verify empirically (build/deploy/run) rather than trust the sample blindly.

---

### Task 1: Refactor `observability-handler.ts`, scaffold and deploy the MCP server

**Files:**
- Modify: `src/server/observability-handler.ts`
- Create: `mcp-server/package.json`
- Create: `mcp-server/wrangler.jsonc`
- Create: `mcp-server/tsconfig.json`
- Create: `mcp-server/src/index.ts`

**Interfaces:**
- Consumes: nothing from other tasks — this is the first task.
- Produces: `getObservabilityStats(db: D1Binding): Promise<ObservabilityStats>` (exported from `src/server/observability-handler.ts`) and the `ObservabilityStats` interface — both imported by `mcp-server/src/index.ts` in this same task, and available for Task 2's verification. The deployed server's real URL (recorded in this task's report) is consumed by Task 3.

- [ ] **Step 1: Confirm the regression baseline before touching anything**

Run: `npx vitest run src/server/observability-handler.test.ts`
Expected: PASS (4/4) — this is the safety net for the refactor in Step 2. If this doesn't pass before you start, stop and investigate; don't refactor on top of an already-broken baseline.

- [ ] **Step 2: Extract `getObservabilityStats` — zero behavior change**

Replace the entire content of `src/server/observability-handler.ts`:

```ts
import type { D1Binding } from './types';

export interface ObservabilityEnv {
  DB: D1Binding;
}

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

interface ToolUsageRow {
  used_tool: string;
  c: number;
}
interface CountRow {
  c: number;
}
interface AvgRow {
  avg: number | null;
}
interface DailyCountRow {
  day: string;
  c: number;
}

async function countAll(db: D1Binding, sql: string): Promise<number> {
  const row = (await db.prepare(sql).bind().first()) as CountRow | null;
  return row?.c ?? 0;
}

async function avgOf(db: D1Binding, sql: string): Promise<number | null> {
  const row = (await db.prepare(sql).bind().first()) as AvgRow | null;
  return row?.avg ?? null;
}

function last14Dates(): string[] {
  const dates: string[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export async function getObservabilityStats(db: D1Binding): Promise<ObservabilityStats> {
  const chatTotal = await countAll(db, 'SELECT COUNT(*) as c FROM usage_log');
  const chatTotal7d = await countAll(db, "SELECT COUNT(*) as c FROM usage_log WHERE created_at >= datetime('now', '-7 days')");
  const chatBlocked = await countAll(db, 'SELECT COUNT(*) as c FROM usage_log WHERE guardrail_blocked = 1');
  const chatRateLimited = await countAll(db, 'SELECT COUNT(*) as c FROM usage_log WHERE rate_limited = 1');
  const chatAvgLatency = await avgOf(db, 'SELECT AVG(latency_ms) as avg FROM usage_log WHERE latency_ms IS NOT NULL');

  const toolRows = (
    (await db
      .prepare('SELECT used_tool, COUNT(*) as c FROM usage_log WHERE used_tool IS NOT NULL GROUP BY used_tool ORDER BY c DESC')
      .bind()
      .all()) as { results: ToolUsageRow[] }
  ).results;

  const idpTotal = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log');
  const idpTotal7d = await countAll(db, "SELECT COUNT(*) as c FROM idp_usage_log WHERE created_at >= datetime('now', '-7 days')");
  const idpBlocked = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log WHERE guardrail_blocked = 1');
  const idpRateLimited = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log WHERE rate_limited = 1');
  const idpAvgLatency = await avgOf(db, 'SELECT AVG(latency_ms) as avg FROM idp_usage_log WHERE latency_ms IS NOT NULL');
  const idpAvgConfidence = await avgOf(db, 'SELECT AVG(avg_confidence) as avg FROM idp_usage_log WHERE avg_confidence IS NOT NULL');
  const idpAttempted = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log WHERE avg_confidence IS NOT NULL');
  const idpValidated = await countAll(db, 'SELECT COUNT(*) as c FROM idp_usage_log WHERE avg_confidence IS NOT NULL AND validation_passed = 1');

  const chatDailyRows = (
    (await db
      .prepare("SELECT date(created_at) as day, COUNT(*) as c FROM usage_log WHERE created_at >= datetime('now', '-14 days') GROUP BY day")
      .bind()
      .all()) as { results: DailyCountRow[] }
  ).results;
  const idpDailyRows = (
    (await db
      .prepare("SELECT date(created_at) as day, COUNT(*) as c FROM idp_usage_log WHERE created_at >= datetime('now', '-14 days') GROUP BY day")
      .bind()
      .all()) as { results: DailyCountRow[] }
  ).results;

  const chatByDay = new Map(chatDailyRows.map((r) => [r.day, r.c]));
  const idpByDay = new Map(idpDailyRows.map((r) => [r.day, r.c]));
  const dailySeries = last14Dates().map((date) => ({
    date,
    chatCount: chatByDay.get(date) ?? 0,
    idpCount: idpByDay.get(date) ?? 0,
  }));

  return {
    chat: {
      totalRequests: chatTotal,
      totalRequests7d: chatTotal7d,
      avgLatencyMs: chatAvgLatency,
      guardrailBlockRate: chatTotal > 0 ? chatBlocked / chatTotal : 0,
      rateLimitedRate: chatTotal > 0 ? chatRateLimited / chatTotal : 0,
      toolUsage: toolRows.map((r) => ({ tool: r.used_tool, count: r.c })),
    },
    idp: {
      totalRequests: idpTotal,
      totalRequests7d: idpTotal7d,
      avgLatencyMs: idpAvgLatency,
      avgConfidence: idpAvgConfidence,
      validationPassRate: idpAttempted > 0 ? idpValidated / idpAttempted : null,
      guardrailBlockRate: idpTotal > 0 ? idpBlocked / idpTotal : 0,
      rateLimitedRate: idpTotal > 0 ? idpRateLimited / idpTotal : 0,
    },
    dailySeries,
  };
}

export async function handleObservabilityRequest(env: ObservabilityEnv): Promise<Response> {
  const body = await getObservabilityStats(env.DB);
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
  });
}
```

This is purely mechanical — every query, every field, every computation is byte-identical to before, just relocated into `getObservabilityStats` and returned directly instead of being wrapped in a `Response` inline.

- [ ] **Step 3: Confirm the refactor didn't change behavior**

Run: `npx vitest run src/server/observability-handler.test.ts`
Expected: PASS (4/4), completely unmodified test file, same as Step 1. If anything fails, the refactor introduced a behavior change — find and fix it before proceeding; do not modify the test to make it pass.

Run: `npm test` (full suite)
Expected: 115/115 — confirms nothing else in the codebase broke.

- [ ] **Step 4: Scaffold `mcp-server/`**

```bash
mkdir -p mcp-server/src
```

Create `mcp-server/package.json`:

```json
{
  "name": "lee-young-mcp-server",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "test": "vitest run"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.29.0",
    "agents": "^0.17.4"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^5.20260705.1",
    "typescript": "^5.9.3",
    "vitest": "^4.1.9",
    "wrangler": "^4.110.0"
  }
}
```

Create `mcp-server/wrangler.jsonc`:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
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

Create `mcp-server/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "types": ["@cloudflare/workers-types"],
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "esModuleInterop": true
  },
  "include": ["src/**/*.ts", "../src/server/observability-handler.ts", "../src/server/types.ts"]
}
```

- [ ] **Step 5: Write `mcp-server/src/index.ts`**

```ts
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
        return { content: [{ type: 'text' as const, text: JSON.stringify(stats) }] };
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

**This file touches unfamiliar territory for this project — verify these specific things empirically in the next steps rather than assuming the sample is correct as-is:** whether `McpAgent`'s generic parameters (`<Env, {}, {}>`) and `initialState = {}` are accepted without error for a genuinely stateless tool; whether the cross-directory relative import (`../../src/server/observability-handler`) actually resolves and bundles correctly through `wrangler`'s esbuild step (the target file has no Astro-specific syntax — confirmed by reading it during planning — so this should work, but hasn't been proven in this exact setup); whether a fresh Durable-Object-backed Worker needs anything beyond `wrangler deploy` (e.g. a first-time namespace provisioning step) to go live cleanly.

- [ ] **Step 6: Install dependencies**

```bash
cd mcp-server && npm install
```

Expected: installs cleanly, no peer-dependency errors. If there are errors involving `agents` or `@modelcontextprotocol/sdk`'s peer requirements, read them carefully — don't blindly force-install past a real incompatibility.

- [ ] **Step 7: Type-check and build**

```bash
cd mcp-server && npx tsc --noEmit
```

Expected: no type errors. If the cross-directory import or the `McpAgent` generics from Step 5 produce type errors, fix them here — this is exactly the empirical check flagged in Step 5.

- [ ] **Step 8: Deploy**

Cloudflare account authorization for `wrangler deploy` may prompt for login/API-token setup if this environment hasn't deployed a standalone Worker before (the existing project has only ever used `wrangler pages deploy`, which may or may not share the same auth session — check `npx wrangler whoami` first). If a fresh Cloudflare API token or login is required, stop and report `NEEDS_CONTEXT` rather than guessing at credentials.

```bash
cd mcp-server && npx wrangler deploy
```

Expected: deployment succeeds and prints a URL of the form `https://lee-young-mcp.<account-subdomain>.workers.dev`. **Record this exact URL** — Task 2 and Task 3 both need it, and it cannot be known before this step actually runs.

- [ ] **Step 9: Commit**

```bash
git add src/server/observability-handler.ts mcp-server/package.json mcp-server/package-lock.json mcp-server/wrangler.jsonc mcp-server/tsconfig.json mcp-server/src/index.ts
git commit -m "feat: extract observability stats query + scaffold and deploy MCP telemetry server

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

The repo's root `.gitignore` already has bare `node_modules/` and `.wrangler/` entries, which match at any depth — `mcp-server/node_modules/` and `mcp-server/.wrangler/` are already excluded, no new `.gitignore` needed. Just confirm with `git status` that only the intended files are staged before committing.

---

### Task 2: Live MCP-client verification + unit test for the tool

**Files:**
- Create: `mcp-server/src/index.test.ts`

**Interfaces:**
- Consumes: the deployed server's URL from Task 1's Step 8 report, and `getObservabilityStats`/`ObservabilityStats` from `src/server/observability-handler.ts`.
- Produces: nothing consumed by a later task — Task 3 only needs the URL (already available from Task 1), not anything from this task's code.

- [ ] **Step 1: Write a unit test for the tool's own logic in isolation**

Create `mcp-server/src/index.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { getObservabilityStats } from '../../src/server/observability-handler';
import type { D1Binding } from '../../src/server/types';

function makeDb(): D1Binding {
  return {
    prepare: vi.fn().mockReturnValue({
      bind: vi.fn().mockReturnValue({
        first: vi.fn(async () => ({ c: 0, avg: null })),
        all: vi.fn(async () => ({ results: [] })),
        run: vi.fn(),
      }),
    }),
  };
}

describe('get_agent_telemetry tool logic', () => {
  it('getObservabilityStats returns a shape that JSON.stringify/parse round-trips cleanly for MCP content', async () => {
    const db = makeDb();
    const stats = await getObservabilityStats(db);
    const content = [{ type: 'text' as const, text: JSON.stringify(stats) }];
    const roundTripped = JSON.parse(content[0].text);
    expect(roundTripped).toHaveProperty('chat');
    expect(roundTripped).toHaveProperty('idp');
    expect(roundTripped).toHaveProperty('dailySeries');
    expect(roundTripped.dailySeries).toHaveLength(14);
  });
});
```

This deliberately does NOT re-test `getObservabilityStats`'s query logic itself (already covered by `src/server/observability-handler.test.ts`, unchanged by Task 1) — it only proves the MCP tool's response-shaping (the `{content:[{type,text}]}` wrapper and the JSON round-trip) works, since that's the only new logic this task introduces.

- [ ] **Step 2: Run it**

```bash
cd mcp-server && npx vitest run
```

Expected: PASS (1/1).

- [ ] **Step 3: Live-verify a real MCP client can call the deployed tool**

This is the important check — the unit test above only proves the tool's local logic works, not that the deployed server actually speaks correct MCP protocol over the network. Write a throwaway script (inside `mcp-server/`, so it resolves `@modelcontextprotocol/sdk` from that project's own `node_modules` — delete it when done, do not commit it):

`mcp-server/verify-live.mjs`:
```js
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const serverUrl = process.argv[2];
if (!serverUrl) {
  console.error('Usage: node verify-live.mjs <mcp-server-url>/mcp');
  process.exit(1);
}

const client = new Client({ name: 'verify-script', version: '1.0.0' }, { capabilities: {} });
const transport = new StreamableHTTPClientTransport(new URL(serverUrl));
await client.connect(transport);

const tools = await client.listTools();
console.log('Tools:', JSON.stringify(tools, null, 2));

const result = await client.callTool({ name: 'get_agent_telemetry', arguments: {} });
console.log('Tool result:', JSON.stringify(result, null, 2));

await client.close();
```

Run it against the real deployed URL from Task 1 Step 8 (append `/mcp` to the base URL):

```bash
cd mcp-server && node verify-live.mjs https://lee-young-mcp.<account-subdomain>.workers.dev/mcp
```

Expected: `listTools()` returns exactly one tool named `get_agent_telemetry`; `callTool()` returns a `content` array with one `{type:'text', text:'...'}` item whose `text`, when `JSON.parse`d, matches the `ObservabilityStats` shape (has `chat`, `idp`, `dailySeries` keys, `dailySeries` has 14 entries) — and, since this reads real production data, the actual numbers should be plausible (non-negative counts, `dailySeries` dates covering the last 14 real calendar days).

Report the exact output in your task report — this is the deliverable, not a formality. Delete `mcp-server/verify-live.mjs` after running it.

- [ ] **Step 4: Commit**

```bash
git add mcp-server/src/index.test.ts
git commit -m "test: add MCP tool unit test, verify live server with a real MCP client

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

(`verify-live.mjs` is a throwaway script and should NOT be part of this commit — confirm `git status` shows it already deleted before committing.)

---

### Task 3: Discoverability line on the dashboard

**Files:**
- Modify: `src/components/ObservabilityDashboard.astro`

**Interfaces:**
- Consumes: the deployed server's real URL from Task 1's Step 8 report.
- Produces: nothing consumed elsewhere — this is the last task.

- [ ] **Step 1: Add the discoverability line**

In `src/components/ObservabilityDashboard.astro`, find:

```astro
<div id="obs-dashboard" class="obs-dashboard">
  <p class="obs-loading" id="obs-loading" aria-live="polite">Loading live telemetry…</p>
```

Replace with (substituting the REAL deployed URL recorded in Task 1 Step 8 — do not guess or leave a placeholder; if for any reason the real URL isn't available when this task runs, stop and ask rather than inventing one):

```astro
<div id="obs-dashboard" class="obs-dashboard">
  <p class="obs-mcp-note">This same data is also available as a real <a href="https://modelcontextprotocol.io/" target="_blank" rel="noopener noreferrer">MCP</a> server — <code>https://lee-young-mcp.&lt;account-subdomain&gt;.workers.dev/mcp</code> — try it in Claude Desktop or any MCP client.</p>
  <p class="obs-loading" id="obs-loading" aria-live="polite">Loading live telemetry…</p>
```

(The `&lt;account-subdomain&gt;` placeholder text above is a literal instruction to substitute Task 1's real recorded URL when writing this step's actual code — it must not appear literally in the committed file.)

Add matching styles in the `<style>` block, right after the existing `.obs-loading{...}` rule:

```css
  .obs-mcp-note{color:var(--muted);font-size:13px;margin-bottom:14px;padding:10px 14px;background:var(--bg2);border:1px solid var(--border);border-radius:10px}
  .obs-mcp-note a{color:var(--indigo);text-decoration:underline}
  .obs-mcp-note code{font-family:var(--font-mono);font-size:12px;background:color-mix(in srgb, var(--ink) 6%, transparent);padding:2px 5px;border-radius:4px}
```

- [ ] **Step 2: Build and verify**

Run: `npm run build`
Expected: succeeds, 11 pages (this is a content-only change to an existing component, no new pages).

Run: `npm test`
Expected: 115/115 — no unit test covers this component's markup, so this is a pure regression check.

- [ ] **Step 3: Live visual check**

Start a local preview, view `/demos/agent-observability`, confirm the new note renders above the loading/stat content, the link opens `https://modelcontextprotocol.io/` in a new tab, and the URL text is legible (not overflowing) at both 1280px and 375px — this file's history in this project means a quick screenshot check at both widths is worth the two minutes, even for a small addition.

- [ ] **Step 4: Commit**

```bash
git add src/components/ObservabilityDashboard.astro
git commit -m "docs: link the MCP telemetry server from the observability dashboard

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

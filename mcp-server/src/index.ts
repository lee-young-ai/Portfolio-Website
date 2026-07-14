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

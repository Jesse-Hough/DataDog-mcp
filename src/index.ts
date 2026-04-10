import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// ─── Config ───────────────────────────────────────────────────────────────────
// Set these in your environment before running:
//   export DD_API_KEY=your_api_key
//   export DD_APP_KEY=your_app_key
//   export DD_SITE=datadoghq.com   (default)

const DD_API_KEY = process.env.DD_API_KEY ?? "";
const DD_APP_KEY = process.env.DD_APP_KEY ?? "";
const DD_SITE = process.env.DD_SITE ?? "datadoghq.com";
const DD_BASE = `https://api.${DD_SITE}`;

if (!DD_API_KEY || !DD_APP_KEY) {
  console.error("ERROR: DD_API_KEY and DD_APP_KEY environment variables are required.");
  process.exit(1);
}

// ─── Datadog API helper ────────────────────────────────────────────────────────

const DD_HEADERS = {
  "DD-API-KEY": DD_API_KEY,
  "DD-APPLICATION-KEY": DD_APP_KEY,
  "Content-Type": "application/json",
};

async function ddGet(path: string): Promise<unknown> {
  const res = await fetch(`${DD_BASE}${path}`, { headers: DD_HEADERS });
  if (!res.ok) throw new Error(`Datadog API error ${res.status}: ${await res.text()}`);
  return res.json();
}

async function ddPost(url: string, body: unknown): Promise<unknown> {
  const res = await fetch(url, {
    method: "POST",
    headers: DD_HEADERS,
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Datadog API error ${res.status}: ${await res.text()}`);
  return res.json();
}

// ─── MCP Server ───────────────────────────────────────────────────────────────

const server = new McpServer({
  name: "datadog-mcp",
  version: "0.1.0",
});

// ─── Tool 1: Search Logs ──────────────────────────────────────────────────────
// Lets Claude search your Datadog logs by keyword, service, and time range.
// Example prompt: "Search logs for 500 errors in the auth service in the last hour"

server.tool(
  "search_logs",
  {
    query: z.string().describe('Datadog log search query, e.g. "status:error service:api"'),
    from: z.string().describe('Start time in ISO 8601 format, e.g. "2024-01-01T00:00:00Z"'),
    to: z.string().describe('End time in ISO 8601 format, e.g. "2024-01-01T01:00:00Z"'),
    limit: z.number().optional().default(20).describe("Max number of logs to return (default 20)"),
  },
  async ({ query, from, to, limit }) => {
    // Use full URL to ensure correct region for logs endpoint
    const logsUrl = `${DD_BASE}/api/v2/logs/events/search`;
    const data = await ddPost(logsUrl, {
      filter: { query, from, to },
      page: { limit },
      sort: "-timestamp",
    }) as { data?: Array<{ attributes: { timestamp: string; status: string; service: string; message: string } }> };

    const logs = data.data ?? [];
    if (logs.length === 0) return { content: [{ type: "text", text: "No logs found for that query and time range." }] };

    const formatted = logs.map((log) => {
      const a = log.attributes;
      return `[${a.timestamp}] ${a.status?.toUpperCase() ?? "INFO"} (${a.service ?? "unknown"}): ${a.message}`;
    }).join("\n");

    return { content: [{ type: "text", text: `Found ${logs.length} logs:\n\n${formatted}` }] };
  }
);

// ─── Tool 2: Get Monitors ─────────────────────────────────────────────────────
// Returns your active Datadog monitors and their current status.
// Example prompt: "What monitors are currently alerting?"

server.tool(
  "get_monitors",
  {
    status: z
      .enum(["Alert", "Warn", "No Data", "OK", "Skipped", "all"])
      .optional()
      .default("all")
      .describe('Filter by monitor status, or "all" for everything'),
  },
  async ({ status }) => {
    const path = status === "all"
      ? "/api/v1/monitor"
      : `/api/v1/monitor?monitor_status=${encodeURIComponent(status)}`;

    const monitors = await ddGet(path) as Array<{
      name: string;
      overall_state: string;
      query: string;
      created: string;
    }>;

    if (!monitors.length) return { content: [{ type: "text", text: "No monitors found." }] };

    const formatted = monitors.map((m) =>
      `• [${m.overall_state}] ${m.name}`
    ).join("\n");

    return {
      content: [{
        type: "text",
        text: `${monitors.length} monitor(s):\n\n${formatted}`,
      }],
    };
  }
);

// ─── Tool 3: Query Metrics ────────────────────────────────────────────────────
// Fetches metric data points over a time range.
// Example prompt: "Show me the error rate for the last 30 minutes"

server.tool(
  "query_metrics",
  {
    query: z.string().describe('Datadog metric query, e.g. "avg:trace.http.request.errors{*}"'),
    from: z.number().describe("Start time as a Unix timestamp (seconds)"),
    to: z.number().describe("End time as a Unix timestamp (seconds)"),
  },
  async ({ query, from, to }) => {
    const data = await ddGet(
      `/api/v1/query?query=${encodeURIComponent(query)}&from=${from}&to=${to}`
    ) as {
      series?: Array<{
        metric: string;
        pointlist: Array<[number, number]>;
        scope: string;
      }>;
    };

    const series = data.series ?? [];
    if (!series.length) return { content: [{ type: "text", text: "No metric data found for that query." }] };

    const formatted = series.map((s) => {
      const points = s.pointlist.map(([ts, val]) => {
        const time = new Date(ts).toISOString();
        return `  ${time}: ${val?.toFixed(4) ?? "null"}`;
      }).join("\n");
      return `Metric: ${s.metric} (${s.scope})\n${points}`;
    }).join("\n\n");

    return { content: [{ type: "text", text: formatted }] };
  }
);

// ─── Tool 4: Get Recent Events ────────────────────────────────────────────────
// Fetches recent Datadog events (deploys, alerts, etc.) so Claude can correlate
// incidents with changes.
// Example prompt: "Were there any deployments in the last 2 hours?"

server.tool(
  "get_recent_events",
  {
    from: z.number().describe("Start time as a Unix timestamp (seconds)"),
    to: z.number().describe("End time as a Unix timestamp (seconds)"),
    priority: z
      .enum(["normal", "low", "all"])
      .optional()
      .default("all")
      .describe("Filter by event priority"),
  },
  async ({ from, to, priority }) => {
    let path = `/api/v1/events?start=${from}&end=${to}`;
    if (priority !== "all") path += `&priority=${priority}`;

    const data = await ddGet(path) as {
      events?: Array<{ title: string; text: string; date_happened: number; priority: string; tags: string[] }>;
    };

    const events = data.events ?? [];
    if (!events.length) return { content: [{ type: "text", text: "No events found in that time range." }] };

    const formatted = events.map((e) => {
      const time = new Date(e.date_happened * 1000).toISOString();
      const tags = e.tags?.join(", ") ?? "none";
      return `[${time}] ${e.title}\n  Tags: ${tags}\n  ${e.text?.slice(0, 200) ?? ""}`;
    }).join("\n\n");

    return { content: [{ type: "text", text: `${events.length} event(s):\n\n${formatted}` }] };
  }
);

// ─── Start ────────────────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Datadog MCP server running"); // console.error = stderr, safe for STDIO
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});

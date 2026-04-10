# datadog-mcp

An MCP server that connects Claude to Datadog, letting you investigate production incidents using plain English.

## What you can ask Claude

- "Search my logs for 500 errors in the auth service in the last hour"
- "What monitors are currently alerting?"
- "Show me the error rate for the last 30 minutes"
- "Were there any deployments right before the spike?"

## Setup

### 1. Get your Datadog API keys

Go to **Datadog → Organization Settings → API Keys** and create:
- An **API Key**
- An **Application Key**

### 2. Install dependencies

```bash
npm install
```

### 3. Build

```bash
npm run build
```

### 4. Connect to Claude Desktop

Open your Claude Desktop config file:
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

Add this (replace the path and keys with your own):

```json
{
  "mcpServers": {
    "datadog": {
      "command": "node",
      "args": ["/absolute/path/to/datadog-mcp/build/index.js"],
      "env": {
        "DD_API_KEY": "your_api_key_here",
        "DD_APP_KEY": "your_app_key_here",
        "DD_SITE": "datadoghq.com"
      }
    }
  }
}
```

Restart Claude Desktop. You should see a plug icon — click it to confirm Datadog tools are loaded.

## Tools

| Tool | Description |
|---|---|
| `search_logs` | Search logs by query, service, and time range |
| `get_monitors` | List monitors and their current status |
| `query_metrics` | Fetch metric data points over a time window |
| `get_recent_events` | Get recent events (deploys, alerts, etc.) |

## Development

Run without building (uses tsx):

```bash
DD_API_KEY=xxx DD_APP_KEY=xxx npm run dev
```

## License

MIT

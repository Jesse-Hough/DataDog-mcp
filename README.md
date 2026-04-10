\# datadog-mcp



An MCP server that connects Claude to Datadog — letting you investigate 

production incidents using plain English.



\## What you can ask Claude



\- "Search my logs for errors in the last hour. What's going on?"

\- "What monitors are currently alerting?"

\- "Show me CPU metrics for the last 30 minutes"

\- "Were there any events around the time of the spike?"



\## Demo



> Claude investigating a cascading failure — DB timeouts causing payment 

> service errors — just by asking in plain English.



\## Setup



\### 1. Get your Datadog API keys

Go to Datadog → Organization Settings → API Keys and create:

\- An API Key

\- An Application Key



\### 2. Install and build

```bash

npm install

npm run build

```



\### 3. Add to Claude Desktop

Open your Claude Desktop config and add:



```json

{

&#x20; "mcpServers": {

&#x20;   "datadog": {

&#x20;     "command": "node",

&#x20;     "args": \["/path/to/datadog-mcp/build/index.js"],

&#x20;     "env": {

&#x20;       "DD\_API\_KEY": "your\_api\_key",

&#x20;       "DD\_APP\_KEY": "your\_app\_key",

&#x20;       "DD\_SITE": "datadoghq.com"

&#x20;     }

&#x20;   }

&#x20; }

}

```



> If you're on the us5 region, set `DD\_SITE` to `us5.datadoghq.com`



Restart Claude Desktop and you're ready.



\## Tools



| Tool | Description |

|---|---|

| `search\_logs` | Search logs by query and time range |

| `get\_monitors` | List monitors and their current status |

| `query\_metrics` | Fetch metric data over a time window |

| `get\_recent\_events` | Get recent events and deployments |



\## License

MIT


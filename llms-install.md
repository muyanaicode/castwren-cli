# Installing Castwren Remote MCP Server & CLI

Castwren exposes a hosted 24/7 Streamable HTTP MCP server (`2025-06-18`) with OAuth 2.1 Dynamic Client Registration (PKCE S256) and 10 annotated tools for scheduling across 18 China & Global social platforms.

## Option A: Remote Streamable HTTP (Recommended — Zero Local Build)

### Cline / RooCode (`cline_mcp_settings.json`)

```json
{
  "mcpServers": {
    "castwren": {
      "url": "https://cast.pulseagent.io/mcp",
      "transportType": "streamableHttp"
    }
  }
}
```

### Claude / ChatGPT Custom Connectors

- **Connector URL**: `https://cast.pulseagent.io/mcp`
- **Auth**: OAuth 2.1 DCR (`/.well-known/oauth-protected-resource`)
- **Server Card**: `https://cast.pulseagent.io/.well-known/mcp/server-card.json`

### Cursor / Windsurf / Gemini CLI

```json
{
  "mcpServers": {
    "castwren": {
      "url": "https://cast.pulseagent.io/mcp"
    }
  }
}
```

Complete the OAuth 2.1 sign-in prompt in your browser on first tool call.

## Option B: Zero-Dependency Local CLI (Node.js >= 20)

```bash
git clone https://github.com/muyanaicode/castwren-cli.git
cd castwren-cli
node ./bin/castwren.mjs mcp-config --client all
node ./bin/castwren.mjs channels
```

Verify installation:

```bash
npm run check && npm test
```

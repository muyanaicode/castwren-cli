export const MCP_CLIENTS = Object.freeze(['claude', 'cursor', 'codex', 'windsurf', 'all']);

export function buildMcpUrl(origin) {
  return `${origin.replace(/\/+$/, '')}/mcp`;
}

export function generateMcpConfig(client = 'all', origin) {
  const normalized = String(client || 'all').trim().toLowerCase();
  if (!MCP_CLIENTS.includes(normalized)) {
    throw new Error(
      `Unsupported MCP client "${client}". Choose one of: ${MCP_CLIENTS.join(', ')}.`,
    );
  }

  const url = buildMcpUrl(origin);
  const configs = {
    claude: {
      client: 'claude',
      configPath: '.mcp.json (Claude Code) or Claude Desktop custom connector',
      commandHint: `claude mcp add --transport http castwren ${url}`,
      format: 'json',
      content: JSON.stringify(
        {
          mcpServers: {
            castwren: {
              type: 'http',
              url,
            },
          },
        },
        null,
        2,
      ),
    },
    cursor: {
      client: 'cursor',
      configPath: '~/.cursor/mcp.json',
      format: 'json',
      content: JSON.stringify(
        {
          mcpServers: {
            castwren: {
              url,
            },
          },
        },
        null,
        2,
      ),
    },
    codex: {
      client: 'codex',
      configPath: '~/.codex/config.toml',
      format: 'toml',
      content: `[mcp_servers.castwren]\nurl = "${url}"`,
    },
    windsurf: {
      client: 'windsurf',
      configPath: '~/.codeium/windsurf/mcp_config.json',
      format: 'json',
      content: JSON.stringify(
        {
          mcpServers: {
            castwren: {
              serverUrl: url,
            },
          },
        },
        null,
        2,
      ),
    },
  };

  if (normalized === 'all') {
    return { mcpUrl: url, client: 'all', configs };
  }
  return { mcpUrl: url, client: normalized, configs: { [normalized]: configs[normalized] } };
}

export function formatMcpConfigOutput(result) {
  const lines = [`Castwren Remote MCP (Streamable HTTP, 2025-06-18)`, `Endpoint: ${result.mcpUrl}`, ''];
  for (const entry of Object.values(result.configs)) {
    lines.push(`=== ${entry.client.toUpperCase()} (${entry.configPath}) ===`);
    if (entry.commandHint) {
      lines.push(`CLI: ${entry.commandHint}`);
    }
    lines.push(entry.content);
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

# Castwren CLI & Remote MCP

**Schedule across 18 China & Global social platforms from Claude, ChatGPT, Cursor, Codex, or your terminal — even when your laptop sleeps.**

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-muyanaicode-castwren-cli-9b1816f9/badge.svg)](https://www.tensorblock.co/mcp/servers/github-muyanaicode-castwren-cli-9b1816f9)

[![Remote MCP](https://img.shields.io/badge/MCP-2025--06--18%20Streamable%20HTTP-0f766e)](https://cast.pulseagent.io/mcp)
[![Castwren MCP server](https://glama.ai/mcp/servers/muyanaicode/castwren-cli/badges/score.svg)](https://glama.ai/mcp/servers/muyanaicode/castwren-cli)
[![PostPilot Cloud / Castwren MCP connector](https://glama.ai/mcp/connectors/io.pulseagent/postpilot-cloud/badges/score.svg)](https://glama.ai/mcp/connectors/io.pulseagent/postpilot-cloud)
[![Add to Claude](https://img.shields.io/badge/Add_to-Claude-D97757?logo=claude&logoColor=white)](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Castwren&connectorUrl=https%3A%2F%2Fcast.pulseagent.io%2Fmcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/Node-%3E%3D20-339933)](https://nodejs.org)

- **Web App & 7-Day Trial**: https://cast.pulseagent.io
- **Remote MCP Endpoint**: `https://cast.pulseagent.io/mcp` (OAuth 2.1 DCR + PKCE S256 · 10 annotated tools)
- **Glama MCP Connector**: https://glama.ai/mcp/connectors/io.pulseagent/postpilot-cloud
- **MCP Server Card (SEP-1649)**: https://cast.pulseagent.io/.well-known/mcp/server-card.json
- **Free X API $0.20 Link-Tax Calculator**: https://cast.pulseagent.io/x-tax-calculator
- **25% Recurring Partner Program**: https://cast.pulseagent.io/partners
- **llms.txt**: https://cast.pulseagent.io/llms.txt

---

## Why Castwren?

Most schedulers break in one of three ways for cross-border teams:

1. **Closing your laptop kills scheduled posts.** Castwren hosts a 24/7 Streamable HTTP MCP server (`2025-06-18`) with OAuth 2.1 discovery. Queue a week of drafts from Claude or ChatGPT, close your lid, and Cloud OAuth executes the queue.
2. **Browser automation puts LinkedIn accounts at risk.** Castwren hard-locks **LinkedIn strictly to Official OAuth** with zero DOM fallback by default.
3. **X API external-link writes cost $0.200/post** (vs `$0.015` plain text — 13.3× more). Castwren detects URLs before dispatch and either routes them through your local companion (`$0` API fee) or splits the link into a first comment. Calculate your annual savings at https://cast.pulseagent.io/x-tax-calculator.

## Focused 18-Platform Matrix (Zero "100+ Broken Scrapers")

- **China (7)**: Xiaohongshu (RedNote), WeChat Channels, Douyin, Bilibili, Zhihu, Weibo, Certified WeChat Official Account (API)
- **Global (11)**: LinkedIn (Official OAuth only), YouTube, Instagram, Facebook Pages, Threads, Pinterest, TikTok, X (Twitter), Reddit, Substack, Bluesky

## Quick Start (Zero Dependencies, Node.js >= 20)

```bash
git clone https://github.com/muyanaicode/castwren-cli.git
cd castwren-cli
node ./bin/castwren.mjs --help
```

Link globally (optional):

```bash
npm link
castwren status
```

### Generate MCP Client Configs

```bash
# Claude Desktop / Claude Code / Custom Connectors
castwren mcp-config --client claude

# Cursor / Codex / Windsurf / all
castwren mcp-config --client all
```

Connect directly in Claude Connectors, ChatGPT Connectors, or any MCP `2025-06-18` client using:

- **URL**: `https://cast.pulseagent.io/mcp`
- **Auth**: OAuth 2.1 (`mcp:read`, `mcp:write`, `offline_access`) with RFC 7591 Dynamic Client Registration
- **Protected Resource Metadata**: `https://cast.pulseagent.io/.well-known/oauth-protected-resource`
- **Authorization Server Metadata**: `https://cast.pulseagent.io/.well-known/oauth-authorization-server`

### Available Remote MCP Tools (10 Annotated Tools)

| Tool | Read-Only | Description |
| --- | :---: | --- |
| `list_connected_channels` | Yes | List the 18 core channels with execution tier (Cloud OAuth, Local Companion, or Cloud Static Residential IP) and live connection status |
| `get_publish_queue` | Yes | Inspect queued, awaiting-approval, scheduled, native-scheduled, succeeded, and failed jobs |
| `get_credits_balance` | Yes | Check monthly AI credits, trial expiry, and active plan status |
| `check_hybrid_routing` | Yes | Preview 3-tier hybrid routing, LinkedIn protection, X `$0.20` link-tax savings, and live local companion / residential slot readiness |
| `list_cloud_residential_slots` | Yes | List 24/7 Cloud Static Residential IP container slots and live runner presence (credentials strictly redacted) |
| `schedule_post` | No | Queue posts with 3-tier hybrid routing, safe LinkedIn OAuth enforcement, and `$0` X link-tax routing |
| `adapt_content_multilingual` | No | Adapt copy faithfully across target languages, tones, and channel limits |
| `create_approval_link` | No | Generate a zero-login shareable review link (`/approve/:token`) for teammates or clients |
| `retry_failed_job` | No | Re-queue failed or cancelled jobs cleanly after reconnecting a session |
| `provision_cloud_residential_slot` | No | Provision a 24/7 Cloud Static Residential IP slot (managed Bright Data Static ISP or BYO static HTTP/SOCKS5 proxy, AES-256-GCM encrypted; LinkedIn strictly locked to Official Cloud OAuth) |

### CLI Commands

```bash
# Create an account and unlock your 25% recurring referral link
castwren register --email you@company.com --password-stdin --utm-source github

# Sign in with email+password or Bearer API key (stored mode 0600 in ~/.castwren/config.json)
castwren login --api-key cwn_live_...

# Inspect all 18 channels & execution tiers
castwren channels --json

# Preview X $0.20 link-tax routing without scheduling
castwren preview --channel x --text "Launch notes: https://example.com" --x-link-mode first_comment_cta

# Schedule across LinkedIn (Official OAuth) and X (tax-safe routing)
castwren schedule \
  --channels x,linkedin \
  --text "New update: https://example.com" \
  --at 2027-01-15T14:00:00Z \
  --first-comment "Changelog inside"
```

## Pricing & Transparency

- **Starter**: `$39/mo` (`$29.25/mo` billed annually, -25%)
- **Growth**: `$89/mo` (`$66.75/mo` billed annually, -25%)
- **Scale**: `$199/mo` (`$149.25/mo` billed annually, -25%)
- 7-day opt-out card trial, cancel anytime in Stripe Billing Portal, strict HTTP 402 credit metering.
- **24/7 Channel C Cloud Static Residential IP Slot** (`+$9/account/mo`, **Live**; 1 trial slot included in Scale): Run Xiaohongshu, Douyin, WeChat Channels, Bilibili, Zhihu, Weibo, Reddit, Substack, or X link posts 24/7 on a dedicated sticky static residential IP (managed ISP or BYO HTTP/SOCKS5, AES-256-GCM encrypted) with automatic offline failover when your laptop sleeps. LinkedIn remains strictly locked to Official Cloud OAuth.
- **Partner Program**: **25% recurring commission** (`$9.75`–`$49.75/mo` per active customer) — https://cast.pulseagent.io/partners

## Glama MCP Server & Connector

[![Castwren MCP server](https://glama.ai/mcp/servers/muyanaicode/castwren-cli/badges/score.svg)](https://glama.ai/mcp/servers/muyanaicode/castwren-cli)
[![PostPilot Cloud / Castwren MCP connector](https://glama.ai/mcp/connectors/io.pulseagent/postpilot-cloud/badges/score.svg)](https://glama.ai/mcp/connectors/io.pulseagent/postpilot-cloud)

Browse Castwren's tools, check its quality score, or test the server online with [Glama MCP Inspector](https://glama.ai/mcp/servers/muyanaicode/castwren-cli) and [Glama Connector](https://glama.ai/mcp/connectors/io.pulseagent/postpilot-cloud) (`io.pulseagent/postpilot-cloud`).

## Tests

```bash
npm run check
npm test
```

## Security

- Credentials are stored locally with file mode `0600` at `~/.castwren/config.json` (override with `CASTWREN_CONFIG_PATH`).
- Raw API keys, session tokens, and passwords are never echoed to stdout or stderr.
- Report security issues to `support@pulseagent.io`.

## License

MIT

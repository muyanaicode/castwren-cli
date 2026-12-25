import { readFile } from 'node:fs/promises';
import readline from 'node:readline';
import { parseArgs } from 'node:util';
import { API_PATHS, CastwrenApiError, apiRequest } from './api.mjs';
import {
  DEFAULT_ORIGIN,
  getConfigPath,
  loadConfig,
  maskSecret,
  resolveAuthToken,
  resolveOrigin,
  saveConfig,
} from './config.mjs';
import { formatChannels, formatPreview, formatScheduledJobs, formatStatus } from './format.mjs';
import { MCP_CLIENTS, formatMcpConfigOutput, generateMcpConfig } from './mcp-config.mjs';

const CLI_VERSION = '0.1.0';

const HELP_TEXT = `Castwren CLI v${CLI_VERSION} — Schedule across 18 China & Global platforms

Usage:
  castwren <command> [options]

Commands:
  login       Sign in with email/password or --api-key (saved 0600 to ~/.castwren/config.json)
  register    Create a workspace with email/password (optional --ref, --utm-source)
  channels    List the 18 core China & Global channels
  preview     Preview smart routing & $0.20 X link-tax savings before scheduling
  schedule    Create scheduled or immediate publish jobs across channels
  mcp-config  Print ready-to-paste Remote MCP config (claude|cursor|codex|windsurf|all)
  status      Check service health, plan credits, and 25% partner referral stats

Global options:
  --origin <url>      Override API origin (default: ${DEFAULT_ORIGIN} or CASTWREN_ORIGIN)
  --api-key <key>     Use a Bearer API key for this command (or CASTWREN_API_KEY)
  --json              Output machine-readable JSON
  -h, --help          Show help
  -v, --version       Show version

Examples:
  castwren register --email you@company.com --password-stdin --ref PARTNER25
  castwren login --api-key cwn_live_...
  castwren channels --region global
  castwren preview --channel x --text "Launch post https://example.com"
  castwren schedule --channels x,linkedin --text "Big update!" --at 2027-01-15T14:00:00Z --first-comment "Details inside"
  castwren mcp-config --client claude
  castwren status
`;

async function readStdinText(stdin = process.stdin) {
  const chunks = [];
  for await (const chunk of stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

async function promptLine(promptText, { secret = false, stdin = process.stdin, stderr = process.stderr } = {}) {
  if (!stdin.isTTY) {
    throw new Error(`${promptText} is required in non-interactive mode.`);
  }
  if (!secret) {
    const rl = readline.createInterface({ input: stdin, output: stderr });
    try {
      return await new Promise((resolve) => rl.question(promptText, (ans) => resolve(ans.trim())));
    } finally {
      rl.close();
    }
  }
  return new Promise((resolve, reject) => {
    stderr.write(promptText);
    const wasRaw = Boolean(stdin.isRaw);
    if (typeof stdin.setRawMode === 'function') stdin.setRawMode(true);
    stdin.resume();
    let value = '';
    const onData = (buf) => {
      const str = buf.toString('utf8');
      for (const ch of str) {
        if (ch === '\r' || ch === '\n') {
          cleanup();
          stderr.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          cleanup();
          stderr.write('\n');
          reject(new Error('Prompt cancelled.'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    };
    const cleanup = () => {
      stdin.off('data', onData);
      if (typeof stdin.setRawMode === 'function') stdin.setRawMode(wasRaw);
      stdin.pause();
    };
    stdin.on('data', onData);
  });
}

function splitCsv(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeIsoDate(raw) {
  if (!raw) return undefined;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid ISO timestamp for --at: "${raw}". Example: 2027-01-15T14:00:00Z`);
  }
  return new Date(parsed).toISOString();
}

async function resolveTextArg(values) {
  if (typeof values.text === 'string' && typeof values['text-file'] === 'string') {
    throw new Error('Pass either --text or --text-file, not both.');
  }
  if (typeof values['text-file'] === 'string') {
    return readFile(values['text-file'], 'utf8');
  }
  if (typeof values.text === 'string') {
    return values.text;
  }
  return null;
}

function parseCommandArgs(args, options) {
  return parseArgs({
    args,
    options,
    allowPositionals: true,
    strict: true,
  });
}

export async function runCli(
  argv,
  {
    env = process.env,
    fetchFn = globalThis.fetch,
    stdout = process.stdout,
    stderr = process.stderr,
    stdin = process.stdin,
  } = {},
) {
  const writeOut = (text) => stdout.write(text);
  const writeJson = (obj) => stdout.write(`${JSON.stringify(obj, null, 2)}\n`);
  const writeErr = (text) => stderr.write(text);

  if (argv.length === 0 || argv[0] === 'help' || argv[0] === '--help' || argv[0] === '-h') {
    writeOut(HELP_TEXT);
    return 0;
  }
  if (argv[0] === '--version' || argv[0] === '-v' || argv[0] === 'version') {
    writeOut(`${CLI_VERSION}\n`);
    return 0;
  }

  const command = argv[0];
  const rest = argv.slice(1);
  const configPath = getConfigPath(env);

  try {
    const storedConfig = await loadConfig(configPath);

    if (command === 'login') {
      const { values } = parseCommandArgs(rest, {
        origin: { type: 'string' },
        'api-key': { type: 'string' },
        email: { type: 'string' },
        password: { type: 'string' },
        'password-stdin': { type: 'boolean' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      });
      if (values.help) {
        writeOut('Usage: castwren login (--api-key <key> | --email <email> [--password <pw> | --password-stdin]) [--origin <url>] [--json]\n');
        return 0;
      }

      const origin = resolveOrigin({ flagOrigin: values.origin, env, storedConfig });
      if (values['api-key']) {
        const apiKey = values['api-key'].trim();
        if (!apiKey) throw new Error('--api-key cannot be empty.');
        const nextConfig = {
          origin,
          apiKey,
          savedAt: new Date().toISOString(),
        };
        await saveConfig(nextConfig, configPath);
        const result = {
          ok: true,
          mode: 'api_key',
          origin,
          configPath,
          keyMasked: maskSecret(apiKey),
        };
        if (values.json) writeJson(result);
        else writeOut(`Saved API key (${result.keyMasked}) for ${origin} to ${configPath} (0600).\n`);
        return 0;
      }

      const email = values.email?.trim() || (await promptLine('Email: ', { stdin, stderr }));
      if (!email || !email.includes('@')) {
        throw new Error('A valid --email is required (or use --api-key <key>).');
      }
      const password = values['password-stdin']
        ? await readStdinText(stdin)
        : values.password ?? (await promptLine('Password: ', { secret: true, stdin, stderr }));
      if (!password) {
        throw new Error('Password cannot be empty.');
      }

      const res = await apiRequest(origin, API_PATHS.authLogin, {
        method: 'POST',
        body: { email, password },
        fetchFn,
      });
      if (!res?.sessionToken) {
        throw new CastwrenApiError('Server login response did not include a session token.', {
          code: 'INVALID_LOGIN_RESPONSE',
        });
      }

      const nextConfig = {
        origin,
        sessionToken: res.sessionToken,
        userId: res.user?.userId ?? null,
        workspaceId: res.workspaceId ?? res.user?.workspaceId ?? null,
        email: res.user?.email ?? email,
        name: res.user?.name ?? null,
        referralCode: res.referralCode ?? null,
        expiresAt: res.expiresAt ?? null,
        savedAt: new Date().toISOString(),
      };
      await saveConfig(nextConfig, configPath);

      const summary = {
        ok: true,
        mode: 'session',
        origin,
        configPath,
        email: nextConfig.email,
        workspaceId: nextConfig.workspaceId,
        referralCode: nextConfig.referralCode,
        expiresAt: nextConfig.expiresAt,
        sessionMasked: maskSecret(res.sessionToken),
      };
      if (values.json) writeJson(summary);
      else {
        writeOut(
          `Signed in as ${summary.email} (workspace ${summary.workspaceId || '-'}) on ${origin}.\n` +
            `Session saved (${summary.sessionMasked}) to ${configPath} (0600).\n` +
            (summary.referralCode ? `Referral code: ${summary.referralCode}\n` : ''),
        );
      }
      return 0;
    }

    if (command === 'register') {
      const { values } = parseCommandArgs(rest, {
        origin: { type: 'string' },
        email: { type: 'string' },
        password: { type: 'string' },
        'password-stdin': { type: 'boolean' },
        name: { type: 'string' },
        ref: { type: 'string' },
        'utm-source': { type: 'string' },
        'utm-medium': { type: 'string' },
        'utm-campaign': { type: 'string' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      });
      if (values.help) {
        writeOut('Usage: castwren register --email <email> [--password <pw> | --password-stdin] [--name <name>] [--ref <code>] [--utm-source <src>] [--origin <url>] [--json]\n');
        return 0;
      }

      const origin = resolveOrigin({ flagOrigin: values.origin, env, storedConfig });
      const email = values.email?.trim() || (await promptLine('Email: ', { stdin, stderr }));
      if (!email || !email.includes('@')) {
        throw new Error('A valid --email is required.');
      }
      const password = values['password-stdin']
        ? await readStdinText(stdin)
        : values.password ?? (await promptLine('Password (min 8 chars): ', { secret: true, stdin, stderr }));
      if (password.length < 8) {
        throw new Error('Password must be at least 8 characters.');
      }

      const body = { email, password };
      if (values.name?.trim()) body.name = values.name.trim();
      if (values.ref?.trim()) body.refCode = values.ref.trim();
      if (values['utm-source']?.trim()) body.utmSource = values['utm-source'].trim();
      if (values['utm-medium']?.trim()) body.utmMedium = values['utm-medium'].trim();
      if (values['utm-campaign']?.trim()) body.utmCampaign = values['utm-campaign'].trim();

      const res = await apiRequest(origin, API_PATHS.authRegister, {
        method: 'POST',
        body,
        fetchFn,
      });
      if (!res?.sessionToken) {
        throw new CastwrenApiError('Server registration response did not include a session token.', {
          code: 'INVALID_REGISTER_RESPONSE',
        });
      }

      const nextConfig = {
        origin,
        sessionToken: res.sessionToken,
        userId: res.user?.userId ?? null,
        workspaceId: res.workspaceId ?? res.user?.workspaceId ?? null,
        email: res.user?.email ?? email,
        name: res.user?.name ?? values.name?.trim() ?? null,
        referralCode: res.referralCode ?? null,
        expiresAt: res.expiresAt ?? null,
        savedAt: new Date().toISOString(),
      };
      await saveConfig(nextConfig, configPath);

      const summary = {
        ok: true,
        origin,
        configPath,
        email: nextConfig.email,
        workspaceId: nextConfig.workspaceId,
        referralCode: nextConfig.referralCode,
        expiresAt: nextConfig.expiresAt,
        sessionMasked: maskSecret(res.sessionToken),
      };
      if (values.json) writeJson(summary);
      else {
        writeOut(
          `Registered ${summary.email} (workspace ${summary.workspaceId || '-'}) on ${origin}.\n` +
            `Session saved (${summary.sessionMasked}) to ${configPath} (0600).\n` +
            (summary.referralCode ? `Your 25% partner referral code: ${summary.referralCode}\n` : ''),
        );
      }
      return 0;
    }

    if (command === 'channels') {
      const { values } = parseCommandArgs(rest, {
        origin: { type: 'string' },
        'api-key': { type: 'string' },
        region: { type: 'string' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      });
      if (values.help) {
        writeOut('Usage: castwren channels [--region cn|global] [--origin <url>] [--api-key <key>] [--json]\n');
        return 0;
      }

      const regionFilter = values.region ? values.region.trim().toLowerCase() : null;
      if (regionFilter && regionFilter !== 'cn' && regionFilter !== 'global') {
        throw new Error(`Invalid --region "${values.region}". Expected "cn" or "global".`);
      }

      const origin = resolveOrigin({ flagOrigin: values.origin, env, storedConfig });
      const { token } = resolveAuthToken({ flagApiKey: values['api-key'], env, storedConfig });
      const res = await apiRequest(origin, API_PATHS.channels, { token, fetchFn });

      if (values.json) {
        if (regionFilter && Array.isArray(res.channels)) {
          const filtered = res.channels.filter((c) => c.region === regionFilter);
          writeJson({ ...res, total: filtered.length, channels: filtered });
        } else {
          writeJson(res);
        }
      } else {
        writeOut(formatChannels(res, regionFilter));
      }
      return 0;
    }

    if (command === 'preview') {
      const { values } = parseCommandArgs(rest, {
        origin: { type: 'string' },
        'api-key': { type: 'string' },
        channel: { type: 'string' },
        text: { type: 'string' },
        'text-file': { type: 'string' },
        title: { type: 'string' },
        'first-comment': { type: 'string' },
        at: { type: 'string' },
        'x-link-mode': { type: 'string' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      });
      if (values.help) {
        writeOut('Usage: castwren preview --channel <id> --text "..." [--title "..."] [--first-comment "..."] [--at <ISO>] [--x-link-mode auto|route_local_extension|first_comment_cta] [--json]\n');
        return 0;
      }

      const channel = values.channel?.trim();
      if (!channel) {
        throw new Error('--channel is required (e.g. --channel x).');
      }
      const content = (await resolveTextArg(values)) ?? '';
      if (!content) {
        throw new Error('--text "..." or --text-file <path> is required.');
      }

      const xLinkMode = values['x-link-mode']?.trim() || 'auto';
      if (!['auto', 'route_local_extension', 'first_comment_cta'].includes(xLinkMode)) {
        throw new Error(`Invalid --x-link-mode "${xLinkMode}". Use auto, route_local_extension, or first_comment_cta.`);
      }

      const body = { channel, content, xLinkMode };
      if (values.title !== undefined) body.title = values.title;
      if (values['first-comment'] !== undefined) body.firstComment = values['first-comment'];
      if (values.at) body.scheduledAt = normalizeIsoDate(values.at);

      const origin = resolveOrigin({ flagOrigin: values.origin, env, storedConfig });
      const { token } = resolveAuthToken({ flagApiKey: values['api-key'], env, storedConfig });
      const res = await apiRequest(origin, API_PATHS.routingPreview, {
        method: 'POST',
        body,
        token,
        fetchFn,
      });

      if (values.json) writeJson(res);
      else writeOut(formatPreview(res));
      return 0;
    }

    if (command === 'schedule') {
      const { values } = parseCommandArgs(rest, {
        origin: { type: 'string' },
        'api-key': { type: 'string' },
        channels: { type: 'string' },
        text: { type: 'string' },
        'text-file': { type: 'string' },
        title: { type: 'string' },
        at: { type: 'string' },
        'first-comment': { type: 'string' },
        format: { type: 'string' },
        tags: { type: 'string' },
        media: { type: 'string' },
        'x-link-mode': { type: 'string' },
        'require-approval': { type: 'boolean' },
        'idempotency-key': { type: 'string' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      });
      if (values.help) {
        writeOut('Usage: castwren schedule --channels x,linkedin --text "..." [--at <ISO>] [--first-comment "..."] [--title "..."] [--tags a,b] [--format dynamic|article|video|carousel] [--json]\n');
        return 0;
      }

      const channels = splitCsv(values.channels);
      if (channels.length === 0) {
        throw new Error('--channels is required (e.g. --channels x,linkedin).');
      }
      const content = await resolveTextArg(values);
      if (!content || !content.trim()) {
        throw new Error('--text "..." or --text-file <path> is required.');
      }

      const origin = resolveOrigin({ flagOrigin: values.origin, env, storedConfig });
      const { token } = resolveAuthToken({ flagApiKey: values['api-key'], env, storedConfig });
      if (!token) {
        throw new Error('Authentication required to schedule posts. Run "castwren login" or pass --api-key.');
      }

      const contentFormat = values.format?.trim() || 'dynamic';
      if (!['dynamic', 'article', 'video', 'carousel'].includes(contentFormat)) {
        throw new Error(`Invalid --format "${contentFormat}". Use dynamic, article, video, or carousel.`);
      }
      const xLinkMode = values['x-link-mode']?.trim() || 'auto';
      if (!['auto', 'route_local_extension', 'first_comment_cta'].includes(xLinkMode)) {
        throw new Error(`Invalid --x-link-mode "${xLinkMode}". Use auto, route_local_extension, or first_comment_cta.`);
      }

      const body = {
        channels,
        title: values.title ?? '',
        content,
        contentFormat,
        tags: splitCsv(values.tags),
        mediaUrls: splitCsv(values.media),
        xLinkMode,
        requireApproval: Boolean(values['require-approval']),
      };
      if (values['first-comment'] !== undefined) body.firstComment = values['first-comment'];
      if (values.at) body.scheduledAt = normalizeIsoDate(values.at);
      if (values['idempotency-key']?.trim()) body.idempotencyKey = values['idempotency-key'].trim();

      const res = await apiRequest(origin, API_PATHS.jobs, {
        method: 'POST',
        body,
        token,
        fetchFn,
      });

      if (values.json) writeJson(res);
      else writeOut(formatScheduledJobs(res));
      return 0;
    }

    if (command === 'mcp-config') {
      const { values } = parseCommandArgs(rest, {
        origin: { type: 'string' },
        client: { type: 'string' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      });
      if (values.help) {
        writeOut(`Usage: castwren mcp-config [--client ${MCP_CLIENTS.join('|')}] [--origin <url>] [--json]\n`);
        return 0;
      }

      const origin = resolveOrigin({ flagOrigin: values.origin, env, storedConfig });
      const result = generateMcpConfig(values.client || 'all', origin);
      if (values.json) writeJson(result);
      else writeOut(formatMcpConfigOutput(result));
      return 0;
    }

    if (command === 'status') {
      const { values } = parseCommandArgs(rest, {
        origin: { type: 'string' },
        'api-key': { type: 'string' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      });
      if (values.help) {
        writeOut('Usage: castwren status [--origin <url>] [--api-key <key>] [--json]\n');
        return 0;
      }

      const origin = resolveOrigin({ flagOrigin: values.origin, env, storedConfig });
      const { token, source: authSource } = resolveAuthToken({
        flagApiKey: values['api-key'],
        env,
        storedConfig,
      });

      const health = await apiRequest(origin, API_PATHS.health, { fetchFn });
      let credits = null;
      let creditsError = null;
      let referrals = null;
      let referralsError = null;

      if (token) {
        const [creditsRes, referralsRes] = await Promise.allSettled([
          apiRequest(origin, API_PATHS.billingCredits, { token, fetchFn }),
          apiRequest(origin, API_PATHS.referralsMe, { token, fetchFn }),
        ]);
        if (creditsRes.status === 'fulfilled') {
          credits = creditsRes.value?.credits ?? creditsRes.value;
        } else {
          creditsError = creditsRes.reason?.message || String(creditsRes.reason);
        }
        if (referralsRes.status === 'fulfilled') {
          referrals = referralsRes.value;
        } else {
          referralsError = referralsRes.reason?.message || String(referralsRes.reason);
        }
      }

      const payload = {
        ok: Boolean(health?.ok),
        origin,
        health,
        loggedIn: Boolean(token),
        authSource,
        authMasked: token ? maskSecret(token) : null,
        email: storedConfig?.email ?? null,
        credits,
        creditsError,
        referrals,
        referralsError,
      };
      if (values.json) writeJson(payload);
      else {
        writeOut(
          formatStatus({
            origin,
            authSource,
            maskedAuth: payload.authMasked,
            email: payload.email,
            health,
            credits,
            creditsError,
            referrals,
            referralsError,
          }),
        );
      }
      return 0;
    }

    writeErr(`Unknown command "${command}". Run "castwren --help" for usage.\n`);
    return 1;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    writeErr(`Error: ${message}\n`);
    if (err instanceof CastwrenApiError && err.status === 401) {
      writeErr('Tip: run "castwren login" or pass --api-key <key>.\n');
    }
    return 1;
  }
}

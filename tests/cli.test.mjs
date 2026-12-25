import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import { after, before, describe, it } from 'node:test';
import { runCli } from '../src/cli.mjs';
import { DEFAULT_ORIGIN } from '../src/config.mjs';

function makeCapture() {
  let out = '';
  let err = '';
  const stdout = new Writable({
    write(chunk, _enc, cb) {
      out += chunk.toString('utf8');
      cb();
    },
  });
  const stderr = new Writable({
    write(chunk, _enc, cb) {
      err += chunk.toString('utf8');
      cb();
    },
  });
  return {
    stdout,
    stderr,
    getOut: () => out,
    getErr: () => err,
  };
}

function makeStdin(content) {
  return Readable.from([Buffer.from(content, 'utf8')]);
}

const SAMPLE_CHANNELS = [
  { id: 'rednote', displayName: 'Xiaohongshu (RedNote)', region: 'cn', defaultTier: 'channel_b_local_extension', preferNativeSchedule: true },
  { id: 'weixinchannel', displayName: 'WeChat Channels', region: 'cn', defaultTier: 'channel_b_local_extension', preferNativeSchedule: true },
  { id: 'douyin', displayName: 'Douyin', region: 'cn', defaultTier: 'channel_b_local_extension', preferNativeSchedule: true },
  { id: 'bilibili', displayName: 'Bilibili', region: 'cn', defaultTier: 'channel_b_local_extension', preferNativeSchedule: true },
  { id: 'zhihu', displayName: 'Zhihu', region: 'cn', defaultTier: 'channel_b_local_extension', preferNativeSchedule: false },
  { id: 'weibo', displayName: 'Weibo', region: 'cn', defaultTier: 'channel_b_local_extension', preferNativeSchedule: false },
  { id: 'weixin_mp', displayName: 'WeChat Official Account (Certified)', region: 'cn', defaultTier: 'channel_a_cloud_oauth', officialApiAvailable: true },
  { id: 'linkedin', displayName: 'LinkedIn', region: 'global', defaultTier: 'channel_a_cloud_oauth', forceCloudOAuth: true },
  { id: 'youtube', displayName: 'YouTube', region: 'global', defaultTier: 'channel_a_cloud_oauth', preferNativeSchedule: true },
  { id: 'instagram', displayName: 'Instagram', region: 'global', defaultTier: 'channel_a_cloud_oauth' },
  { id: 'facebook', displayName: 'Facebook Pages', region: 'global', defaultTier: 'channel_a_cloud_oauth' },
  { id: 'threads', displayName: 'Threads', region: 'global', defaultTier: 'channel_a_cloud_oauth' },
  { id: 'pinterest', displayName: 'Pinterest', region: 'global', defaultTier: 'channel_a_cloud_oauth' },
  { id: 'tiktok', displayName: 'TikTok', region: 'global', defaultTier: 'channel_a_cloud_oauth' },
  { id: 'x', displayName: 'X', region: 'global', defaultTier: 'channel_a_cloud_oauth', xLinkTaxSensitive: true },
  { id: 'reddit', displayName: 'Reddit', region: 'global', defaultTier: 'channel_b_local_extension' },
  { id: 'substack', displayName: 'Substack', region: 'global', defaultTier: 'channel_b_local_extension' },
  { id: 'bluesky', displayName: 'Bluesky', region: 'global', defaultTier: 'channel_a_cloud_oauth' },
];

describe('castwren CLI', () => {
  const baseUrl = 'https://mock.castwren.local';
  let fetchFn;
  let tempDir;
  let requests;

  before(async () => {
    requests = [];
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'castwren-cli-test-'));

    fetchFn = async (rawUrl, init = {}) => {
      const parsed = new URL(String(rawUrl));
      const method = (init.method || 'GET').toUpperCase();
      const url = `${parsed.pathname}${parsed.search}`;
      const headers = new Headers(init.headers || {});
      const rawBody = typeof init.body === 'string' ? init.body : '';
      let jsonBody = null;
      if (rawBody) {
        try {
          jsonBody = JSON.parse(rawBody);
        } catch {
          jsonBody = null;
        }
      }
      requests.push({
        method,
        origin: parsed.origin,
        url,
        authorization: headers.get('authorization') || null,
        body: jsonBody,
      });

      const send = (status, payload) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: { 'content-type': 'application/json' },
        });

      if (method === 'GET' && url === '/api/v1/health') {
        return send(200, {
          ok: true,
          service: 'castwren',
          brand: 'Castwren',
          version: '0.1.0',
          channelsSupported: 18,
          timestamp: '2026-12-25T20:00:00.000Z',
        });
      }

      if (method === 'POST' && url === '/api/v1/auth/register') {
        return send(201, {
          ok: true,
          user: { userId: 'usr_1', workspaceId: 'ws_1', email: jsonBody.email, name: jsonBody.name || 'Alex' },
          workspaceId: 'ws_1',
          sessionToken: 'cwn_sess_register_super_secret_token_987654',
          referralCode: 'ALEX25',
          expiresAt: '2027-01-24T20:00:00.000Z',
        });
      }

      if (method === 'POST' && url === '/api/v1/auth/login') {
        if (jsonBody.password === 'wrong-pass') {
          return send(401, { ok: false, error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' });
        }
        return send(200, {
          ok: true,
          user: { userId: 'usr_1', workspaceId: 'ws_1', email: jsonBody.email, name: 'Alex' },
          workspaceId: 'ws_1',
          sessionToken: 'cwn_sess_login_super_secret_token_123456',
          referralCode: 'ALEX25',
          expiresAt: '2027-01-24T20:00:00.000Z',
        });
      }

      if (method === 'GET' && url === '/api/v1/channels') {
        return send(200, { ok: true, total: 18, channels: SAMPLE_CHANNELS });
      }

      if (method === 'POST' && url === '/api/v1/routing/preview') {
        const hasUrl = /https?:\/\//.test(jsonBody.content || '');
        const splitMode = jsonBody.xLinkMode === 'first_comment_cta';
        if (jsonBody.channel === 'x' && hasUrl) {
          return send(200, {
            ok: true,
            decision: {
              channel: 'x',
              executionTier: splitMode ? 'channel_a_cloud_oauth' : 'channel_b_local_extension',
              badgeLabel: splitMode
                ? 'Cloud OAuth · First-Comment Split · Saves $0.20'
                : 'Local Companion · Saves $0.20 X URL Tax',
              reason: 'Avoids $0.20/post X URL API fee.',
              linkDetected: true,
              detectedUrls: ['https://example.com/notes'],
              linkHandlingMode: splitMode ? 'first_comment_cta' : 'route_local_extension',
              estimatedTaxSavedUsd: 0.2,
              transformedContent: splitMode ? 'Read our release notes' : jsonBody.content,
              transformedFirstComment: splitMode ? 'Link: https://example.com/notes' : null,
              preferNativeSchedule: false,
              linkedinProtected: false,
              allowBrowserFallback: true,
            },
          });
        }
        return send(200, {
          ok: true,
          decision: {
            channel: jsonBody.channel,
            executionTier: 'channel_a_cloud_oauth',
            badgeLabel: 'Cloud OAuth 24/7',
            reason: 'Official OAuth',
            linkDetected: hasUrl,
            detectedUrls: [],
            linkHandlingMode: 'keep',
            estimatedTaxSavedUsd: 0,
            transformedContent: jsonBody.content,
            transformedFirstComment: jsonBody.firstComment || null,
            preferNativeSchedule: false,
            linkedinProtected: jsonBody.channel === 'linkedin',
            allowBrowserFallback: false,
          },
        });
      }

      if (method === 'POST' && url === '/api/v1/jobs') {
        if (!headers.get('authorization')?.startsWith('Bearer ')) {
          return send(401, { ok: false, error: 'UNAUTHORIZED', message: 'Sign in required.' });
        }
        return send(201, {
          ok: true,
          totalEstimatedTaxSavedUsd: 0.2,
          jobs: jsonBody.channels.map((ch, idx) => ({
            id: `job_${idx + 1}`,
            channel: ch,
            executionTier: ch === 'x' ? 'channel_b_local_extension' : 'channel_a_cloud_oauth',
            status: 'queued',
            scheduledAt: jsonBody.scheduledAt || null,
            firstComment: jsonBody.firstComment || null,
            estimatedTaxSavedUsd: ch === 'x' ? 0.2 : 0,
          })),
        });
      }

      if (method === 'GET' && url === '/api/v1/billing/credits') {
        if (!headers.get('authorization')?.startsWith('Bearer ')) {
          return send(401, { ok: false, error: 'UNAUTHORIZED' });
        }
        return send(200, {
          ok: true,
          workspaceId: 'ws_1',
          planTier: 'growth',
          billingInterval: 'annual',
          subscriptionStatus: 'trialing',
          trialEndsAt: '2027-01-01T20:00:00.000Z',
          monthlyIncludedCredits: 2000,
          balanceCredits: 1850,
          reservedCredits: 50,
          availableCredits: 1800,
        });
      }

      if (method === 'GET' && url === '/api/v1/referrals/me') {
        if (!headers.get('authorization')?.startsWith('Bearer ')) {
          return send(401, { ok: false, error: 'UNAUTHORIZED' });
        }
        return send(200, {
          ok: true,
          code: 'ALEX25',
          referralUrl: 'https://cast.pulseagent.io/?ref=ALEX25',
          commissionRatePercent: 25,
          signups: 12,
          conversions: 4,
          estimatedMonthlyUsd: 89,
          pendingPayoutUsd: 44.5,
        });
      }

      return send(404, { ok: false, error: 'NOT_FOUND' });
    };
  });

  after(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('saves API key with mode 0600 on login --api-key and masks it', async () => {
    const cfgPath = path.join(tempDir, 'apikey', 'config.json');
    const cap = makeCapture();
    const secretKey = 'cwn_live_secret_value_for_testing_9999';
    const code = await runCli(['login', '--api-key', secretKey, '--origin', baseUrl], {
      env: { CASTWREN_CONFIG_PATH: cfgPath },
      fetchFn,
      stdout: cap.stdout,
      stderr: cap.stderr,
    });
    assert.equal(code, 0);
    assert.ok(!cap.getOut().includes(secretKey), 'raw API key must never be printed');
    assert.ok(cap.getOut().includes('cwn_live...9999'));
    const info = await stat(cfgPath);
    assert.equal(info.mode & 0o777, 0o600);
    const saved = JSON.parse(await readFile(cfgPath, 'utf8'));
    assert.equal(saved.apiKey, secretKey);
    assert.equal(saved.origin, baseUrl);
  });

  it('registers via POST /api/v1/auth/register with ref and utmSource', async () => {
    const cfgPath = path.join(tempDir, 'reg', 'config.json');
    const cap = makeCapture();
    const code = await runCli(
      [
        'register',
        '--email',
        'alex@example.com',
        '--password-stdin',
        '--name',
        'Alex',
        '--ref',
        'PARTNER1',
        '--utm-source',
        'cli_test',
      ],
      {
        env: { CASTWREN_CONFIG_PATH: cfgPath, CASTWREN_ORIGIN: baseUrl },
        fetchFn,
        stdin: makeStdin('Str0ngPass!\n'),
        stdout: cap.stdout,
        stderr: cap.stderr,
      },
    );
    assert.equal(code, 0);
    assert.ok(!cap.getOut().includes('Str0ngPass!'));
    assert.ok(!cap.getOut().includes('cwn_sess_register_super_secret_token_987654'));
    assert.ok(cap.getOut().includes('ALEX25'));

    const req = requests.find((r) => r.url === '/api/v1/auth/register');
    assert.ok(req);
    assert.equal(req.origin, baseUrl);
    assert.deepEqual(req.body, {
      email: 'alex@example.com',
      password: 'Str0ngPass!',
      name: 'Alex',
      refCode: 'PARTNER1',
      utmSource: 'cli_test',
    });
    const info = await stat(cfgPath);
    assert.equal(info.mode & 0o777, 0o600);
  });

  it('logs in via email+password and rejects wrong credentials cleanly', async () => {
    const cfgPath = path.join(tempDir, 'login', 'config.json');
    const failCap = makeCapture();
    const failCode = await runCli(
      ['login', '--email', 'alex@example.com', '--password-stdin', '--origin', baseUrl],
      {
        env: { CASTWREN_CONFIG_PATH: cfgPath },
        fetchFn,
        stdin: makeStdin('wrong-pass\n'),
        stdout: failCap.stdout,
        stderr: failCap.stderr,
      },
    );
    assert.equal(failCode, 1);
    assert.ok(failCap.getErr().includes('Invalid email or password.'));

    const okCap = makeCapture();
    const okCode = await runCli(
      ['login', '--email', 'alex@example.com', '--password-stdin', '--origin', baseUrl],
      {
        env: { CASTWREN_CONFIG_PATH: cfgPath },
        fetchFn,
        stdin: makeStdin('CorrectPass!\n'),
        stdout: okCap.stdout,
        stderr: okCap.stderr,
      },
    );
    assert.equal(okCode, 0);
    assert.ok(!okCap.getOut().includes('cwn_sess_login_super_secret_token_123456'));
    const info = await stat(cfgPath);
    assert.equal(info.mode & 0o777, 0o600);
  });

  it('lists all 18 core channels and filters by region', async () => {
    const cfgPath = path.join(tempDir, 'ch', 'config.json');
    const cap = makeCapture();
    const code = await runCli(['channels', '--origin', baseUrl], {
      env: { CASTWREN_CONFIG_PATH: cfgPath },
      fetchFn,
      stdout: cap.stdout,
      stderr: cap.stderr,
    });
    assert.equal(code, 0);
    assert.ok(cap.getOut().includes('China Channels (7):'));
    assert.ok(cap.getOut().includes('Global Channels (11):'));
    assert.ok(cap.getOut().includes('linkedin'));
    assert.ok(cap.getOut().includes('official-only'));

    const cnCap = makeCapture();
    const cnCode = await runCli(['channels', '--region', 'cn', '--json', '--origin', baseUrl], {
      env: { CASTWREN_CONFIG_PATH: cfgPath },
      fetchFn,
      stdout: cnCap.stdout,
      stderr: cnCap.stderr,
    });
    assert.equal(cnCode, 0);
    const parsed = JSON.parse(cnCap.getOut());
    assert.equal(parsed.total, 7);
  });

  it('previews routing and reports $0.20 X link-tax saved', async () => {
    const cfgPath = path.join(tempDir, 'prev', 'config.json');
    const cap = makeCapture();
    const code = await runCli(
      ['preview', '--channel', 'x', '--text', 'Read our release notes https://example.com/notes', '--origin', baseUrl],
      {
        env: { CASTWREN_CONFIG_PATH: cfgPath },
        fetchFn,
        stdout: cap.stdout,
        stderr: cap.stderr,
      },
    );
    assert.equal(code, 0);
    assert.ok(cap.getOut().includes('$0.20'));
    assert.ok(cap.getOut().includes('channel_b_local_extension'));

    const splitCap = makeCapture();
    const splitCode = await runCli(
      [
        'preview',
        '--channel',
        'x',
        '--text',
        'Read our release notes https://example.com/notes',
        '--x-link-mode',
        'first_comment_cta',
        '--origin',
        baseUrl,
      ],
      {
        env: { CASTWREN_CONFIG_PATH: cfgPath },
        fetchFn,
        stdout: splitCap.stdout,
        stderr: splitCap.stderr,
      },
    );
    assert.equal(splitCode, 0);
    assert.ok(splitCap.getOut().includes('first_comment_cta'));
    assert.ok(splitCap.getOut().includes('Link: https://example.com/notes'));
  });

  it('schedules posts across channels with Bearer auth and rejects logged-out calls', async () => {
    const emptyCfg = path.join(tempDir, 'empty', 'config.json');
    const noAuthCap = makeCapture();
    const noAuthCode = await runCli(
      ['schedule', '--channels', 'x,linkedin', '--text', 'Hello world', '--origin', baseUrl],
      {
        env: { CASTWREN_CONFIG_PATH: emptyCfg },
        fetchFn,
        stdout: noAuthCap.stdout,
        stderr: noAuthCap.stderr,
      },
    );
    assert.equal(noAuthCode, 1);
    assert.ok(noAuthCap.getErr().includes('castwren login'));

    const authCfg = path.join(tempDir, 'login', 'config.json');
    const cap = makeCapture();
    const code = await runCli(
      [
        'schedule',
        '--channels',
        'x,linkedin',
        '--text',
        'Big launch https://example.com/notes',
        '--at',
        '2027-01-15T14:00:00Z',
        '--first-comment',
        'Full notes inside',
      ],
      {
        env: { CASTWREN_CONFIG_PATH: authCfg },
        fetchFn,
        stdout: cap.stdout,
        stderr: cap.stderr,
      },
    );
    assert.equal(code, 0);
    assert.ok(cap.getOut().includes('Scheduled 2 jobs (X link-tax saved: $0.20)'));
    assert.ok(cap.getOut().includes('first comment: Full notes inside'));

    const jobReq = requests.find((r) => r.method === 'POST' && r.url === '/api/v1/jobs');
    assert.equal(jobReq.authorization, 'Bearer cwn_sess_login_super_secret_token_123456');
    assert.deepEqual(jobReq.body.channels, ['x', 'linkedin']);
    assert.equal(jobReq.body.content, 'Big launch https://example.com/notes');
    assert.equal(jobReq.body.scheduledAt, '2027-01-15T14:00:00.000Z');
    assert.equal(jobReq.body.firstComment, 'Full notes inside');
  });

  it('prints mcp-config for claude, cursor, codex, windsurf, and all with default origin', async () => {
    const emptyCfg = path.join(tempDir, 'mcp', 'config.json');
    for (const client of ['claude', 'cursor', 'codex', 'windsurf', 'all']) {
      const cap = makeCapture();
      const code = await runCli(['mcp-config', '--client', client, '--json'], {
        env: { CASTWREN_CONFIG_PATH: emptyCfg },
        fetchFn,
        stdout: cap.stdout,
        stderr: cap.stderr,
      });
      assert.equal(code, 0);
      const parsed = JSON.parse(cap.getOut());
      assert.equal(parsed.mcpUrl, `${DEFAULT_ORIGIN}/mcp`);
      if (client === 'all') {
        assert.deepEqual(Object.keys(parsed.configs).sort(), ['claude', 'codex', 'cursor', 'windsurf']);
      } else {
        assert.deepEqual(Object.keys(parsed.configs), [client]);
      }
    }

    const codexCap = makeCapture();
    const codexCode = await runCli(['mcp-config', '--client', 'codex', '--origin', 'https://self.example.com'], {
      env: { CASTWREN_CONFIG_PATH: emptyCfg },
      fetchFn,
      stdout: codexCap.stdout,
      stderr: codexCap.stderr,
    });
    assert.equal(codexCode, 0);
    assert.ok(codexCap.getOut().includes('[mcp_servers.castwren]'));
    assert.ok(codexCap.getOut().includes('url = "https://self.example.com/mcp"'));
  });

  it('shows health when logged out and credits + referrals when logged in', async () => {
    const emptyCfg = path.join(tempDir, 'status-empty', 'config.json');
    const outCap = makeCapture();
    const outCode = await runCli(['status', '--origin', baseUrl], {
      env: { CASTWREN_CONFIG_PATH: emptyCfg },
      fetchFn,
      stdout: outCap.stdout,
      stderr: outCap.stderr,
    });
    assert.equal(outCode, 0);
    assert.ok(outCap.getOut().includes('healthy'));
    assert.ok(outCap.getOut().includes('not signed in'));

    const authCfg = path.join(tempDir, 'login', 'config.json');
    const inCap = makeCapture();
    const inCode = await runCli(['status'], {
      env: { CASTWREN_CONFIG_PATH: authCfg },
      fetchFn,
      stdout: inCap.stdout,
      stderr: inCap.stderr,
    });
    assert.equal(inCode, 0);
    assert.ok(inCap.getOut().includes('1800 / 2000 credits'));
    assert.ok(inCap.getOut().includes('ALEX25'));
    assert.ok(inCap.getOut().includes('25% recurring'));
    assert.ok(inCap.getOut().includes('$89.00'));
    assert.ok(!inCap.getOut().includes('cwn_sess_login_super_secret_token_123456'));
  });

  it('rejects invalid origin protocols and honors --origin over CASTWREN_ORIGIN', async () => {
    const emptyCfg = path.join(tempDir, 'orig', 'config.json');
    const badCap = makeCapture();
    const badCode = await runCli(['mcp-config', '--origin', 'ftp://bad.example.com'], {
      env: { CASTWREN_CONFIG_PATH: emptyCfg },
      fetchFn,
      stdout: badCap.stdout,
      stderr: badCap.stderr,
    });
    assert.equal(badCode, 1);
    assert.ok(badCap.getErr().includes('Unsupported origin protocol'));

    const envCap = makeCapture();
    const envCode = await runCli(['mcp-config', '--client', 'cursor', '--json'], {
      env: { CASTWREN_CONFIG_PATH: emptyCfg, CASTWREN_ORIGIN: 'https://env.example.com/' },
      fetchFn,
      stdout: envCap.stdout,
      stderr: envCap.stderr,
    });
    assert.equal(envCode, 0);
    assert.equal(JSON.parse(envCap.getOut()).mcpUrl, 'https://env.example.com/mcp');

    const flagCap = makeCapture();
    const flagCode = await runCli(['mcp-config', '--client', 'cursor', '--origin', 'https://flag.example.com', '--json'], {
      env: { CASTWREN_CONFIG_PATH: emptyCfg, CASTWREN_ORIGIN: 'https://env.example.com' },
      fetchFn,
      stdout: flagCap.stdout,
      stderr: flagCap.stderr,
    });
    assert.equal(flagCode, 0);
    assert.equal(JSON.parse(flagCap.getOut()).mcpUrl, 'https://flag.example.com/mcp');
  });
});

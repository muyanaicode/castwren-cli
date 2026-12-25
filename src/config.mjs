import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_ORIGIN = 'https://cast.pulseagent.io';

export function getConfigPath(env = process.env) {
  const override = env.CASTWREN_CONFIG_PATH?.trim();
  if (override) return path.resolve(override);
  return path.join(os.homedir(), '.castwren', 'config.json');
}

export function normalizeOrigin(rawOrigin) {
  const trimmed = String(rawOrigin || '').trim();
  if (!trimmed) {
    throw new Error('Origin cannot be empty. Expected an http:// or https:// URL.');
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid origin URL: "${trimmed}". Expected an http:// or https:// URL.`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`Unsupported origin protocol "${parsed.protocol}". Use https:// or http://.`);
  }
  if (parsed.pathname !== '/' && parsed.pathname !== '') {
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  }
  return parsed.origin;
}

export function resolveOrigin({ flagOrigin, env = process.env, storedConfig = {} } = {}) {
  const candidate =
    (typeof flagOrigin === 'string' && flagOrigin.trim()) ||
    env.CASTWREN_ORIGIN?.trim() ||
    (typeof storedConfig?.origin === 'string' && storedConfig.origin.trim()) ||
    DEFAULT_ORIGIN;
  return normalizeOrigin(candidate);
}

export function resolveAuthToken({ flagApiKey, env = process.env, storedConfig = {} } = {}) {
  if (typeof flagApiKey === 'string' && flagApiKey.trim()) {
    return { token: flagApiKey.trim(), source: 'flag' };
  }
  const envKey = env.CASTWREN_API_KEY?.trim();
  if (envKey) {
    return { token: envKey, source: 'env' };
  }
  if (typeof storedConfig?.apiKey === 'string' && storedConfig.apiKey.trim()) {
    return { token: storedConfig.apiKey.trim(), source: 'config:apiKey' };
  }
  if (typeof storedConfig?.sessionToken === 'string' && storedConfig.sessionToken.trim()) {
    return { token: storedConfig.sessionToken.trim(), source: 'config:session' };
  }
  return { token: null, source: 'none' };
}

export function maskSecret(value) {
  const str = String(value || '');
  if (!str) return '(none)';
  if (str.length <= 12) return '****';
  return `${str.slice(0, 8)}...${str.slice(-4)}`;
}

export async function loadConfig(configPath = getConfigPath()) {
  try {
    const raw = await readFile(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return {};
    }
    throw new Error(`Could not read config at ${configPath}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function saveConfig(nextConfig, configPath = getConfigPath()) {
  const dir = path.dirname(configPath);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const tmpPath = `${configPath}.tmp.${process.pid}.${Date.now()}`;
  const content = `${JSON.stringify(nextConfig, null, 2)}\n`;
  await writeFile(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  await chmod(tmpPath, 0o600);
  await rename(tmpPath, configPath);
  await chmod(configPath, 0o600);
  return configPath;
}

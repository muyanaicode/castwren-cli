export class CastwrenApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', details = undefined } = {}) {
    super(message);
    this.name = 'CastwrenApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const API_PATHS = Object.freeze({
  health: '/api/v1/health',
  channels: '/api/v1/channels',
  authLogin: '/api/v1/auth/login',
  authRegister: '/api/v1/auth/register',
  routingPreview: '/api/v1/routing/preview',
  jobs: '/api/v1/jobs',
  billingCredits: '/api/v1/billing/credits',
  referralsMe: '/api/v1/referrals/me',
});

export async function apiRequest(
  origin,
  routePath,
  { method = 'GET', body, token, fetchFn = globalThis.fetch, timeoutMs = 20_000 } = {},
) {
  if (typeof fetchFn !== 'function') {
    throw new CastwrenApiError('Fetch API is unavailable. Please use Node.js 20 or newer.', {
      code: 'RUNTIME_UNSUPPORTED',
    });
  }

  const url = `${origin.replace(/\/+$/, '')}${routePath}`;
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'castwren-cli/0.1.0',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const init = {
    method,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetchFn(url, init);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new CastwrenApiError(`Network request to ${origin} failed: ${msg}`, {
      code: 'NETWORK_ERROR',
    });
  }

  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const code =
      (parsed && typeof parsed.error === 'string' && parsed.error) || `HTTP_${response.status}`;
    const defaultMsg =
      response.status === 401
        ? 'Authentication required or expired. Run "castwren login" or pass --api-key.'
        : response.status === 402
          ? 'Insufficient AI credits. Check "castwren status" or upgrade your plan.'
          : `Request failed with status ${response.status}.`;
    const message =
      (parsed && typeof parsed.message === 'string' && parsed.message) || defaultMsg;
    throw new CastwrenApiError(message, {
      status: response.status,
      code,
      details: parsed && parsed.details ? parsed.details : undefined,
    });
  }

  return parsed ?? {};
}

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

import { requireAdmin } from '../_lib/appwrite.js';

const BASE_URL = 'https://surepluglogs.com/api/v1';

function safeProviderError(payload: unknown, status: number) {
  const code = typeof payload === 'string'
    ? payload.trim()
    : typeof payload === 'object' && payload !== null && 'error' in payload
      ? String((payload as { error?: unknown }).error)
      : typeof payload === 'object' && payload !== null && 'message' in payload
        ? String((payload as { message?: unknown }).message)
        : '';
  const allowed = new Set(['BAD_KEY', 'NO_NUMBERS', 'NO_BALANCE', 'NO_ACTIVATION']);
  return {
    error: allowed.has(code) ? code : 'PROVIDER_REQUEST_FAILED',
    providerHttpStatus: status,
  };
}

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');

  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    await requireAdmin(request);
  } catch {
    response.status(403).json({ error: 'Administrator access is required.' });
    return;
  }

  const apiKey = process.env.SUREPLUGLOGS_API_KEY?.trim();
  if (!apiKey) {
    response.status(503).json({ error: 'Surepluglogs provider is not configured.' });
    return;
  }

  let incoming: URL;
  try {
    incoming = new URL(request.url, 'https://logifyx.vercel.app');
  } catch {
    response.status(400).json({ error: 'Invalid provider request URL.' });
    return;
  }
  const action = incoming.pathname.split('/').filter(Boolean).pop() ?? '';
  // Admin-only read operations. Purchase/status mutation endpoints are deliberately
  // excluded until supplier response samples and customer-wallet safeguards are verified.
  const allowedActions = new Set(['accounts', 'balance', 'countries', 'services']);
  if (!allowedActions.has(action)) {
    response.status(404).json({ error: 'Unknown provider action.' });
    return;
  }

  const upstream = new URL(`${BASE_URL}/${action}`);
  upstream.searchParams.set('api_key', apiKey);

  if (action === 'services') {
    const country = incoming.searchParams.get('country')?.trim() ?? '';
    if (country && !/^[a-zA-Z0-9_-]{1,40}$/.test(country)) {
      response.status(400).json({ error: 'A valid country ID is required.' });
      return;
    }
    // SurePlugLogs documents country as optional; omit it to request the full catalogue.
    if (country) upstream.searchParams.set('country', country);
  }

  try {
    const result = await fetch(upstream, {
      method: 'GET',
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    const declaredLength = Number(result.headers.get('content-length') || 0);
    if (declaredLength > 256 * 1024) {
      response.status(502).json({ error: 'Provider response exceeded the allowed size.' });
      return;
    }
    const raw = await result.text();
    if (new TextEncoder().encode(raw).byteLength > 256 * 1024) {
      response.status(502).json({ error: 'Provider response exceeded the allowed size.' });
      return;
    }
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      const token = raw.trim();
      if (/^(BAD_KEY|NO_NUMBERS|NO_BALANCE|NO_ACTIVATION)$/.test(token)) {
        response.status(result.ok ? 200 : 400).json(result.ok ? { result: token } : safeProviderError(token, result.status));
        return;
      }
      // Some balance providers return a bare numeric amount rather than JSON object.
      if (action === 'balance' && /^\\d+(?:\\.\\d+)?$/.test(token)) {
        payload = { balance: Number(token), currency: 'NGN' };
      } else {
        response.status(502).json({ error: 'Provider returned an invalid response.' });
        return;
      }
    }

    if (!result.ok) {
      response.status(result.status >= 500 ? 502 : 400).json(safeProviderError(payload, result.status));
      return;
    }

    if (action === 'balance') {
      const findBalance = (value: any, depth = 0): number | null => {
        if (depth > 5 || value == null) return null;
        if (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))) {
          const amount = Number(value);
          return Number.isFinite(amount) && amount >= 0 ? amount : null;
        }
        if (typeof value !== 'object') return null;
        for (const key of ['balance', 'wallet_balance', 'walletBalance', 'available_balance', 'availableBalance', 'amount', 'funds', 'credit']) {
          if (value[key] !== undefined && value[key] !== null && value[key] !== '') {
            const amount = Number(value[key]);
            if (Number.isFinite(amount) && amount >= 0) return amount;
          }
        }
        for (const key of ['data', 'result', 'wallet', 'user']) {
          const found = findBalance(value[key], depth + 1);
          if (found !== null) return found;
        }
        return null;
      };
      const balance = findBalance(payload);
      if (balance === null) {
        response.status(502).json({ error: 'SurePlugLogs balance response did not contain a numeric balance.' });
        return;
      }
      const currency = typeof payload === 'object' && payload !== null
        ? String((payload as any).currency || (payload as any).currency_code || 'NGN').toUpperCase()
        : 'NGN';
      response.status(200).json({ success: true, balance, currency, fetchedAt: new Date().toISOString() });
      return;
    }

    response.status(200).json(payload);
  } catch {
    // Never log the upstream URL: it contains the provider API key.
    response.status(502).json({ error: 'Could not reach Surepluglogs. Please try again.' });
  }
}

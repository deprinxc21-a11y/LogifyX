type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

import { requireAdmin } from '../_lib/appwrite.js';

const BASE_URL = 'https://surepluglogs.com/api/v1';

function trace(stage: string, details: Record<string, unknown> = {}) {
  // Never include credentials, request headers, query strings, or raw provider payloads.
  console.info('[SurePlugLogs balance diagnostic]', JSON.stringify({ stage, ...details }));
}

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
  const requestId = crypto.randomUUID();
  let diagnosticStage = 'request_received';
  trace(diagnosticStage, { requestId, method: request.method });

  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    await requireAdmin(request);
    diagnosticStage = 'admin_authenticated';
    trace(diagnosticStage, { requestId });
  } catch {
    trace('admin_auth_failed', { requestId });
    response.status(403).json({ error: 'Administrator access is required.', code: 'ADMIN_AUTH_FAILED', requestId });
    return;
  }

  const apiKey = process.env.SUREPLUGLOGS_API_KEY?.trim();
  trace('provider_key_check', { requestId, configured: Boolean(apiKey) });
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

  diagnosticStage = 'provider_request_prepared';
  trace(diagnosticStage, { requestId, action });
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
    diagnosticStage = 'provider_response_received';
    trace(diagnosticStage, { requestId, action, httpStatus: result.status, ok: result.ok, contentType: result.headers.get('content-type') || 'unknown' });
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
      if (action === 'balance') {
        const match = token.match(/^ACCESS_BALANCE\\s*:\\s*([0-9]+(?:\\.[0-9]+)?)$/i);
        if (result.ok && match) {
          const amount = Number(match[1]);
          if (Number.isFinite(amount) && amount >= 0) {
            trace('balance_parse_succeeded', { requestId, responseType: 'provider_balance_token', currencyVerified: false });
            response.status(200).json({ success: true, balance: amount, currency: null, currencyVerified: false, fetchedAt: new Date().toISOString(), requestId });
            return;
          }
        }
      }
      if (/^(BAD_KEY|NO_NUMBERS|NO_BALANCE|NO_ACTIVATION)$/.test(token)) {
        response.status(result.ok ? 200 : 400).json(result.ok ? { result: token } : safeProviderError(token, result.status));
        return;
      }
      {
        const contentType = result.headers.get('content-type') || '';
        if (/text\/html/i.test(contentType) || /^\s*<!doctype html|^\s*<html/i.test(token)) {
          const titleMatch = token.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          const safeTitle = titleMatch
            ? titleMatch[1].replace(/<[^>]*>/g, ' ').replace(/[^a-zA-Z0-9 ._-]/g, '').trim().slice(0, 100)
            : 'untitled';
          let responsePath = 'unknown';
          try {
            const finalUrl = new URL(result.url);
            responsePath = finalUrl.origin + finalUrl.pathname;
          } catch { /* keep sanitized fallback */ }
          const bodyBytes = new TextEncoder().encode(token).byteLength;
          // Tiny HTML bodies can reveal provider routing/auth errors. Log only a
          // short sanitized preview; never log credentials or a full payload.
          const preview = bodyBytes <= 200
            ? token
                .replaceAll(apiKey, '[REDACTED_KEY]')
                .replace(/([?&](?:api_key|token|key|secret|password)=)[^&\s"'<>]*/gi, '$1[REDACTED]')
                .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
                .replace(/\+?\d[\d ()-]{7,}\d/g, '[REDACTED_PHONE]')
                .replace(/[^\x20-\x7E]/g, '?')
                .replace(/\s+/g, ' ')
                .slice(0, 100)
            : undefined;
          trace('provider_returned_html', {
            requestId,
            action,
            redirected: result.redirected,
            finalResponsePath: responsePath,
            contentType,
            bodyBytes,
            pageTitle: safeTitle,
            ...(preview ? { safeBodyPreview: preview } : {}),
          });
          response.status(502).json({
            error: 'SurePlugLogs returned a webpage instead of API data. The API host or route needs provider verification.',
            code: 'PROVIDER_RETURNED_HTML',
            requestId,
          });
          return;
        }
        trace('provider_invalid_response', { requestId, action, contentType, bodyBytes: new TextEncoder().encode(token).byteLength });
        response.status(502).json({ error: 'Provider returned an invalid response.', code: 'PROVIDER_INVALID_RESPONSE', requestId });
        return;
      }
    }

    if (!result.ok) {
      trace('provider_rejected_request', { requestId, action, httpStatus: result.status, responseType: typeof payload, responseKeys: payload && typeof payload === 'object' ? Object.keys(payload as object).slice(0, 20) : [] });
      response.status(result.status >= 500 ? 502 : 400).json({ ...safeProviderError(payload, result.status), code: 'PROVIDER_REJECTED', requestId });
      return;
    }

    if (action === 'balance') {
      const findBalance = (value: any, depth = 0): { amount: number; currency: string } | null => {
        if (depth > 5 || value == null || typeof value !== 'object') return null;
        const currency = typeof value.currency === 'string' ? value.currency.trim().toUpperCase()
          : typeof value.currency_code === 'string' ? value.currency_code.trim().toUpperCase() : '';
        for (const key of ['balance', 'wallet_balance', 'walletBalance', 'available_balance', 'availableBalance']) {
          const rawAmount = value[key];
          const amount = typeof rawAmount === 'number' ? rawAmount
            : typeof rawAmount === 'string' && rawAmount.trim() !== '' ? Number(rawAmount) : NaN;
          if (Number.isFinite(amount) && amount >= 0 && currency) return { amount, currency };
        }
        for (const key of ['data', 'result', 'wallet']) {
          const found = findBalance(value[key], depth + 1);
          if (found) return found;
        }
        return null;
      };
      const parsedBalance = findBalance(payload);
      trace(parsedBalance === null ? 'balance_parse_failed' : 'balance_parse_succeeded', { requestId, responseType: typeof payload, responseKeys: payload && typeof payload === 'object' ? Object.keys(payload as object).slice(0, 20) : [], numericBalanceFound: parsedBalance !== null });
      if (!parsedBalance) {
        response.status(502).json({ error: 'SurePlugLogs balance or currency could not be verified from the provider response.', code: 'BALANCE_SCHEMA_UNVERIFIED', requestId });
        return;
      }
      const balance = parsedBalance.amount;
      const currency = parsedBalance.currency;
      response.status(200).json({ success: true, balance, currency, fetchedAt: new Date().toISOString(), requestId });
      return;
    }

    if (action === 'accounts') {
      // Return schema metadata only. Account values, credentials and personal data
      // never leave the server during this read-only inspection.
      const inspectShape = (value: unknown, depth = 0): unknown => {
        if (depth >= 5) return { type: 'nested value' };
        if (Array.isArray(value)) return {
          type: 'array',
          length: value.length,
          itemShape: value.length ? inspectShape(value[0], depth + 1) : null,
        };
        if (value !== null && typeof value === 'object') {
          const entries = Object.entries(value as Record<string, unknown>).slice(0, 40);
          return {
            type: 'object',
            fields: Object.fromEntries(entries.map(([key, item]) => [key, inspectShape(item, depth + 1)])),
            ...(Object.keys(value as object).length > 40 ? { truncatedFields: Object.keys(value as object).length - 40 } : {}),
          };
        }
        return { type: value === null ? 'null' : typeof value };
      };
      response.status(200).json({ inspection: inspectShape(payload), valuesWithheld: true, catalogueVerified: false });
      return;
    }

    response.status(200).json(payload);
  } catch (error) {
    // Never log the upstream URL: it contains the provider API key.
    trace('provider_request_exception', { requestId, stage: diagnosticStage, errorName: error instanceof Error ? error.name : 'UnknownError' });
    response.status(502).json({ error: 'Could not reach Surepluglogs. Please try again.', code: 'PROVIDER_CONNECTION_FAILED', requestId });
  }
}

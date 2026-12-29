import { requireAdmin } from '../_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

const BASE_URL = 'https://surepluglogs.com/api/v1';
function redactProviderSecrets(value: unknown, apiKey: string): unknown {
  if (typeof value === 'string') return apiKey ? value.split(apiKey).join('[REDACTED]') : value;
  if (Array.isArray(value)) return value.map(item => redactProviderSecrets(item, apiKey));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      key,
      /^(?:api[_-]?key|access[_-]?token|secret|password|authorization)$/i.test(key)
        ? '[REDACTED]'
        : redactProviderSecrets(item, apiKey),
    ]));
  }
  return value;
}


/**
 * Separate, read-only digital-account catalogue probe.
 * Deliberately reuses the existing SurePlugLogs key while leaving the legacy
 * SMS handler and its api_key request contract untouched.
 */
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
    response.status(503).json({ error: 'SurePlugLogs provider is not configured.' });
    return;
  }

  const incoming = new URL(request.url, 'https://www.logifyx.xyz');
  const upstream = new URL(`${BASE_URL}/accounts/products`);
  // The provider's digital-account API documents "key"; the legacy SMS
  // integration continues using its existing "api_key" parameter.
  upstream.searchParams.set('key', apiKey);

  const search = incoming.searchParams.get('search')?.trim();
  const category = incoming.searchParams.get('category')?.trim();
  if (search) upstream.searchParams.set('search', search.slice(0, 100));
  if (category) upstream.searchParams.set('category', category.slice(0, 80));

  try {
    const result = await fetch(upstream, {
      method: 'GET',
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const raw = await result.text();
    if (new TextEncoder().encode(raw).byteLength > 512 * 1024) {
      response.status(502).json({ error: 'SurePlugLogs catalogue response exceeded the allowed size.' });
      return;
    }
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      response.status(502).json({
        error: 'SurePlugLogs returned a non-JSON catalogue response.',
        providerHttpStatus: result.status,
      });
      return;
    }
    if (!result.ok) {
      response.status(result.status >= 400 && result.status < 500 ? result.status : 502).json({
        error: 'SurePlugLogs catalogue request failed.',
        providerHttpStatus: result.status,
      });
      return;
    }
    response.status(200).json({ success: true, fetchedAt: new Date().toISOString(), provider: 'surepluglogs', catalogue: redactProviderSecrets(payload, apiKey) });
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error && error.name === 'TimeoutError'
        ? 'SurePlugLogs catalogue request timed out.'
        : 'Could not reach SurePlugLogs catalogue.',
    });
  }
}

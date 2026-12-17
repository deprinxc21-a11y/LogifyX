type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

const BASE_URL = 'https://surepluglogs.com/api/v1';
const MAX_RESPONSE_BYTES = 256 * 1024;
const ERROR_TOKENS = new Set(['BAD_KEY', 'NO_NUMBERS', 'NO_BALANCE', 'NO_ACTIVATION']);

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
  response.setHeader?.('Vary', 'Accept');

  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const incoming = new URL(request.url, 'https://logifyx.vercel.app');
  const action = incoming.searchParams.get('action') || '';
  if (action !== 'countries' && action !== 'services') {
    response.status(400).json({ error: 'Choose a supported catalogue action.' });
    return;
  }

  const country = incoming.searchParams.get('country')?.trim() || '';
  if (action === 'services' && (!country || !/^[a-zA-Z0-9_-]{1,80}$/.test(country))) {
    response.status(400).json({ error: 'A valid country selection is required.' });
    return;
  }

  const apiKey = process.env.SUREPLUGLOGS_API_KEY?.trim();
  if (!apiKey) {
    response.status(503).json({ error: 'Number catalogue is not configured.' });
    return;
  }

  const upstreamUrl = new URL(BASE_URL + '/' + action);
  upstreamUrl.searchParams.set('api_key', apiKey);
  if (action === 'services') upstreamUrl.searchParams.set('country', country);

  try {
    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });

    const declaredLength = Number(upstream.headers.get('content-length') || 0);
    if (declaredLength > MAX_RESPONSE_BYTES) {
      response.status(502).json({ error: 'Catalogue response exceeded the allowed size.' });
      return;
    }

    const raw = await upstream.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_RESPONSE_BYTES) {
      response.status(502).json({ error: 'Catalogue response exceeded the allowed size.' });
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      const token = raw.trim();
      if (ERROR_TOKENS.has(token)) {
        response.status(token === 'BAD_KEY' ? 502 : 200).json({ error: token, data: [] });
        return;
      }
      response.status(502).json({ error: 'The number catalogue returned an unreadable response.' });
      return;
    }

    if (!upstream.ok) {
      const token = typeof payload === 'string'
        ? payload.trim()
        : typeof payload === 'object' && payload !== null && 'error' in payload
          ? String((payload as { error?: unknown }).error)
          : 'PROVIDER_REQUEST_FAILED';
      response.status(upstream.status >= 500 ? 502 : 200).json({
        error: ERROR_TOKENS.has(token) ? token : 'PROVIDER_REQUEST_FAILED',
        data: [],
      });
      return;
    }

    response.status(200).json(payload);
  } catch {
    // Never log upstreamUrl: it contains the supplier API key.
    response.status(502).json({ error: 'The number catalogue is temporarily unavailable.' });
  }
}

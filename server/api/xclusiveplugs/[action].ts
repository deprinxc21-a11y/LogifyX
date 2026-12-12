import { requireAdmin } from '../_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

const BASE_URL = 'https://www.xclusiveplugs.com/api/v1';
const ACTIONS: Record<string, { path: string; query?: string }> = {
  wallet: { path: '/wallet' },
  'sms-countries': { path: '/numbers/countries' },
  'sms-services': { path: '/numbers/services', query: 'country_id' },
  'smm-categories': { path: '/boost/categories' },
  'smm-services': { path: '/boost/services', query: 'category' },
};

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

  const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if (!apiKey) {
    response.status(503).json({ error: 'XclusivePlugs provider is not configured.' });
    return;
  }

  const incoming = new URL(request.url);
  const action = incoming.pathname.split('/').filter(Boolean).pop() ?? '';
  const config = ACTIONS[action];
  if (!config) {
    response.status(404).json({ error: 'Unknown XclusivePlugs action.' });
    return;
  }

  const upstream = new URL(BASE_URL + config.path);
  if (config.query) {
    const value = incoming.searchParams.get(config.query)?.trim() ?? '';
    if (!value || value.length > 100 || /[\r\n]/.test(value)) {
      response.status(400).json({ error: 'A valid catalogue filter is required.' });
      return;
    }
    upstream.searchParams.set(config.query, value);
  }

  try {
    const result = await fetch(upstream, {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const raw = await result.text();
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch {
      response.status(502).json({ error: 'XclusivePlugs returned an invalid response.' });
      return;
    }
    if (!result.ok) {
      response.status(result.status === 401 ? 502 : result.status >= 500 ? 502 : 400).json({
        error: result.status === 401
          ? 'XclusivePlugs rejected the API key. Check the Vercel secret.'
          : 'XclusivePlugs request failed.',
        providerHttpStatus: result.status,
      });
      return;
    }
    response.status(200).json(payload);
  } catch {
    response.status(502).json({ error: 'Could not reach XclusivePlugs. Please try again.' });
  }
}

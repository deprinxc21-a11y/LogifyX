import { requireAdmin } from '../_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

const BASE_URL = 'https://www.xclusiveplugs.com/api/v1';
const ALLOWED_ACTIONS = new Set(['wallet', 'sms-countries', 'sms-services', 'smm-categories', 'smm-services', 'logs-parent-categories', 'logs-categories', 'logs-category']);

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');
  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  const url = new URL(request.url);
  const publicCatalogue = ['logs-parent-categories', 'logs-categories', 'logs-category', 'sms-countries', 'sms-services', 'smm-categories', 'smm-services'].includes(url.pathname.split('/').filter(Boolean).at(-1) || '');
  if (!publicCatalogue) {
    try {
      await requireAdmin(request);
    } catch {
      response.status(403).json({ error: 'Administrator access is required.' });
      return;
    }
  }
  const action = url.pathname.split('/').filter(Boolean).at(-1) || '';
  if (!ALLOWED_ACTIONS.has(action)) {
    response.status(404).json({ error: 'XclusivePlugs action not found.' });
    return;
  }
  if (action === 'sms-services' && !url.searchParams.get('country_id')) {
    response.status(400).json({ error: 'A country_id is required.' });
    return;
  }
  if (action === 'logs-category' && !/^\d+$/.test(url.searchParams.get('id') || '')) {
    response.status(400).json({ error: 'A valid category id is required.' });
    return;
  }

  const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if (!apiKey) {
    response.status(503).json({ error: 'XclusivePlugs provider is not configured.' });
    return;
  }

  const paths: Record<string, string> = {
    wallet: '/wallet',
    'sms-countries': '/numbers/countries',
    'sms-services': '/numbers/services',
    'smm-categories': '/boost/categories',
    'smm-services': '/boost/services',
    'logs-parent-categories': '/logs/parent-categories',
    'logs-categories': '/logs/categories',
    'logs-category': '/logs/categories/' + (url.searchParams.get('id') || ''),
  };
  const upstreamUrl = new URL(BASE_URL + paths[action]);
  if (action === 'sms-countries' || action === 'sms-services') upstreamUrl.searchParams.set('server_id', url.searchParams.get('server_id') || '1');
  if (action === 'sms-services') upstreamUrl.searchParams.set('country_id', url.searchParams.get('country_id')!);
  if (action === 'logs-categories') {
    upstreamUrl.searchParams.set('per_page', '100');
    if (url.searchParams.has('parent_category_id')) upstreamUrl.searchParams.set('parent_category_id', url.searchParams.get('parent_category_id')!);
  }
  if (action === 'smm-services') {
    // The supplier's live SMM catalogue validates server_id even though older docs omit it.
    upstreamUrl.searchParams.set('server_id', url.searchParams.get('server_id') || '1');
    if (url.searchParams.has('category')) upstreamUrl.searchParams.set('category', url.searchParams.get('category')!);
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const raw = await upstream.text();
    let payload: any;
    try {
      payload = JSON.parse(raw);
    } catch {
      response.status(502).json({ error: 'XclusivePlugs returned an invalid response.' });
      return;
    }
    if (!upstream.ok || payload?.success === false) {
      const providerMessage = typeof payload?.message === 'string' ? payload.message
        : typeof payload?.error === 'string' ? payload.error
        : 'The supplier rejected this catalogue request.';
      response.status(502).json({
        error: providerMessage.slice(0, 240),
        providerStatus: upstream.status,
        ...(typeof payload?.code === 'string' ? { providerCode: payload.code } : {}),
      });
      return;
    }
    response.status(200).json(payload);
  } catch {
    response.status(502).json({ error: 'Could not reach XclusivePlugs. Please try again.' });
  }
}

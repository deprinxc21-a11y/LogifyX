import { getRecord, requireAdmin, TABLES } from '../_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

const BASE_URL = 'https://api.xclusiveplugs.com/api/v1';
const ALLOWED_ACTIONS = new Set(['wallet', 'sms-countries', 'sms-services', 'smm-categories', 'smm-services', 'logs-parent-categories', 'logs-categories', 'logs-category']);

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');
  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  const url = new URL(request.url);
  const action = url.pathname.split('/').filter(Boolean).at(-1) || '';
  const publicCatalogue = ['logs-parent-categories', 'logs-categories', 'logs-category', 'sms-countries', 'sms-services', 'smm-categories', 'smm-services'].includes(action);
  if (!publicCatalogue) {
    try {
      await requireAdmin(request);
    } catch {
      response.status(403).json({ error: 'Administrator access is required.' });
      return;
    }
  }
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
    response.status(503).json({ code: action.startsWith('sms-') ? 'SMS_CATALOGUE_UNAVAILABLE' : action.startsWith('smm-') ? 'BOOST_CATALOGUE_UNAVAILABLE' : 'XCLUSIVEPLUGS_UNAVAILABLE', error: action.startsWith('sms-') ? 'The SMS catalogue is temporarily unavailable. Please retry shortly.' : action.startsWith('smm-') ? 'The Boost catalogue is temporarily unavailable. Please retry shortly.' : 'This service is temporarily unavailable. Please try again later.' });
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

  // XclusivePlugs SMS catalogues are server-specific. Forward the selected
  // LogifyX server ID for both countries and services; Server 2 is enabled
  // through the documented server_id=2 catalogue contract.
  if (action === 'sms-countries' || action === 'sms-services') {
    const serverId = url.searchParams.get('server_id') || '1';
    if (serverId === '2' && process.env.XCLUSIVEPLUGS_SERVER_2_ENABLED !== 'true') {
      response.status(503).json({ code: 'SERVER_2_NOT_READY', error: 'Server 2 is still undergoing verification. Please use Server 1.' });
      return;
    }
    if (!/^[1-9]\d{0,3}$/.test(serverId)) {
      response.status(400).json({ error: 'Invalid SMS server selection.' });
      return;
    }
    if (serverId !== '1') upstreamUrl.searchParams.set('server_id', serverId);
  }
  if (action === 'sms-services') upstreamUrl.searchParams.set('country_id', url.searchParams.get('country_id')!);
  if (action === 'logs-categories') {
    // XclusivePlugs documents all=1 as the complete active catalogue response.
    upstreamUrl.searchParams.set('all', '1');
    if (url.searchParams.has('parent_category_id')) upstreamUrl.searchParams.set('parent_category_id', url.searchParams.get('parent_category_id')!);
  }
  // Boosting endpoints do not accept the SMS server_id parameter.
  // Keep the supplier request aligned with GET /boost/services in its API contract.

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
      response.status(502).json({ code: action.startsWith('sms-') ? 'SMS_CATALOGUE_INVALID_RESPONSE' : action.startsWith('smm-') ? 'BOOST_CATALOGUE_INVALID_RESPONSE' : 'XCLUSIVEPLUGS_INVALID_RESPONSE', error: action.startsWith('sms-') ? 'The SMS provider returned an unreadable catalogue response. Please retry shortly.' : action.startsWith('smm-') ? 'The Boost provider returned an unreadable catalogue response. Please retry shortly.' : 'XclusivePlugs returned an invalid response.' });
      return;
    }
    if (!upstream.ok || payload?.success === false) {
      const providerCode=String(payload?.code||payload?.error_code||'UPSTREAM_REJECTED').slice(0,80);
      const smsAction = action.startsWith('sms-');
      const boostAction = action.startsWith('smm-');
      const label = smsAction ? 'SMS' : boostAction ? 'Boost' : 'XclusivePlugs';
      const code = smsAction ? 'SMS_CATALOGUE_UPSTREAM_ERROR' : boostAction ? 'BOOST_CATALOGUE_UPSTREAM_ERROR' : 'XCLUSIVEPLUGS_UPSTREAM_ERROR';
      console.error(`[LogifyX ${label} catalogue upstream rejected]`,{action,httpStatus:upstream.status,providerCode,providerMessage:String(payload?.message||payload?.error||'').slice(0,240)});
      response.status(502).json({code,providerCode,providerStatus:upstream.status,error:`${label} catalogue request failed at supplier (HTTP ${upstream.status}, ${providerCode}).`});
      return;
    }
    const catalogueRows = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.data?.data) ? payload.data.data : null;
    if ((action === 'sms-services' || action === 'smm-services') && catalogueRows) {
      const settingId = action === 'sms-services' ? 'pc_margin_numbers' : 'pc_margin_boost';
      const expectedScope = action === 'sms-services' ? 'numbers_margin' : 'boost_margin';
      const setting = await getRecord<any>(TABLES.providerOrders, settingId).catch(() => null);
      const marginPercent = setting?.scope === expectedScope && Number.isFinite(Number(setting.marginPercent))
        ? Number(setting.marginPercent) : 35;
      const pricedRows = action === 'sms-services'
        ? catalogueRows.map((row: any) => {
            const supplierPrice = Number(row.price);
            const valid = Number.isFinite(supplierPrice) && supplierPrice > 0 && String(row.currency || 'NGN').toUpperCase() === 'NGN';
            return { ...row, customer_price: valid ? Math.ceil(supplierPrice * (1 + marginPercent / 100)) : null, customer_currency: 'NGN' };
          })
        : catalogueRows.map((row: any) => {
            const supplierRate = Number(row.rate_per_1000 ?? row.rate ?? row.price_per_1000);
            const valid = Number.isFinite(supplierRate) && supplierRate > 0 && String(row.currency || 'NGN').toUpperCase() === 'NGN';
            return { ...row, customer_rate_per_1000: valid ? Number((supplierRate * (1 + marginPercent / 100)).toFixed(2)) : null, customer_margin_percent: marginPercent, customer_currency: 'NGN' };
          });
      if (Array.isArray(payload?.data)) payload.data = pricedRows;
      else payload.data.data = pricedRows;
    }
    response.status(200).json(payload);
  } catch (error) {
    const smsAction = action.startsWith('sms-');
    const boostAction = action.startsWith('smm-');
    const label = smsAction ? 'SMS' : boostAction ? 'Boost' : 'XclusivePlugs';
    const code = smsAction ? 'SMS_CATALOGUE_NETWORK_ERROR' : boostAction ? 'BOOST_CATALOGUE_NETWORK_ERROR' : 'XCLUSIVEPLUGS_NETWORK_ERROR';
    console.error(`[LogifyX ${label} catalogue network failure]`,{action,errorName:error instanceof Error?error.name:'UnknownError',message:(error instanceof Error?error.message:'Unknown error').slice(0,240)});
    response.status(502).json({code,error:`The ${label} catalogue could not reach the supplier. Please try again shortly.`});
  }
}

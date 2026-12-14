import { requireAdmin } from '../_lib/appwrite.js';

type VercelResponse = {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

/** Admin-only lookup. Provider status queries can sync order state and trigger supplier notifications. */
export default async function esimtradeOrderStatus(request: Request, response: VercelResponse) {
  response.setHeader('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader('Pragma', 'no-cache');
  response.setHeader('Vary', 'Authorization');
  try {
    await requireAdmin(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Authentication required.';
    response.status(message.includes('Administrator') ? 403 : 401).json({ error: message });
    return;
  }

  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const url = new URL(request.url);
  const orderno = (url.searchParams.get('orderno') || '').trim();
  const iccid = (url.searchParams.get('iccid') || '').trim();
  if ((!orderno && !iccid) || (orderno && iccid) || orderno.length > 120 || iccid.length > 40 || /[\\r\\n]/.test(orderno + iccid)) {
    response.status(400).json({ error: 'Provide exactly one valid orderno or iccid.' });
    return;
  }

  const accessCode = process.env.ESIMTRADE_ACCESS_CODE;
  const secretKey = process.env.ESIMTRADE_SECRET_KEY;
  const baseUrl = (process.env.ESIMTRADE_BASE_URL || 'https://api.esimtrade.com/api/v1').replace(/\\/+$/, '');
  if (!accessCode || !secretKey) {
    response.status(503).json({ error: 'eSIM supplier connection is not configured.' });
    return;
  }

  try {
    const query = new URLSearchParams(orderno ? { orderno } : { iccid });
    const upstream = await fetch(`${baseUrl}/portal/orders?${query.toString()}`, {
      method: 'GET',
      headers: { 'x-access-code': accessCode, 'x-secret-key': secretKey, accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      response.status(upstream.status >= 500 ? 502 : upstream.status).json({
        error: 'Could not retrieve the eSIM supplier order status.',
        providerStatus: upstream.status,
      });
      return;
    }
    response.status(200).json({ data: payload?.data ?? payload, providerLookupMaySyncStatus: true });
  } catch {
    response.status(502).json({ error: 'Unable to reach the eSIM supplier order service.' });
  }
}

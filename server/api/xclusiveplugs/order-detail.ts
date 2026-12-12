import { requireAdmin } from '../_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

const BASE_URL = 'https://www.xclusiveplugs.com/api/v1';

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

  const kind = new URL(request.url).searchParams.get('kind');
  const orderId = new URL(request.url).searchParams.get('id')?.trim();
  if ((kind !== 'sms' && kind !== 'smm') || !orderId || orderId.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(orderId)) {
    response.status(400).json({ error: 'A valid order type and order ID are required.' });
    return;
  }

  const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if (!apiKey) {
    response.status(503).json({ error: 'XclusivePlugs provider is not configured.' });
    return;
  }

  try {
    const path = kind === 'sms' ? '/numbers/orders/' : '/boost/orders/';
    const upstream = await fetch(BASE_URL + path + encodeURIComponent(orderId), {
      headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const raw = await upstream.text();
    let payload: any;
    try {
      payload = JSON.parse(raw);
    } catch {
      response.status(502).json({ error: 'XclusivePlugs returned an invalid order response.' });
      return;
    }
    if (!upstream.ok || payload?.success === false || !payload?.data || typeof payload.data !== 'object') {
      response.status(upstream.status === 404 ? 404 : 502).json({
        error: upstream.status === 404 ? 'Provider order was not found.' : 'Could not retrieve provider order details.',
      });
      return;
    }

    const order = payload.data;
    const safe = kind === 'sms'
      ? {
          order_id: order.order_id ?? orderId,
          status: order.status ?? null,
          service_name: order.service_name ?? null,
          country_name: order.country_name ?? null,
          price: order.price ?? null,
          currency: order.currency ?? 'NGN',
          time_left: order.time_left ?? null,
          refunded: order.refunded ?? false,
          created_at: order.created_at ?? null,
        }
      : {
          order_id: order.order_id ?? orderId,
          status: order.status ?? null,
          service_name: order.service_name ?? null,
          category: order.category ?? null,
          quantity: order.quantity ?? null,
          price: order.price ?? null,
          currency: order.currency ?? 'NGN',
          start_count: order.start_count ?? null,
          remains: order.remains ?? null,
          refunded: order.refunded ?? false,
          cancel: order.cancel ?? false,
          created_at: order.created_at ?? null,
        };

    response.status(200).json({ order: safe });
  } catch {
    response.status(502).json({ error: 'Could not reach XclusivePlugs. Please try again.' });
  }
}

import { requireAdmin } from '../_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

const BASE_URL = 'https://www.xclusiveplugs.com/api/v1';

function safeOrder(order: any, kind: 'sms' | 'smm') {
  if (!order || typeof order !== 'object') return null;
  if (kind === 'sms') {
    // Deliberately omit phone numbers and SMS codes from the admin list response.
    return {
      order_id: order.order_id ?? null,
      status: order.status ?? null,
      service_name: order.service_name ?? null,
      country_name: order.country_name ?? null,
      price: order.price ?? null,
      currency: order.currency ?? 'NGN',
      refunded: order.refunded ?? false,
      created_at: order.created_at ?? null,
    };
  }
  return {
    order_id: order.order_id ?? null,
    status: order.status ?? null,
    service_name: order.service_name ?? null,
    category: order.category ?? null,
    quantity: order.quantity ?? null,
    price: order.price ?? null,
    currency: order.currency ?? 'NGN',
    refunded: order.refunded ?? false,
    created_at: order.created_at ?? null,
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

  const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if (!apiKey) {
    response.status(503).json({ error: 'XclusivePlugs provider is not configured.' });
    return;
  }

  try {
    const headers = { Accept: 'application/json', Authorization: `Bearer ${apiKey}` };
    const [smsResponse, smmResponse] = await Promise.all([
      fetch(BASE_URL + '/numbers/orders', { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) }),
      fetch(BASE_URL + '/boost/orders', { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) }),
    ]);
    const [smsRaw, smmRaw] = await Promise.all([smsResponse.text(), smmResponse.text()]);
    let smsPayload: any;
    let smmPayload: any;
    try {
      smsPayload = JSON.parse(smsRaw);
      smmPayload = JSON.parse(smmRaw);
    } catch {
      response.status(502).json({ error: 'XclusivePlugs returned an invalid order-history response.' });
      return;
    }
    if (!smsResponse.ok || !smmResponse.ok || smsPayload?.success === false || smmPayload?.success === false) {
      const status = smsResponse.status === 401 || smmResponse.status === 401 ? 502 : 502;
      response.status(status).json({ error: 'Could not load provider order history. Check provider access and try again.' });
      return;
    }
    const smsOrders = Array.isArray(smsPayload?.data) ? smsPayload.data : [];
    const smmOrders = Array.isArray(smmPayload?.data) ? smmPayload.data : [];
    response.status(200).json({
      sms: smsOrders.map((order: any) => safeOrder(order, 'sms')).filter(Boolean),
      smm: smmOrders.map((order: any) => safeOrder(order, 'smm')).filter(Boolean),
    });
  } catch {
    response.status(502).json({ error: 'Could not reach XclusivePlugs. Please try again.' });
  }
}

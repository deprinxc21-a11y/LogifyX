import plans from '../../server/api/esimtrade/plans.js';
import balance from '../../server/api/esimtrade/balance.js';
import orderStatus from '../../server/api/esimtrade/order-status.js';
import orders from '../../server/api/esimtrade/orders.js';
import paymentIntent from '../../server/api/esimtrade/payment-intent.js';

type VercelRequest = {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

type VercelResponse = {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

export default async function route(incoming: VercelRequest, response: VercelResponse) {
  try {
    const method = (incoming.method || 'GET').toUpperCase();
    const headers = new Headers();
    for (const [key, value] of Object.entries(incoming.headers || {})) {
      if (Array.isArray(value)) headers.set(key, value.join(', '));
      else if (typeof value === 'string') headers.set(key, value);
    }

    let body: string | undefined;
    if (method !== 'GET' && method !== 'HEAD' && incoming.body !== undefined) {
      body = typeof incoming.body === 'string' ? incoming.body : JSON.stringify(incoming.body);
      if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    }

    const host = headers.get('host') || 'localhost';
    const url = new URL(incoming.url || '/api/esimtrade', `https://${host}`);
    const request = new Request(url, {
      method,
      headers,
      ...(body !== undefined ? { body } : {}),
    });
    const path = url.pathname.replace(/\\/+$/, '');
    const routeHandler =
      path === '/api/esimtrade/plans' && method === 'GET' ? plans :
      path === '/api/esimtrade/balance' && method === 'GET' ? balance :
      path === '/api/esimtrade/order-status' && method === 'GET' ? orderStatus :
      path === '/api/esimtrade/orders' && method === 'GET' ? orders :
      (path === '/api/esimtrade/payment-intent' || path === '/api/esimtrade/submit-transfer') && method === 'POST' ? paymentIntent :
      null;

    if (!routeHandler) {
      response.status(404).json({ error: 'eSIM endpoint not found.' });
      return;
    }
    return await routeHandler(request, response);
  } catch (error) {
    response.status(500).json({
      error: error instanceof Error ? error.message : 'Internal eSIM route error.',
    });
  }
}

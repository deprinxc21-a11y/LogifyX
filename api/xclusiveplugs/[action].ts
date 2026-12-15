import handler from '../../server/api/xclusiveplugs/[action].js';
import logsPurchase from '../../server/api/xclusiveplugs/logs-purchase.js';
import logsOrders from '../../server/api/xclusiveplugs/logs-orders.js';
import boostPurchase from '../../server/api/xclusiveplugs/boost-purchase.js';
import boostOrders from '../../server/api/xclusiveplugs/boost-orders.js';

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
    const url = new URL(incoming.url || '/api/xclusiveplugs', `https://${host}`);
    const request = new Request(url, {
      method,
      headers,
      ...(body !== undefined ? { body } : {}),
    });

    const action = url.pathname.replace(/\\/+$/, '').split('/').filter(Boolean).at(-1) || '';
    if (action === 'logs-purchase') {
      await logsPurchase(request, response);
      return;
    }
    if (action === 'logs-orders') {
      await logsOrders(request, response);
      return;
    }
    if (action === 'boost-purchase') {
      await boostPurchase(request, response);
      return;
    }
    if (action === 'boost-orders') {
      await boostOrders(request, response);
      return;
    }
    await handler(request, response);
  } catch {
    response.status(500).json({ error: 'Internal provider route error.' });
  }
}

import healthcheck from '../server/api/_healthcheck';
import account from '../server/api/account';
import accountAiSupport from '../server/api/account/ai-support';
import accountDownload from '../server/api/account/download/[...path]';
import adminUpload from '../server/api/admin/[upload]';
import adminAccess from '../server/api/admin/access';
import adminAi from '../server/api/admin/ai/[...path]';
import adminInventory from '../server/api/admin/inventory';
import adminOrders from '../server/api/admin/orders';
import adminOrderAction from '../server/api/admin/orders/[...path]';
import adminProducts from '../server/api/admin/products';
import adminSupport from '../server/api/admin/support/tickets';
import adminSupportReply from '../server/api/admin/support/tickets/[...path]';
import ai from '../server/api/ai/[...path]';
import checkout from '../server/api/checkout/[action]';
import products from '../server/api/products';
import support from '../server/api/support/tickets';
import walletAction from '../server/api/wallet/[action]';
import wallet from '../server/api/wallet/index';
import walletTopup from '../server/api/wallet/topup/[action]';

type Handler = (request: Request, response: any) => unknown;
type VercelRequest = {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

const routes: Array<{ match: (path: string, method: string) => boolean; handler: Handler }> = [
  { match: (p) => p === '/api/_healthcheck', handler: healthcheck },
  { match: (p) => p === '/api/products', handler: products },
  { match: (p) => p === '/api/account', handler: account },
  { match: (p) => p === '/api/account/ai-support', handler: accountAiSupport },
  { match: (p) => p.startsWith('/api/account/download/') && p.split('/').length === 6, handler: accountDownload },
  { match: (p) => p === '/api/admin/access', handler: adminAccess },
  { match: (p) => p === '/api/admin/products', handler: adminProducts },
  { match: (p) => p === '/api/admin/inventory', handler: adminInventory },
  { match: (p) => p === '/api/admin/product-image' || p === '/api/admin/digital-file', handler: adminUpload },
  { match: (p) => p === '/api/admin/orders', handler: adminOrders },
  { match: (p) => p.startsWith('/api/admin/orders/') && (p.endsWith('/approve') || p.endsWith('/reject')) && p.split('/').length === 6, handler: adminOrderAction },
  { match: (p) => p === '/api/admin/support/tickets', handler: adminSupport },
  { match: (p) => p.startsWith('/api/admin/support/tickets/') && p.endsWith('/reply') && p.split('/').length === 7, handler: adminSupportReply },
  { match: (p) => p.startsWith('/api/admin/ai/'), handler: adminAi },
  { match: (p) => p.startsWith('/api/ai/'), handler: ai },
  { match: (p) => p === '/api/checkout/initialize' || p === '/api/checkout/verify', handler: checkout },
  { match: (p) => p === '/api/support/tickets', handler: support },
  { match: (p, method) => p === '/api/wallet' && method === 'GET', handler: wallet },
  { match: (p) => p === '/api/wallet/purchase', handler: walletAction },
  { match: (p) => p === '/api/wallet/topup/initialize' || p === '/api/wallet/topup/verify', handler: walletTopup },
];

export default async function handler(incoming: VercelRequest, response: any) {
  try {
    const method = (incoming.method || 'GET').toUpperCase();
    const headers = new Headers();
    for (const [key, value] of Object.entries(incoming.headers || {})) {
      if (Array.isArray(value)) headers.set(key, value.join(', '));
      else if (typeof value === 'string') headers.set(key, value);
    }

    // Vercel's Node function request exposes a parsed body, while the route
    // handlers use the standard Fetch Request API (json() and headers.get()).
    let body: string | undefined;
    if (method !== 'GET' && method !== 'HEAD' && incoming.body !== undefined) {
      body = typeof incoming.body === 'string'
        ? incoming.body
        : JSON.stringify(incoming.body);
      if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    }

    const host = headers.get('host') || 'localhost';
    const url = new URL(incoming.url || '/api', `https://${host}`);
    const request = new Request(url, {
      method,
      headers,
      ...(body !== undefined ? { body } : {}),
    });

    let path = url.pathname || '/';
    while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    const route = routes.find((item) => item.match(path, method));
    if (!route) {
      response.status(404).json({ error: 'API endpoint not found.' });
      return;
    }
    return await route.handler(request, response);
  } catch (error) {
    response.status(500).json({
      error: error instanceof Error ? error.message : 'Internal API error.',
    });
  }
}

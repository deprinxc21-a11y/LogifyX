import handler from '../../server/api/xclusiveplugs/[action].js';
import logsPurchase from '../../server/api/xclusiveplugs/logs-purchase.js';
import esimtradePlans from '../../server/api/esimtrade/plans.js';
import esimtradeBalance from '../../server/api/esimtrade/balance.js';
import esimtradeOrderStatus from '../../server/api/esimtrade/order-status.js';
import esimtradeOrders from '../../server/api/esimtrade/orders.js';
import esimtradePaymentIntent from '../../server/api/esimtrade/payment-intent.js';
import walletAction from '../../server/api/wallet/[action].js';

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

    if (url.searchParams.get('provider') === 'esimtrade') {
      const action = url.pathname.split('/').filter(Boolean).at(-1) || '';
      const esimRoutes: Record<string, { method: string; handler: (request: Request, response: VercelResponse) => unknown }> = {
        plans: { method: 'GET', handler: esimtradePlans },
        balance: { method: 'GET', handler: esimtradeBalance },
        'order-status': { method: 'GET', handler: esimtradeOrderStatus },
        orders: { method: 'GET', handler: esimtradeOrders },
        'payment-intent': { method: 'POST', handler: esimtradePaymentIntent },
        'submit-transfer': { method: 'POST', handler: esimtradePaymentIntent },
      };
      const route = esimRoutes[action];
      if (!route) {
        response.status(404).json({ error: 'eSIM endpoint not found.' });
        return;
      }
      if (method !== route.method) {
        response.setHeader('Allow', route.method);
        response.status(405).json({ error: 'Method not allowed.' });
        return;
      }
      await route.handler(request, response);
      return;
    }

    if (url.searchParams.get('provider') === 'wallet') {
      const action = url.pathname.split('/').filter(Boolean).at(-1) || '';
      const walletActions = new Set(['purchase', 'bank-transfer-submit', 'bank-submit']);
      if (!walletActions.has(action)) {
        response.status(404).json({ error: 'Wallet endpoint not found.' });
        return;
      }
      if (method !== 'POST') {
        response.setHeader('Allow', 'POST');
        response.status(405).json({ error: 'Method not allowed.' });
        return;
      }
      await walletAction(request, response);
      return;
    }

    if (url.pathname.replace(/\/+$/, '').endsWith('/logs-purchase')) {
      await logsPurchase(request, response);
      return;
    }
    await handler(request, response);
  } catch {
    response.status(500).json({ error: 'Internal provider route error.' });
  }
}

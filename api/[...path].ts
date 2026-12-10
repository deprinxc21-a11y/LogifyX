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

type Handler = (request: any, response: any) => unknown;

const routes: Array<{ match: (path: string, method: string) => boolean; handler: Handler }> = [
  { match: (p) => p === '/api/_healthcheck', handler: healthcheck },
  { match: (p) => p === '/api/products', handler: products },
  { match: (p) => p === '/api/account', handler: account },
  { match: (p) => p === '/api/account/ai-support', handler: accountAiSupport },
  { match: (p) => /^\/api\/account\/download\/[^/]+\/\d+$/.test(p), handler: accountDownload },
  { match: (p) => p === '/api/admin/access', handler: adminAccess },
  { match: (p) => p === '/api/admin/products', handler: adminProducts },
  { match: (p) => p === '/api/admin/inventory', handler: adminInventory },
  { match: (p) => p === '/api/admin/product-image' || p === '/api/admin/digital-file', handler: adminUpload },
  { match: (p) => p === '/api/admin/orders', handler: adminOrders },
  { match: (p) => /^\/api\/admin\/orders\/[^/]+\/(approve|reject)$/.test(p), handler: adminOrderAction },
  { match: (p) => p === '/api/admin/support/tickets', handler: adminSupport },
  { match: (p) => /^\/api\/admin\/support\/tickets\/[^/]+\/reply$/.test(p), handler: adminSupportReply },
  { match: (p) => p.startsWith('/api/admin/ai/'), handler: adminAi },
  { match: (p) => p.startsWith('/api/ai/'), handler: ai },
  { match: (p) => /^\/api\/checkout\/(initialize|verify)$/.test(p), handler: checkout },
  { match: (p) => p === '/api/support/tickets', handler: support },
  { match: (p, method) => p === '/api/wallet' && method === 'GET', handler: wallet },
  { match: (p) => p === '/api/wallet/purchase', handler: walletAction },
  { match: (p) => /^\/api\/wallet\/topup\/(initialize|verify)$/.test(p), handler: walletTopup },
];

export default async function handler(request: Request, response: any) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
  const route = routes.find((item) => item.match(path, request.method));
  if (!route) {
    response.status(404).json({ error: 'API endpoint not found.' });
    return;
  }
  return route.handler(request, response);
}

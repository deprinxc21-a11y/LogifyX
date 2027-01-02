// Single Vercel API function: dispatch all LogifyX endpoints below.
import healthcheck from '../server/api/_healthcheck.js';
import liveActivity from '../server/api/live-activity.js';
import account from '../server/api/account.js';
import accountRefundRequest from '../server/api/account/refund-request.js';
import authRecovery from '../server/api/auth/recovery/[action].js';
import authWelcome from '../server/api/auth/welcome.js';
import accountAiSupport from '../server/api/account/ai-support.js';
import accountDownload from '../server/api/account/download/[...path].js';
import adminUpload from '../server/api/admin/[upload].js';
import resendStatus from '../server/api/admin/resend-status.js';
import adminResendTest from '../server/api/admin/resend-test.js';
import adminAccess from '../server/api/admin/access.js';
import adminSiteEditor from '../server/api/admin/site-editor.js';
import adminBanners from '../server/api/admin/banners.js';
import adminCatalogueAppearance from '../server/api/admin/catalogue-appearance.js';
import catalogueAppearance from '../server/api/catalogue-appearance.js';
import siteConfig from '../server/api/site-config.js';
import banners from '../server/api/banners.js';
import bannerImage from '../server/api/banner-image.js';
import adminAi from '../server/api/admin/ai/[...path].js';
import adminInventory from '../server/api/admin/inventory.js';
import adminOrders from '../server/api/admin/orders.js';
import adminUsers from '../server/api/admin/users.js';
import adminEmailSend from '../server/api/admin/email-send.js';
import adminNumbersCancel from '../server/api/admin/numbers/cancel.js';
import adminOrderAction from '../server/api/admin/orders/[...path].js';
import adminProducts from '../server/api/admin/products.js';
import adminSurePlugLogsProducts from '../server/api/admin/surepluglogs-products.js';
import adminSurePlugLogsSync from '../server/api/admin/surepluglogs-sync.js';
import adminPriceControls from '../server/api/admin/price-controls.js';
import adminEsimPricing from '../server/api/admin/esim-pricing.js';
import adminEsimPayments from '../server/api/admin/esim-payments.js';
import adminRevenue from '../server/api/admin/revenue.js';
import adminFinance from '../server/api/admin/finance.js';
import adminSupport from '../server/api/admin/support/tickets.js';
import adminSupportReply from '../server/api/admin/support/tickets/[...path].js';
import adminWalletTopups from '../server/api/admin/wallet-topups/[...path].js';
import adminPromoCodes from '../server/api/admin/promo-codes.js';
import personalPromo from '../server/api/promo/personal.js';
import ai from '../server/api/ai/[...path].js';
import checkout from '../server/api/checkout/[action].js';
import products from '../server/api/products.js';
import support from '../server/api/support/tickets.js';
import walletAction from '../server/api/wallet/[action].js';
import wallet from '../server/api/wallet/index.js';
import walletTopup from '../server/api/wallet/topup/[action].js';
import surepluglogs from '../server/api/surepluglogs/[action].js';
import surepluglogsOrderAction from '../server/api/surepluglogs/order-action.js';
import xclusivePlugs from '../server/api/xclusiveplugs/[action].js';
import xclusiveWallet from '../server/api/xclusiveplugs/wallet.js';
import numbersPurchase from '../server/api/numbers/purchase.js';
import numbersAvailability from '../server/api/numbers/availability.js';
import numbersCheck from '../server/api/numbers/check.js';
import numbersOrders from '../server/api/numbers/orders.js';
import numbersCancel from '../server/api/numbers/cancel.js';
import numbersCatalogue from '../server/api/numbers/catalogue.js';
import logsPricing from '../server/api/logs-pricing.js';
import xclusiveBoostQuote from '../server/api/xclusiveplugs/boost-quote.js';
import xclusiveBoostCancel from '../server/api/xclusiveplugs/boost-cancel.js';
import xclusiveOrders from '../server/api/xclusiveplugs/orders.js';
import xclusiveOrderDetail from '../server/api/xclusiveplugs/order-detail.js';
import xclusiveOrderAction from '../server/api/xclusiveplugs/order-action.js';
import xclusiveLogsOrders from '../server/api/xclusiveplugs/logs-orders.js';
import xclusiveLogsPurchase from '../server/api/xclusiveplugs/logs-purchase.js';
import xclusiveBoostPurchase from '../server/api/xclusiveplugs/boost-purchase.js';
import xclusiveBoostOrders from '../server/api/xclusiveplugs/boost-orders.js';
import xclusiveBoostReconciliation from '../server/api/xclusiveplugs/boost-reconciliation.js';
import xclusiveLogsReconciliation from '../server/api/xclusiveplugs/logs-reconciliation.js';
import esimtradePlans from '../server/api/esimtrade/plans.js';
import esimtradeBalance from '../server/api/esimtrade/balance.js';
import esimtradeOrderStatus from '../server/api/esimtrade/order-status.js';
import esimtradeOrders from '../server/api/esimtrade/orders.js';
import esimtradePaymentIntent from '../server/api/esimtrade/payment-intent.js';

type Handler = (request: Request, response: any) => unknown;
type VercelRequest = {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

const adminSupportReplyFlat: Handler = async (request, response) => {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/admin-support-ticket-reply\/([^/]+)\/reply$/);
  if (!match) { response.status(404).json({ error: 'Support route not found.' }); return; }
  url.pathname = `/api/admin/support/tickets/${match[1]}/reply`;
  const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text();
  return adminSupportReply(new Request(url, {
    method: request.method,
    headers: request.headers,
    ...(body !== undefined ? { body } : {}),
  }), response);
};

const xclusiveAction = (action: string): Handler => async (request, response) => {
  const url = new URL(request.url);
  url.pathname = '/api/xclusiveplugs/' + action;
  return xclusivePlugs(new Request(url, { method: request.method, headers: request.headers }), response);
};

const routes: Array<{ match: (path: string, method: string) => boolean; handler: Handler }> = [
  { match: (p) => p === '/api/_healthcheck', handler: healthcheck },
  { match: (p, method) => p === '/api/live-activity' && method === 'GET', handler: liveActivity },
  { match: (p) => p === '/api/products', handler: products },
  { match: (p) => p === '/api/esimtrade/plans', handler: esimtradePlans },
  { match: (p) => p === '/api/esimtrade/balance', handler: esimtradeBalance },
  { match: (p) => p === '/api/esimtrade/order-status', handler: esimtradeOrderStatus },
  { match: (p) => p === '/api/esimtrade/orders', handler: esimtradeOrders },
  { match: (p, method) => p === '/api/esimtrade/payment-intent' && method === 'POST', handler: esimtradePaymentIntent },
  { match: (p, method) => p === '/api/esimtrade/submit-transfer' && method === 'POST', handler: esimtradePaymentIntent },
  { match: (p, method) => p === '/api/account/refund-request' && method === 'POST', handler: accountRefundRequest },
  { match: (p) => p === '/api/account', handler: account },
  { match: (p) => p === '/api/auth/recovery/request' || p === '/api/auth/recovery/complete', handler: authRecovery },
  { match: (p) => p === '/api/auth/welcome', handler: authWelcome },
  { match: (p) => p === '/api/account/ai-support', handler: accountAiSupport },
  { match: (p) => p === '/api/account-ai-support', handler: accountAiSupport },
  { match: (p) => p.startsWith('/api/account/download/') && p.split('/').length === 6, handler: accountDownload },
  { match: (p) => p === '/api/admin/access', handler: adminAccess },
  { match: (p) => p === '/api/admin/site-editor', handler: adminSiteEditor },
  { match: (p) => p === '/api/site-config', handler: siteConfig },
  { match: (p) => p === '/api/admin/promo-codes', handler: adminPromoCodes },
  { match: (p) => p === '/api/promo/personal', handler: personalPromo },
  { match: (p) => p === '/api/admin/resend-status', handler: resendStatus },
  { match: (p, method) => p === '/api/admin/resend-test' && method === 'POST', handler: adminResendTest },
  { match: (p) => p === '/api/admin/banners', handler: adminBanners },
  { match: (p) => p === '/api/admin/catalogue-appearance', handler: adminCatalogueAppearance },
  { match: (p) => p === '/api/catalogue-appearance', handler: catalogueAppearance },
  { match: (p) => p === '/api/banners', handler: banners },
  { match: (p, method) => p === '/api/banner-image' && method === 'GET', handler: bannerImage },
  { match: (p) => p === '/api/admin/products', handler: adminProducts },
  { match: (p, method) => p === '/api/admin/surepluglogs/products' && method === 'GET', handler: adminSurePlugLogsProducts },
  { match: (p, method) => p === '/api/admin/surepluglogs/sync' && method === 'POST', handler: adminSurePlugLogsSync },
  { match: (p) => p === '/api/admin/price-controls', handler: adminPriceControls },
  { match: (p) => p === '/api/admin/esim-pricing', handler: adminEsimPricing },
  { match: (p) => p === '/api/admin/esim-payments', handler: adminEsimPayments },
  { match: (p) => p === '/api/admin/revenue', handler: adminRevenue },
  { match: (p) => p === '/api/admin/finance', handler: adminFinance },
  { match: (p) => p === '/api/admin/inventory', handler: adminInventory },
  { match: (p) => p === '/api/admin/product-image' || p === '/api/admin/digital-file', handler: adminUpload },
  { match: (p) => p === '/api/admin/orders', handler: adminOrders },
  { match: (p) => p === '/api/admin/users', handler: adminUsers },
  { match: (p, method) => p === '/api/admin/email-send' && method === 'POST', handler: adminEmailSend },
  { match: (p, method) => (p === '/api/admin/numbers/cancel' || p === '/api/admin/numbers-cancel') && (method === 'GET' || method === 'POST'), handler: adminNumbersCancel },
  { match: (p, method) => p === '/api/admin/wallet-topups' && method === 'GET', handler: adminWalletTopups },
  { match: (p, method) => p === '/api/admin/wallet-topups' && (method === 'GET' || method === 'POST'), handler: adminWalletTopups },
  { match: (p, method) => p.startsWith('/api/admin/wallet-topups/') && p.split('/').length === 6 && (method === 'GET' || method === 'POST'), handler: adminWalletTopups },
  { match: (p) => p.startsWith('/api/admin/orders/') && (p.endsWith('/approve') || p.endsWith('/reject') || p.endsWith('/refund-approve') || p.endsWith('/refund-reject') || p.endsWith('/refund-payout')) && p.split('/').length === 6, handler: adminOrderAction },
  { match: (p) => p === '/api/admin/support/tickets', handler: adminSupport },
  // Flat support aliases bypass nested administrator-path rewrites on Vercel.
  { match: (p) => p === '/api/admin-support-tickets', handler: adminSupport },
  { match: (p) => /^\/api\/admin-support-ticket-reply\/[^/]+\/reply$/.test(p), handler: adminSupportReplyFlat },
  { match: (p) => p.startsWith('/api/admin/support/tickets/') && p.endsWith('/reply') && p.split('/').length === 7, handler: adminSupportReply },
  { match: (p) => p.startsWith('/api/admin/ai/'), handler: adminAi },
  { match: (p) => p.startsWith('/api/ai/'), handler: ai },
  { match: (p) => p === '/api/checkout/initialize' || p === '/api/checkout/verify', handler: checkout },
  { match: (p) => p === '/api/surepluglogs-order-action', handler: surepluglogsOrderAction },
  { match: (p) => p.startsWith('/api/surepluglogs/') && p.split('/').length === 4, handler: surepluglogs },
  { match: (p) => p === '/api/numbers/catalogue', handler: numbersCatalogue },
  { match: (p) => p === '/api/logs-pricing', handler: logsPricing },
  // Flat aliases keep nested XclusivePlugs catalogue routes reachable on Vercel.
  { match: (p) => p === '/api/xclusiveplugs-sms-countries', handler: xclusiveAction('sms-countries') },
  { match: (p) => p === '/api/xclusiveplugs-sms-services', handler: xclusiveAction('sms-services') },
  { match: (p) => p === '/api/xclusiveplugs-smm-categories', handler: xclusiveAction('smm-categories') },
  { match: (p) => p === '/api/xclusiveplugs-smm-services', handler: xclusiveAction('smm-services') },
  { match: (p, method) => p === '/api/xclusiveplugs-boost-quote' && method === 'GET', handler: xclusiveBoostQuote },
  { match: (p, method) => p === '/api/xclusiveplugs-boost-cancel' && method === 'POST', handler: xclusiveBoostCancel },
  { match: (p, method) => p === '/api/xclusiveplugs-boost-purchase' && method === 'POST', handler: xclusiveBoostPurchase },
  { match: (p, method) => p === '/api/xclusiveplugs-boost-orders' && method === 'GET', handler: xclusiveBoostOrders },
  { match: (p) => p === '/api/xclusiveplugs-logs-parent-categories', handler: xclusiveAction('logs-parent-categories') },
  { match: (p) => p === '/api/xclusiveplugs-logs-categories', handler: xclusiveAction('logs-categories') },
  { match: (p, method) => p === '/api/xclusiveplugs-logs-purchase' && method === 'POST', handler: xclusiveLogsPurchase },
  { match: (p, method) => p === '/api/xclusiveplugs-logs-orders' && method === 'GET', handler: xclusiveLogsOrders },
  { match: (p) => p === '/api/numbers/availability', handler: numbersAvailability },
  { match: (p) => p === '/api/numbers/purchase', handler: numbersPurchase },
  { match: (p) => p === '/api/numbers/check', handler: numbersCheck },
  { match: (p, method) => p === '/api/numbers/orders' && method === 'GET', handler: numbersOrders },
  { match: (p, method) => p === '/api/numbers/cancel' && method === 'POST', handler: numbersCancel },
  { match: (p) => p === '/api/numbers-availability', handler: numbersAvailability },
  { match: (p) => p === '/api/numbers-purchase', handler: numbersPurchase },
  { match: (p) => p === '/api/numbers-check', handler: numbersCheck },
  // Flat aliases avoid Vercel's nested-path routing gap for SMS order history/actions.
  { match: (p, method) => p === '/api/numbers-orders' && method === 'GET', handler: numbersOrders },
  { match: (p, method) => p === '/api/numbers-cancel' && method === 'POST', handler: numbersCancel },
  { match: (p, method) => p === '/api/xclusiveplugs/boost-quote' && method === 'GET', handler: xclusiveBoostQuote },
  { match: (p, method) => p === '/api/xclusiveplugs/boost-cancel' && method === 'POST', handler: xclusiveBoostCancel },
  { match: (p, method) => p === '/api/xclusiveplugs/boost-purchase' && method === 'POST', handler: xclusiveBoostPurchase },
  { match: (p, method) => p === '/api/xclusiveplugs/boost-orders' && method === 'GET', handler: xclusiveBoostOrders },
  { match: (p, method) => p === '/api/admin/xclusiveplugs/boost-reconciliation' && method === 'GET', handler: xclusiveBoostReconciliation },
  { match: (p, method) => p === '/api/admin/boost-reconciliation' && method === 'GET', handler: xclusiveBoostReconciliation },
  { match: (p, method) => p === '/api/admin/logs-reconciliation' && method === 'GET', handler: xclusiveLogsReconciliation },
  { match: (p) => p === '/api/xclusiveplugs/logs-purchase', handler: xclusiveLogsPurchase },
  { match: (p) => p === '/api/xclusiveplugs/logs-orders', handler: xclusiveLogsOrders },
  { match: (p) => p === '/api/admin/xclusiveplugs/logs-reconciliation', handler: xclusiveLogsReconciliation },
  { match: (p) => p.startsWith('/api/xclusiveplugs/') && p.split('/').length === 4, handler: xclusivePlugs },
  { match: (p, method) => p === '/api/xclusiveplugs/wallet' && method === 'GET', handler: xclusiveWallet },
  { match: (p) => p === '/api/xclusiveplugs-orders', handler: xclusiveOrders },
  { match: (p) => p === '/api/xclusiveplugs-order-detail', handler: xclusiveOrderDetail },
  { match: (p, method) => p === '/api/xclusiveplugs-order-action' && (method === 'GET' || method === 'POST'), handler: xclusiveOrderAction },
  { match: (p) => p === '/api/support/tickets', handler: support },
  // Flat customer-support alias avoids nested-path routing gaps on Vercel.
  { match: (p) => p === '/api/support-tickets', handler: support },
  { match: (p) => p.startsWith('/api/wallet/topup/'), handler: walletTopup },
  { match: (p, method) => p === '/api/wallet' && method === 'GET', handler: wallet },
  { match: (p, method) => p === '/api/wallet' && method === 'POST', handler: walletAction },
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
    let path = url.pathname || '/';
    // Vercel rewrites /api/admin/* through /api/admin-api/* to avoid the platform's
    // reserved Admin path namespace. Normalize it before matching our own routes.
    if (path === '/api/admin-api' || path.startsWith('/api/admin-api/')) {
      path = path.replace(/^\/api\/admin-api(?=\/|$)/, '/api/admin');
    }
    while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    // Pass the normalized path to handlers as well as using it for route matching.
    // Several handlers inspect request.url to resolve resource IDs and actions.
    url.pathname = path;
    const request = new Request(url, {
      method,
      headers,
      ...(body !== undefined ? { body } : {}),
    });
    const route = routes.find((item) => item.match(path, method));
    if (!route) {
      response.status(404).json({ error: 'API endpoint not found.' });
      return;
    }
    return await route.handler(request, response);
  } catch (error) {
    // Keep unexpected server/provider exception details out of customer responses.
    response.status(500).json({ error: 'Something went wrong. Please try again later.' });
  }
}

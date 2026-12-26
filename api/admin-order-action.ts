import routeHandler from '../server/api/admin/orders/[...path].js';
import { adaptVercelRequest, type VercelApiRequest } from '../server/api/_lib/vercel-adapter.js';
export default async function handler(incoming: VercelApiRequest, response: any) {
  const source = new URL(incoming.url || '/api/admin-order-action', 'https://localhost');
  const orderId = source.searchParams.get('orderId') || '';
  const action = source.searchParams.get('action') || '';
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(orderId) || !['approve','reject','refund-approve','refund-reject','refund-payout'].includes(action)) {
    response.status(400).json({ error: 'A valid order action and reference are required.' }); return;
  }
  return routeHandler(adaptVercelRequest(incoming, '/api/admin/orders/' + encodeURIComponent(orderId) + '/' + action), response);
}

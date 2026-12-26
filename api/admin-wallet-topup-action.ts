import routeHandler from '../server/api/admin/wallet-topups/[...path].js';
import { adaptVercelRequest, type VercelApiRequest } from '../server/api/_lib/vercel-adapter.js';
export default async function handler(incoming: VercelApiRequest, response: any) {
  const source = new URL(incoming.url || '/api/admin-wallet-topup-action', 'https://localhost');
  const reference = source.searchParams.get('reference') || '';
  const action = source.searchParams.get('action') || '';
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(reference) || !['approve','reject'].includes(action)) {
    response.status(400).json({ error: 'A valid wallet request action and reference are required.' }); return;
  }
  return routeHandler(adaptVercelRequest(incoming, '/api/admin/wallet-topups/' + encodeURIComponent(reference) + '/' + action), response);
}

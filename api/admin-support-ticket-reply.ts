import routeHandler from '../server/api/admin/support/tickets/[...path].js';
import { adaptVercelRequest, type VercelApiRequest } from '../server/api/_lib/vercel-adapter.js';
export default async function handler(incoming: VercelApiRequest, response: any) {
  const source = new URL(incoming.url || '/api/admin-support-ticket-reply', 'https://localhost');
  const ticketId = source.searchParams.get('ticketId') || '';
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(ticketId)) { response.status(400).json({ error: 'A valid support ticket reference is required.' }); return; }
  return routeHandler(adaptVercelRequest(incoming, '/api/admin/support/tickets/' + encodeURIComponent(ticketId) + '/reply'), response);
}

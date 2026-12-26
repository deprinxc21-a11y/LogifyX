import routeHandler from '../server/api/admin/support/tickets.js';
import { adaptVercelRequest, type VercelApiRequest } from '../server/api/_lib/vercel-adapter.js';
export default async function handler(incoming: VercelApiRequest, response: any) {
  return routeHandler(adaptVercelRequest(incoming, '/api/admin/support/tickets'), response);
}

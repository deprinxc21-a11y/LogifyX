type VercelRequest = {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
};

import handler from '../server/api/admin/support/tickets.js';

export default async function adminSupportTickets(request: VercelRequest, response: VercelResponse) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers || {})) {
    if (Array.isArray(value)) headers.set(key, value.join(', '));
    else if (typeof value === 'string') headers.set(key, value);
  }
  const url = new URL(request.url || '/api/admin-support-tickets', `https://${headers.get('host') || 'localhost'}`);
  const adapted = new Request(url, { method: request.method || 'GET', headers });
  return handler(adapted, response);
}

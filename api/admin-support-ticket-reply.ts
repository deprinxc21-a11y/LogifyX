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

import handler from '../server/api/admin/support/tickets/[...path].js';

export default async function adminSupportTicketReply(request: VercelRequest, response: VercelResponse) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers || {})) {
    if (Array.isArray(value)) headers.set(key, value.join(', '));
    else if (typeof value === 'string') headers.set(key, value);
  }
  const url = new URL(request.url || '/api/admin-support-ticket-reply', `https://${headers.get('host') || 'localhost'}`);
  const ticketId = url.searchParams.get('ticketId')?.trim();
  if (!ticketId) {
    response.status(400).json({ error: 'A support ticket ID is required.' });
    return;
  }
  url.pathname = `/api/admin/support/tickets/${encodeURIComponent(ticketId)}/reply`;
  const body = request.method === 'GET' || request.method === 'HEAD'
    ? undefined
    : typeof request.body === 'string' ? request.body : request.body === undefined ? undefined : JSON.stringify(request.body);
  if (body !== undefined && !headers.has('content-type')) headers.set('content-type', 'application/json');
  return handler(new Request(url, { method: request.method || 'POST', headers, ...(body !== undefined ? { body } : {}) }), response);
}

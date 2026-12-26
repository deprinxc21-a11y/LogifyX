import resendTestHandler from '../server/api/admin/resend-test.js';

type VercelRequest = {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
};

export default async function handler(incoming: VercelRequest, response: ApiResponse) {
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
  const requestUrl = new URL(incoming.url || '/api/admin-resend-test', `https://${host}`);
  const request = new Request(requestUrl, {
    method,
    headers,
    ...(body !== undefined ? { body } : {}),
  });

  return resendTestHandler(request, response);
}

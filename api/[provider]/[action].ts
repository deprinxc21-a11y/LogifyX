import surepluglogs from '../../server/api/surepluglogs/[action].js';
import xclusiveplugs from '../../server/api/xclusiveplugs/[action].js';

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
    const url = new URL(incoming.url || '/api', `https://${host}`);
    const request = new Request(url, {
      method,
      headers,
      ...(body !== undefined ? { body } : {}),
    });

    const [provider, action] = url.pathname.split('/').filter(Boolean).slice(1);
    if (!action || !['surepluglogs', 'xclusiveplugs'].includes(provider)) {
      response.status(404).json({ error: 'Provider route not found.' });
      return;
    }

    const handler = provider === 'xclusiveplugs' ? xclusiveplugs : surepluglogs;
    await handler(request, response);
  } catch {
    response.status(500).json({ error: 'Internal provider route error.' });
  }
}

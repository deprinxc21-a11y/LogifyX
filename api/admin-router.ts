import dispatcher from './[...path].js';

type VercelRequest = {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

export default async function handler(incoming: VercelRequest, response: any) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(incoming.headers || {})) {
    if (Array.isArray(value)) headers.set(key, value.join(', '));
    else if (typeof value === 'string') headers.set(key, value);
  }
  const host = headers.get('host') || 'localhost';
  const source = new URL(incoming.url || '/api/admin-router', `https://${host}`);
  const route = source.searchParams.get('route') || '';
  if (!route || route.startsWith('/') || route.split('/').some(part => part === '..' || part === '.')) {
    response.status(400).json({ error: 'Invalid administrator API route.' });
    return;
  }
  source.searchParams.delete('route');
  const query = source.searchParams.toString();
  const forwarded: VercelRequest = {
    ...incoming,
    url: '/api/admin/' + route + (query ? '?' + query : ''),
    headers: incoming.headers,
  };
  return dispatcher(forwarded, response);
}

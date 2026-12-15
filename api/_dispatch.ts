type VercelRequest = {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};
type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
type FetchHandler = (request: Request, response: ApiResponse) => unknown;

export function withFetchRequest(handler: FetchHandler) {
  return async function vercelHandler(incoming: VercelRequest, response: ApiResponse) {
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
      const request = new Request(url, { method, headers, ...(body !== undefined ? { body } : {}) });
      return await handler(request, response);
    } catch (error) {
      response.status(500).json({ error: error instanceof Error ? error.message : 'Internal API error.' });
    }
  };
}

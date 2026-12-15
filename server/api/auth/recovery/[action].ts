const endpoint = (process.env.APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1').replace(/\/+$/, '');
const projectId = process.env.APPWRITE_PROJECT_ID || '6b18735400303227e97f';

type ApiRequest = {
  method?: string;
  url?: string;
  body?: unknown;
  json?: () => Promise<unknown>;
  [Symbol.asyncIterator]?: () => AsyncIterator<Uint8Array>;
};

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
};

async function readBody(request: ApiRequest): Promise<Record<string, unknown>> {
  if (request.body && typeof request.body === 'object' && !Array.isArray(request.body)) {
    return request.body as Record<string, unknown>;
  }
  if (typeof request.body === 'string') {
    return JSON.parse(request.body) as Record<string, unknown>;
  }
  if (typeof request.json === 'function') {
    return await request.json() as Record<string, unknown>;
  }
  if (request[Symbol.asyncIterator]) {
    const chunks: Uint8Array[] = [];
    for await (const chunk of request as AsyncIterable<Uint8Array>) chunks.push(chunk);
    const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  }
  return {};
}

async function callAppwrite(path: string, method: 'POST' | 'PUT', payload: Record<string, unknown>) {
  const response = await fetch(`${endpoint}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': projectId,
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) {
    const message = typeof data.message === 'string' ? data.message : 'Appwrite could not process password recovery.';
    const error = new Error(message) as Error & { status?: number; type?: string };
    error.status = response.status;
    error.type = typeof data.type === 'string' ? data.type : undefined;
    throw error;
  }
  return data;
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'no-store, private, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');
  response.setHeader?.('Vary', 'Authorization');
  try {
    if (request.method !== 'POST') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const pathname = new URL(request.url || '/', 'https://logifyx.internal').pathname;
    const action = pathname.split('/').filter(Boolean).pop();
    const body = await readBody(request);

    if (action === 'request') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        response.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      const token = await callAppwrite('/account/recovery/otp', 'POST', { email });
      response.status(200).json({ tokenId: token.$id, message: 'If an account exists for this email, a code is on its way.' });
      return;
    }

    if (action === 'complete') {
      const tokenId = typeof body.tokenId === 'string' ? body.tokenId.trim() : '';
      const secret = typeof body.secret === 'string' ? body.secret.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!tokenId || !/^\d{6}$/.test(secret) || password.length < 8) {
        response.status(400).json({ error: 'Enter the 6-digit code and a password of at least 8 characters.' });
        return;
      }
      await callAppwrite('/account/recovery/otp', 'PUT', { tokenId, secret, password });
      response.status(200).json({ success: true });
      return;
    }

    response.status(404).json({ error: 'Password recovery action not found.' });
  } catch (error) {
    console.error('[LogifyX password recovery]', error);
    const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 500;
    const message = error instanceof Error ? error.message : 'Password recovery failed. Please try again.';
    response.status(status).json({ error: message });
  }
}

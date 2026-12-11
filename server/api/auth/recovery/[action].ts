const endpoint = (process.env.APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1').replace(/\\/+$/, '');
const projectId = process.env.APPWRITE_PROJECT_ID || '6b18735400303227e97f';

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
  const data = await response.json().catch(() => ({})) as Record<string, any>;
  if (!response.ok) {
    const message = typeof data.message === 'string' ? data.message : 'Password recovery could not be completed. Please try again.';
    throw new Error(message);
  }
  return data;
}

export default async function handler(request: Request, response: any) {
  try {
    if (request.method !== 'POST') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const action = new URL(request.url).pathname.split('/').filter(Boolean).pop();
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;

    if (action === 'request') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
        response.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      const token = await callAppwrite('/account/recovery/otp', 'POST', { email });
      response.status(200).json({ tokenId: token.$id, message: 'If an account exists for this email, a reset code is on its way.' });
      return;
    }

    if (action === 'complete') {
      const tokenId = typeof body.tokenId === 'string' ? body.tokenId.trim() : '';
      const secret = typeof body.secret === 'string' ? body.secret.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!tokenId || !/^\\d{6}$/.test(secret) || password.length < 8) {
        response.status(400).json({ error: 'Enter the 6-digit code and a password of at least 8 characters.' });
        return;
      }
      await callAppwrite('/account/recovery/otp', 'PUT', { tokenId, secret, password });
      response.status(200).json({ success: true });
      return;
    }

    response.status(404).json({ error: 'Password recovery action not found.' });
  } catch (error) {
    response.status(400).json({ error: error instanceof Error ? error.message : 'Password recovery failed. Please try again.' });
  }
}

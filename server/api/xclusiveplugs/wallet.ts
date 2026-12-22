import { requireAdmin } from '../_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');

  if (request.method !== 'GET') {
    response.setHeader?.('Allow', 'GET');
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    await requireAdmin(request);
  } catch {
    response.status(403).json({ error: 'Administrator access is required.' });
    return;
  }

  const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if (!apiKey) {
    response.status(503).json({ error: 'XclusivePlugs API key is not configured on the server.' });
    return;
  }

  try {
    const upstream = await fetch('https://api.xclusiveplugs.com/api/v1/wallet', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    const raw = await upstream.text();
    let payload: any;
    try {
      payload = JSON.parse(raw);
    } catch {
      response.status(502).json({ error: 'XclusivePlugs returned an invalid wallet response.' });
      return;
    }

    if (!upstream.ok || payload?.success !== true || !payload?.data ||
        !Number.isFinite(Number(payload.data.balance))) {
      const status = upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502;
      response.status(status).json({
        error: String(payload?.message || 'XclusivePlugs wallet balance could not be verified.'),
        code: String(payload?.code || 'PROVIDER_WALLET_ERROR'),
      });
      return;
    }

    response.status(200).json({
      success: true,
      data: {
        balance: String(payload.data.balance),
        currency: String(payload.data.currency || 'NGN'),
      },
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[LogifyX provider wallet request failed]', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message.slice(0, 200) : 'Unknown error',
    });
    response.status(502).json({ error: 'Could not reach XclusivePlugs. Please refresh again shortly.' });
  }
}

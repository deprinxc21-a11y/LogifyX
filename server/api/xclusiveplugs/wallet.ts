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

    const findBalance = (value: any, depth = 0): { balance: number; currency: string } | null => {
      if (depth > 5 || value == null) return null;
      if (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))) {
        const amount = Number(value);
        return Number.isFinite(amount) && amount >= 0 ? { balance: amount, currency: 'NGN' } : null;
      }
      if (typeof value !== 'object') return null;
      for (const key of ['balance', 'wallet_balance', 'walletBalance', 'available_balance', 'availableBalance', 'amount', 'funds', 'credit']) {
        if (value[key] !== undefined && value[key] !== null && value[key] !== '') {
          const amount = Number(value[key]);
          if (Number.isFinite(amount) && amount >= 0) return { balance: amount, currency: String(value.currency || value.currency_code || 'NGN').toUpperCase() };
        }
      }
      for (const key of ['data', 'result', 'wallet', 'user']) {
        const found = findBalance(value[key], depth + 1);
        if (found) return { ...found, currency: String(value.currency || found.currency || 'NGN').toUpperCase() };
      }
      return null;
    };
    const parsed = findBalance(payload);
    if (!upstream.ok || payload?.success === false || !parsed) {
      const status = upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502;
      response.status(status).json({
        error: String(payload?.message || payload?.error || 'XclusivePlugs wallet balance could not be verified.'),
        code: String(payload?.code || payload?.error_code || 'PROVIDER_WALLET_ERROR'),
      });
      return;
    }

    response.status(200).json({
      success: true,
      data: { balance: String(parsed.balance), currency: parsed.currency },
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

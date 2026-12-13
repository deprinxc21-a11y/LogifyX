type VercelResponse = {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

export default async function esimtradePlans(request: Request, response: VercelResponse) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const accessCode = process.env.ESIMTRADE_ACCESS_CODE;
  const secretKey = process.env.ESIMTRADE_SECRET_KEY;
  const baseUrl = (process.env.ESIMTRADE_BASE_URL || 'https://api.esimtrade.com/api/v1').replace(/\\/+$/, '');

  if (!accessCode || !secretKey) {
    response.status(503).json({ error: 'eSIM catalogue is not configured yet.' });
    return;
  }

  try {
    const upstream = await fetch(`${baseUrl}/portal/plans`, {
      method: 'GET',
      headers: {
        'x-access-code': accessCode,
        'x-secret-key': secretKey,
        accept: 'application/json',
      },
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    });

    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      response.status(upstream.status >= 500 ? 502 : upstream.status).json({
        error: 'The eSIM provider could not return its catalogue.',
        providerStatus: upstream.status,
      });
      return;
    }

    const raw = payload?.data ?? payload;
    const plans = Array.isArray(raw) ? raw : Array.isArray(raw?.plans) ? raw.plans : raw ? [raw] : [];
    response.setHeader('Cache-Control', 'private, no-store');
    response.status(200).json({ plans });
  } catch {
    response.status(502).json({ error: 'Unable to reach the eSIM provider. Please try again.' });
  }
}

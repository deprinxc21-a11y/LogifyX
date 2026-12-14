import { requireAdmin } from '../_lib/appwrite.js';

type VercelResponse = {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

/** Read-only supplier wallet check. This endpoint never funds or debits the wallet. */
export default async function esimtradeBalance(request: Request, response: VercelResponse) {
  response.setHeader('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader('Pragma', 'no-cache');
  response.setHeader('Vary', 'Authorization');
  try {
    await requireAdmin(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Authentication required.';
    response.status(message.includes('Administrator') ? 403 : 401).json({ error: message });
    return;
  }
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  const accessCode = process.env.ESIMTRADE_ACCESS_CODE;
  const secretKey = process.env.ESIMTRADE_SECRET_KEY;
  const baseUrl = (process.env.ESIMTRADE_BASE_URL || 'https://api.esimtrade.com/api/v1').replace(/\\/+$/, '');
  if (!accessCode || !secretKey) {
    response.status(503).json({ error: 'eSIM supplier connection is not configured.' });
    return;
  }
  try {
    const upstream = await fetch(`${baseUrl}/portal/balance`, {
      method: 'GET',
      headers: { 'x-access-code': accessCode, 'x-secret-key': secretKey, accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      response.status(upstream.status >= 500 ? 502 : upstream.status).json({
        error: 'Could not retrieve the eSIM supplier wallet balance.',
        providerStatus: upstream.status,
      });
      return;
    }
    const data = payload?.data ?? payload;
    const balanceUsd = Number(data?.walletBalanceUsd ?? data?.balance);
    const balanceCents = Number(data?.walletBalanceCents);
    response.status(200).json({
      balance: Number.isFinite(balanceUsd) ? balanceUsd : null,
      balanceCents: Number.isSafeInteger(balanceCents) ? balanceCents : null,
      currency: 'USD',
      readOnly: true,
    });
  } catch {
    response.status(502).json({ error: 'Unable to reach the eSIM supplier wallet service.' });
  }
}

import { getAuthenticatedUser, isAdminEmail } from '../_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
};

export default async function handler(request: Request, response: ApiResponse) {
  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const user = await getAuthenticatedUser(request);
    if (!isAdminEmail(user.email)) {
      response.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.RESEND_FROM_EMAIL?.trim();
    if (!apiKey || !from) {
      response.status(503).json({
        configured: false,
        apiKeyPresent: Boolean(apiKey),
        senderPresent: Boolean(from),
        error: 'Resend API key or sender address is not configured.',
      });
      return;
    }

    const senderMatch = from.match(/<([^<>]+)>/)?.[1] ?? from;
    const senderDomain = senderMatch.includes('@') ? senderMatch.split('@').pop()!.toLowerCase().trim() : '';
    if (!senderDomain || !/^[a-z0-9.-]+$/.test(senderDomain)) {
      response.status(200).json({
        configured: true,
        apiKeyPresent: true,
        senderFormatValid: false,
        error: 'RESEND_FROM_EMAIL must contain a valid email address, optionally formatted as Name <email@domain>.',
      });
      return;
    }

    const upstream = await fetch('https://api.resend.com/domains', {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + apiKey, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });

    if (!upstream.ok) {
      response.status(200).json({
        configured: true,
        apiKeyPresent: true,
        senderFormatValid: true,
        apiKeyValid: upstream.status !== 401 && upstream.status !== 403,
        providerStatus: upstream.status,
        error: upstream.status === 401 || upstream.status === 403
          ? 'Resend rejected the API credentials or their permissions.'
          : 'Resend domain verification lookup failed.',
      });
      return;
    }

    const payload: any = await upstream.json().catch(() => null);
    const domains = Array.isArray(payload?.data) ? payload.data : [];
    const matched = domains.find((item: any) =>
      String(item?.name ?? '').toLowerCase() === senderDomain
    );

    response.status(200).json({
      configured: true,
      apiKeyPresent: true,
      apiKeyValid: true,
      senderFormatValid: true,
      senderDomain,
      senderDomainFound: Boolean(matched),
      senderDomainStatus: matched ? String(matched.status ?? 'unknown') : 'not_found',
      senderDomainVerified: String(matched?.status ?? '').toLowerCase() === 'verified',
      domains: domains.map((item: any) => ({
        name: String(item?.name ?? '').slice(0, 253),
        status: String(item?.status ?? 'unknown'),
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const unauthorized = /authentication required/i.test(message);
    response.status(unauthorized ? 401 : 500).json({
      error: unauthorized ? 'Authentication required.' : 'Unable to complete the Resend verification check.',
    });
  }
}

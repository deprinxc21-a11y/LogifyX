import { getAuthenticatedUser, isAdminEmail } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

export default async function handler(request: Request, response: ApiResponse) {
  if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
  try {
    const user = await getAuthenticatedUser(request);
    if (!isAdminEmail(user.email)) { response.status(403).json({ error: 'Administrator access required.' }); return; }
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.RESEND_FROM_EMAIL?.trim();
    if (!apiKey || !from) { response.status(503).json({ sent: false, error: 'Resend API key or sender address is not configured.' }); return; }
    const sender = from.match(/<([^<>]+)>/)?.[1] ?? from;
    const senderDomain = sender.includes('@') ? sender.split('@').pop()!.toLowerCase().trim() : '';
    if (!senderDomain || !/^[a-z0-9.-]+$/.test(senderDomain)) { response.status(503).json({ sent: false, error: 'The configured Resend sender address is invalid.' }); return; }
    const domainsResponse = await fetch('https://api.resend.com/domains', { headers: { Authorization: 'Bearer ' + apiKey, Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!domainsResponse.ok) { response.status(502).json({ sent: false, providerStatus: domainsResponse.status, error: 'Resend could not verify the sender domain.' }); return; }
    const domainsPayload: any = await domainsResponse.json().catch(() => null);
    const domain = (Array.isArray(domainsPayload?.data) ? domainsPayload.data : []).find((item: any) => String(item?.name ?? '').toLowerCase() === senderDomain);
    if (String(domain?.status ?? '').toLowerCase() !== 'verified') { response.status(409).json({ sent: false, senderDomain, domainStatus: String(domain?.status ?? 'not_found'), error: 'The configured sender domain is not verified in Resend. No test email was sent.' }); return; }
    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: ['deprinxc27@gmail.com'], subject: 'LogifyX refund email delivery test', html: '<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172940"><h2>LogifyX email test</h2><p>This tests the refund notification email service. No order was cancelled, no refund was created, and no wallet balance was changed.</p></div>' }),
      signal: AbortSignal.timeout(15000),
    });
    const payload: any = await sent.json().catch(() => null);
    if (!sent.ok) { response.status(502).json({ sent: false, providerStatus: sent.status, error: String(payload?.message ?? payload?.error ?? 'Resend rejected the test email.') }); return; }
    response.status(200).json({ sent: true, recipient: 'deprinxc27@gmail.com', providerMessageId: String(payload?.id ?? ''), providerStatus: sent.status, message: 'Resend accepted the test email. Check the inbox and spam folder to confirm delivery.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const unauthorized = /authentication required/i.test(message);
    response.status(unauthorized ? 401 : 500).json({ sent: false, error: unauthorized ? 'Authentication required.' : 'Unable to complete the Resend test email.' });
  }
}
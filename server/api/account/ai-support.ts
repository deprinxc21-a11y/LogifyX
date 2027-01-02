import { getAuthenticatedUser } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

function answerQuestion(question: string): string {
  const q = question.toLowerCase();
  const lines: string[] = [];
  if (/payment|paid|transfer|opay|deposit|top.?up/.test(q)) {
    lines.push('PAYMENTS & WALLET', 'LogifyX wallet funding is verified manually. After making your OPay transfer, submit the transfer reference in the wallet funding section and allow the team to verify it. Do not send your payment PIN or OTP to anyone.');
  } else if (/wallet|balance|bonus|promo/.test(q)) {
    lines.push('WALLET', 'Sign in and open Account → Wallet to view your available balance and transaction history. Promotional credits, where applicable, are separate from withdrawable wallet funds.');
  } else if (/order|purchase|status|tracking|delivery/.test(q)) {
    lines.push('ORDERS', 'Sign in and open Account → Orders to check your order status. Digital fulfilment and supplier services can take different amounts of time. If an order is delayed, send the order reference and a short description to human support.');
  } else if (/download|file|delivery|access/.test(q)) {
    lines.push('DIGITAL DOWNLOADS', 'Open Account → Orders, select the completed purchase and use its download option if one is available. If the download is missing or fails, send the order reference to human support.');
  } else if (/refund|cancel|reverse/.test(q)) {
    lines.push('REFUNDS', 'Open the relevant order in your account and use the refund-request option if it is available. Refunds are reviewed by the LogifyX team; please do not share payment PINs or OTPs.');
  } else if (/number|sms|otp|esim/.test(q)) {
    lines.push('VIRTUAL NUMBERS & eSIM', 'Open the relevant service from the marketplace and check its order history in your account. If activation or delivery is delayed, send the order reference and service name to human support.');
  } else if (/boost|social|followers|views|likes/.test(q)) {
    lines.push('SOCIAL MEDIA SERVICES', 'Open your account order history to check the current service status. Delivery speed depends on the selected service. If the status appears stuck, share the order reference with human support.');
  } else {
    lines.push('LOGIFYX SUPPORT', 'I can help with wallet funding, payments, orders, digital downloads, refunds, virtual numbers, eSIM and social-media services. Please include the service or order reference in your question where possible.');
  }
  lines.push('', 'If this does not resolve your issue, use “Send a message to a human support agent” below. A support agent can review your account-specific case.');
  return lines.join('\n');
}

export default async function handler(request: Request, response: ApiResponse) {
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  try {
    await getAuthenticatedUser(request);
    const body = await request.json().catch(() => ({})) as { question?: unknown };
    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 700) : '';
    if (question.length < 3) {
      response.status(400).json({ error: 'Enter a support question of at least 3 characters.' });
      return;
    }
    response.status(200).json({ answer: answerQuestion(question), source: 'logifyx_support_guide' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Authentication failed.';
    response.status(401).json({ error: message });
  }
}

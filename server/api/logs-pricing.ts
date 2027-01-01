import { getRecord, TABLES } from './_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
};

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'no-store, max-age=0');
  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  try {
    const setting = await getRecord<any>(TABLES.providerOrders, 'pc_margin_logs');
    const marginPercent = setting?.scope === 'logs_margin' && Number.isFinite(Number(setting.marginPercent))
      ? Number(setting.marginPercent) : 35;
    response.status(200).json({ marginPercent });
  } catch {
    response.status(503).json({ error: 'Social Logs pricing is temporarily unavailable.' });
  }
}

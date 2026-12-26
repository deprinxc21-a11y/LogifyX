import { createRecord, getRecord, requireAdmin, updateRecord, TABLES } from '../_lib/appwrite.js';

const SETTINGS_ID = 'esim_pricing_settings';
const FX_URL = 'https://open.er-api.com/v6/latest/USD';

async function getLiveRate() {
  const response = await fetch(FX_URL, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Live exchange-rate service is temporarily unavailable.');
  const data = await response.json() as { result?: string; rates?: Record<string, number>; time_last_update_utc?: string };
  const rate = Number(data.rates?.NGN);
  if (data.result !== 'success' || !Number.isFinite(rate) || rate <= 0) throw new Error('Live NGN exchange rate is unavailable.');
  return { rate, updatedAt: data.time_last_update_utc ?? null };
}

export default async function handler(request: Request, response: any) {
  if (request.method !== 'GET' && request.method !== 'PATCH') {
    response.setHeader('Allow', 'GET, PATCH');
    return response.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const admin = await requireAdmin(request);
    const saved = await getRecord(TABLES.providerOrders, SETTINGS_ID);

    if (request.method === 'GET') {
      let live: { rate: number; updatedAt: string | null } | null = null;
      let liveError: string | null = null;
      try { live = await getLiveRate(); } catch (error) { liveError = error instanceof Error ? error.message : 'Live rate unavailable.'; }
      const override = Number(saved?.exchangeRateOverrideNgnPerUsd);
      const hasOverride = Number.isFinite(override) && override > 0;
      return response.status(200).json({
        settings: {
          marginPercent: saved?.kind === 'esim_pricing_settings' && Number.isFinite(Number(saved.marginPercent)) ? Number(saved.marginPercent) : null,
          exchangeRateOverrideNgnPerUsd: hasOverride ? override : null,
          exchangeRateNgnPerUsd: hasOverride ? override : live?.rate ?? null,
          exchangeRateMode: hasOverride ? 'manual_override' : 'live_reference',
          exchangeRateSource: hasOverride ? 'Admin manual override' : 'ExchangeRate-API open endpoint · USD/NGN reference rate',
          exchangeRateUpdatedAt: hasOverride ? saved?.updatedAt ?? null : live?.updatedAt ?? null,
          liveRateNgnPerUsd: live?.rate ?? null,
          liveRateError: liveError,
          updatedAt: saved?.updatedAt ?? null,
          updatedBy: saved?.updatedBy ?? null,
        },
      });
    }

    const body = await request.json() as Record<string, unknown>;
    const margin = Number(body.marginPercent);
    if (!Number.isFinite(margin) || margin < 0 || margin > 99.99) {
      return response.status(400).json({ error: 'Profit margin must be between 0% and 99.99%.' });
    }
    let override: number | null = null;
    if (body.exchangeRateOverrideNgnPerUsd !== null && body.exchangeRateOverrideNgnPerUsd !== '') {
      override = Number(body.exchangeRateOverrideNgnPerUsd);
      if (!Number.isFinite(override) || override <= 0 || override > 100000) {
        return response.status(400).json({ error: 'Enter a valid manual USD/NGN exchange rate, or clear the override to use the live reference rate.' });
      }
    }
    const patch = {
      marginPercent: margin,
      exchangeRateOverrideNgnPerUsd: override,
      updatedAt: new Date().toISOString(),
      updatedBy: admin.email,
    };
    if (saved) await updateRecord(TABLES.providerOrders, SETTINGS_ID, patch);
    else await createRecord(TABLES.providerOrders, SETTINGS_ID, { ...patch, kind: 'esim_pricing_settings' });
    return response.status(200).json({ ok: true, settings: patch });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'eSIM pricing settings could not be saved.';
    const status = /Authentication required/i.test(message) ? 401 : /Administrator access required/i.test(message) ? 403 : 500;
    return response.status(status).json({ error: status === 500 ? 'eSIM pricing settings could not be loaded or saved.' : message });
  }
}

import { createRecord, getRecord, updateRecord, requireAdmin, TABLES, type StoredRecord } from '../../_lib/appwrite.js';

type Res = { status:(code:number)=>Res; json:(body:unknown)=>void };
type Settings = StoredRecord & {
  kind: string;
  marginPercent: number;
  exchangeRateOverrideNgnPerUsd: number | null;
  updatedAt?: string;
  updatedBy?: string;
};

const SETTINGS_ID = 'esim_pricing_settings';
const DEFAULT_MARGIN = 25;

async function getLiveUsdNgn(): Promise<{ rate:number; updatedAt:string; source:string }> {
  const response = await fetch('https://open.er-api.com/v6/latest/USD', {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Live exchange-rate provider is unavailable.');
  const payload = await response.json() as { result?:string; time_last_update_utc?:string; rates?:Record<string,number> };
  const rate = Number(payload.rates?.NGN);
  if (payload.result !== 'success' || !Number.isFinite(rate) || rate <= 0) {
    throw new Error('Live USD/NGN reference rate is unavailable.');
  }
  return { rate, updatedAt: payload.time_last_update_utc || new Date().toISOString(), source: 'open.er-api.com' };
}

export default async function handler(request:Request, response:Res) {
  try {
    const admin = await requireAdmin(request);
    if (request.method !== 'GET' && request.method !== 'PATCH') {
      response.status(405).json({ error:'Method not allowed.' }); return;
    }

    let settings = await getRecord<Settings>(TABLES.providerOrders, SETTINGS_ID);
    if (request.method === 'PATCH') {
      const body = await request.json() as Record<string, unknown>;
      const margin = Number(body.marginPercent);
      const override = body.exchangeRateOverrideNgnPerUsd == null || body.exchangeRateOverrideNgnPerUsd === ''
        ? null : Number(body.exchangeRateOverrideNgnPerUsd);
      if (!Number.isFinite(margin) || margin < 0 || margin >= 100) {
        response.status(400).json({ error:'Profit margin must be at least 0% and below 100%.' }); return;
      }
      if (override !== null && (!Number.isFinite(override) || override <= 0 || override > 10000000)) {
        response.status(400).json({ error:'Enter a valid positive USD/NGN exchange-rate override.' }); return;
      }
      const now = new Date().toISOString();
      const patch = {
        kind:'esim_pricing_settings',
        marginPercent:margin,
        exchangeRateOverrideNgnPerUsd:override,
        updatedAt:now,
        updatedBy:admin.$id,
      };
      if (settings) settings = await updateRecord(TABLES.providerOrders, SETTINGS_ID, patch) as Settings;
      else {
        await createRecord(TABLES.providerOrders, SETTINGS_ID, { id:SETTINGS_ID, ...patch, userId:'admin', status:'active', createdAt:now });
        settings = { id:SETTINGS_ID, ...patch };
      }
    }

    settings = settings?.kind === 'esim_pricing_settings' ? settings : null;
    let liveRate: { rate:number; updatedAt:string; source:string } | null = null;
    let liveRateError = '';
    try { liveRate = await getLiveUsdNgn(); }
    catch (error) { liveRateError = error instanceof Error ? error.message : 'Live rate unavailable.'; }

    const override = settings?.exchangeRateOverrideNgnPerUsd ?? null;
    const effectiveRate = override ?? liveRate?.rate ?? null;
    response.status(200).json({
      settings: {
        marginPercent: settings?.marginPercent ?? DEFAULT_MARGIN,
        exchangeRateOverrideNgnPerUsd: override,
        exchangeRateNgnPerUsd: effectiveRate,
        exchangeRateMode: override !== null ? 'manual_override' : 'live_reference',
        exchangeRateSource: override !== null ? 'Admin manual override' : liveRate?.source ?? 'Unavailable',
        exchangeRateUpdatedAt: override !== null ? settings?.updatedAt ?? null : liveRate?.updatedAt ?? null,
        liveRateError: override === null ? liveRateError : '',
        updatedAt: settings?.updatedAt ?? null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'eSIM pricing request failed.';
    const status = message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 400;
    response.status(status).json({ error:message });
  }
}

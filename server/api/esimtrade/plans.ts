import { getRecord, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type VercelResponse = {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

type PricingSettings = StoredRecord & {
  kind?: string;
  marginPercent?: number;
  exchangeRateOverrideNgnPerUsd?: number | null;
};

async function resolveUsdNgn(settings: PricingSettings | null) {
  const override = settings?.exchangeRateOverrideNgnPerUsd;
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) return override;
  const response = await fetch('https://open.er-api.com/v6/latest/USD', {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Live USD/NGN reference rate unavailable.');
  const data = await response.json() as { result?: string; rates?: Record<string, number> };
  const rate = Number(data.rates?.NGN);
  if (data.result !== 'success' || !Number.isFinite(rate) || rate <= 0) throw new Error('Live USD/NGN reference rate unavailable.');
  return rate;
}

export default async function esimtradePlans(request: Request, response: VercelResponse) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const accessCode = process.env.ESIMTRADE_ACCESS_CODE;
  const secretKey = process.env.ESIMTRADE_SECRET_KEY;
  const baseUrl = (process.env.ESIMTRADE_BASE_URL || 'https://api.esimtrade.com/api/v1').replace(/\/+$/, '');

  if (!accessCode || !secretKey) {
    response.status(503).json({ error: 'eSIM catalogue is not configured yet.' });
    return;
  }

  try {
    const upstream = await fetch(`${baseUrl}/portal/plans`, {
      method: 'GET',
      headers: { 'x-access-code': accessCode, 'x-secret-key': secretKey, accept: 'application/json' },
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
    const sourceRows = Array.isArray(raw) ? raw : Array.isArray(raw?.plans) ? raw.plans : raw ? [raw] : [];
    // eSIMTrade's live reseller response groups thousands of packages under packageList.
    // Flatten it so each customer-facing card maps to one purchasable supplier slug.
    const sourcePlans = sourceRows.flatMap((row: any) => Array.isArray(row?.packageList)
      ? row.packageList.map((plan: any) => ({
          ...plan,
          locationName: plan.locationName ?? plan.locationNetworkList?.[0]?.locationName ?? row.locationName ?? row.name,
          locationCode: plan.locationCode ?? plan.location ?? row.locationCode ?? '',
        }))
      : [row]);
    let marginPercent: number | null = 35;
    let rate: number | null = null;
    let pricingError = '';
    try {
      const saved = await getRecord<PricingSettings>(TABLES.providerOrders, 'esim_pricing_settings');
      if (saved?.kind === 'esim_pricing_settings' && Number.isFinite(Number(saved.marginPercent))) {
        marginPercent = Math.min(99.99, Math.max(0, Number(saved.marginPercent)));
      }
      rate = await resolveUsdNgn(saved?.kind === 'esim_pricing_settings' ? saved : null);
    } catch (error) {
      pricingError = error instanceof Error ? error.message : 'Naira pricing is temporarily unavailable.';
    }

    const plans = sourcePlans.map((plan: any) => {
      const currency = String(plan.currencyCode ?? plan.currency ?? '').toUpperCase();
      // eSIMTrade documents price as the reseller-account price charged on purchase.
      // retailPrice is a suggested retail reference, not LogifyX's acquisition cost.
      const supplierPrice = Number(plan.price);
      const priceNgn = marginPercent !== null && marginPercent < 100 && currency === 'USD' && Number.isFinite(supplierPrice) && supplierPrice > 0 && rate
        ? Math.ceil((supplierPrice * rate) / (1 - marginPercent / 100))
        : null;
      return { ...plan, retailPriceNgn: priceNgn, pricingMarginPercent: marginPercent };
    });

    response.setHeader('Cache-Control', 'private, no-store');
    response.status(200).json({
      plans,
      pricing: { currency: 'NGN', marginPercent, exchangeRateNgnPerUsd: rate, available: rate !== null && marginPercent !== null, marginConfigured: marginPercent !== null, error: pricingError || (marginPercent === null ? 'The default eSIM profit margin is 35%; Admin can adjust it in Price Controls.' : '') },
    });
  } catch {
    response.status(502).json({ error: 'Unable to reach the eSIM provider. Please try again.' });
  }
}

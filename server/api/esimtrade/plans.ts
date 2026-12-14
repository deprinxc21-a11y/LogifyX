import { TABLES, type StoredRecord } from '../_lib/appwrite.js';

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

async function loadPricingSettings(): Promise<PricingSettings | null> {
  const endpoint = (process.env.APPWRITE_ENDPOINT || '').replace(/\/+$/, '');
  const projectId = process.env.APPWRITE_PROJECT_ID;
  const apiKey = process.env.APPWRITE_API_KEY;
  if (!endpoint || !projectId || !apiKey) {
    throw new Error('Appwrite server configuration is incomplete.');
  }

  const url = `${endpoint}/tablesdb/logifyx/tables/${encodeURIComponent(TABLES.providerOrders)}/rows/${encodeURIComponent('esim_pricing_settings')}`;
  const result = await fetch(url, {
    method: 'GET',
    headers: {
      accept: 'application/json',
      'X-Appwrite-Project': projectId,
      'X-Appwrite-Key': apiKey,
    },
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  });

  if (result.status === 404) return null;
  if (!result.ok) {
    throw new Error(`Appwrite pricing settings request failed with HTTP ${result.status}.`);
  }

  const row = await result.json() as Record<string, any>;
  let payload: Record<string, any> = {};
  try {
    payload = JSON.parse(String(row.payload ?? '{}'));
  } catch {
    throw new Error('Appwrite pricing settings row contains invalid payload JSON.');
  }
  return {
    ...payload,
    ...(row.balanceKobo !== undefined ? { balanceKobo: Number(row.balanceKobo) } : {}),
    id: String(row.$id ?? row.id ?? 'esim_pricing_settings'),
  } as PricingSettings;
}

async function resolveUsdNgn(settings: PricingSettings | null) {
  const override = settings?.exchangeRateOverrideNgnPerUsd;
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) return override;

  const sources = [
    {
      url: 'https://open.er-api.com/v6/latest/USD',
      parse: (data: any) => data?.result === 'success' ? Number(data.rates?.NGN) : NaN,
    },
    {
      url: 'https://open-rates.currencyfreaks.com/rates',
      parse: (data: any) => String(data?.base || '').toUpperCase() === 'USD' ? Number(data.rates?.NGN) : NaN,
    },
  ];

  for (const source of sources) {
    try {
      const response = await fetch(source.url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
        cache: 'no-store',
      });
      if (!response.ok) continue;
      const data = await response.json();
      const rate = source.parse(data);
      if (Number.isFinite(rate) && rate > 0) return rate;
    } catch {
      // Try the next independent reference-rate source.
    }
  }

  throw new Error('Live USD/NGN reference rate unavailable from all sources.');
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
    const sourceGroups: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.plans) ? raw.plans : raw ? [raw] : [];
    const sourcePlans = sourceGroups.flatMap((group: any) => {
      if (!Array.isArray(group?.packageList)) return [group];
      const { packageList, ...groupDetails } = group;
      return packageList.map((plan: any) => ({ ...groupDetails, ...plan }));
    });
    let marginPercent = 25;
    let rate: number | null = null;
    let pricingError = '';
    let settingsError = '';
    let saved: PricingSettings | null = null;

    try {
      saved = await loadPricingSettings();
      if (saved?.kind === 'esim_pricing_settings' && Number.isFinite(Number(saved.marginPercent))) {
        marginPercent = Math.min(99.99, Math.max(0, Number(saved.marginPercent)));
      }
    } catch (error) {
      settingsError = error instanceof Error ? error.message : 'Saved eSIM pricing settings could not be loaded.';
      console.error('[eSIM pricing] Direct Appwrite settings lookup failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        errorMessage: settingsError,
      });
    }

    try {
      rate = await resolveUsdNgn(saved?.kind === 'esim_pricing_settings' ? saved : null);
    } catch (error) {
      pricingError = error instanceof Error ? error.message : 'Naira pricing is temporarily unavailable.';
    }
    if (!pricingError && settingsError) {
      pricingError = 'Using the built-in 25% margin because saved eSIM pricing settings could not be loaded.';
    }

    const plans = sourcePlans.map((plan: any) => {
      const currency = String(plan.currencyCode ?? plan.currency ?? '').toUpperCase();
      // eSIMTrade documents `price` as the reseller-account price charged on purchase.
      // It is a useful draft-pricing cost basis, but an NGN conversion is an estimate;
      // actual COGS must be reconciled against the provider's order/wallet transaction.
      // packageCode and slug are the documented identifiers for later purchase requests.
      const accountPrice = Number(plan.price);
      const supplierProductId = String(plan.packageCode ?? plan.slug ?? '').trim();
      const estimatedAccountCostNgn = currency === 'USD' && Number.isFinite(accountPrice) && accountPrice > 0 && rate
        ? Math.ceil(accountPrice * rate)
        : null;
      const priceNgn = estimatedAccountCostNgn !== null && supplierProductId
        ? Math.ceil(estimatedAccountCostNgn / (1 - marginPercent / 100))
        : null;
      return {
        ...plan,
        supplierSource: 'eSIMTrade',
        supplierProductId,
        pricingSource: 'supplier_account_catalogue',
        costStatus: 'estimated_account_rate',
        automaticMarginEligible: priceNgn !== null,
        estimatedAccountCostNgn,
        retailPriceNgn: priceNgn,
        pricingMarginPercent: marginPercent,
      };
    });

    response.setHeader('Cache-Control', 'private, no-store');
    response.status(200).json({
      plans,
      pricing: { currency: 'NGN', marginPercent, exchangeRateNgnPerUsd: rate, available: rate !== null, settingsLoaded: !settingsError, error: pricingError },
    });
  } catch {
    response.status(502).json({ error: 'Unable to reach the eSIM provider. Please try again.' });
  }
}

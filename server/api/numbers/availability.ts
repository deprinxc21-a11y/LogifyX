import { getRecord, TABLES } from '../_lib/appwrite.js';
type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
const BASE_URL = 'https://api.xclusiveplugs.com/api/v1';
const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
const money = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : 0;
const retailPrice = (value: unknown, markup: number) => { const cost=money(value); return cost>0 ? Math.ceil(cost*(1+markup/100)) : 0; };
const failure = (reason: string, message: string, extra: Record<string, unknown> = {}) => ({ available: false, reason, message, servers: [], alternatives: [], ...extra });

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'no-store, max-age=0');
  if (request.method !== 'GET') { response.status(405).json(failure('INVALID_REQUEST', 'Method not allowed.')); return; }
  const url = new URL(request.url, 'https://logifyx.vercel.app');
  const country = url.searchParams.get('country')?.trim() || '';
  const service = url.searchParams.get('service')?.trim() || '';
  if (!country || !service) { response.status(200).json(failure('INVALID_REQUEST', 'Choose a country and service to check availability.')); return; }
  const serverId = url.searchParams.get('serverId') === '2' || url.searchParams.get('server') === 'logifyx:2' ? '2' : '1';
  const marginRecord = await getRecord<any>(TABLES.providerOrders, 'pc_margin_numbers').catch(() => null);
  const marginPercent = marginRecord?.scope === 'numbers_margin' ? Number(marginRecord.marginPercent) : 35;
  if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 99.99) { response.status(200).json(failure('PRICING_NOT_CONFIGURED', 'Number pricing is being configured. Please try again later.')); return; }
  if (serverId === '2') {
    const key = process.env.SUREPLUGLOGS_API_KEY?.trim();
    if (!key) { response.status(503).json(failure('PROVIDER_DOWN', 'Server 2 is temporarily unavailable.')); return; }
    try {
      const getPayload = async (path: string) => {
        const upstream = await fetch('https://surepluglogs.com/api/v1/' + path + (path.includes('?') ? '&' : '?') + 'api_key=' + encodeURIComponent(key), { headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(12000) });
        const raw = await upstream.text();
        if (new TextEncoder().encode(raw).byteLength > 256 * 1024) throw new Error('INVALID_RESPONSE');
        let data: any; try { data = JSON.parse(raw); } catch { throw new Error('INVALID_RESPONSE'); }
        const token = typeof data === 'string' ? data.trim() : String(data?.error ?? data?.message ?? '');
        if (['BAD_KEY','NO_NUMBERS','NO_BALANCE','NO_ACTIVATION'].includes(token.toUpperCase())) throw new Error(token.toUpperCase());
        if (!upstream.ok || data == null || data?.success === false) throw new Error('INVALID_RESPONSE');
        return data;
      };
      const rows = (value: any): any[] => {
        if (Array.isArray(value)) return value;
        if (!value || typeof value !== 'object') return [];
        for (const k of ['data','result','countries','services','items','results']) { const found = rows(value[k]); if (found.length || Array.isArray(value[k])) return found; }
        return [];
      };
      const val = (row: any, keys: string[]) => { for (const k of keys) if (row?.[k] !== undefined && row?.[k] !== null && String(row[k]).trim() !== '') return row[k]; return undefined; };
      const countryPayload = await getPayload('countries');
      const countryRows = rows(countryPayload);
      const countryRow = countryRows.find((r: any) => ['id','country_id','iso','iso2','iso3','short','code','name','country'].some(k => normalize(r?.[k]) === normalize(country)));
      if (!countryRow) { response.status(200).json(failure('NO_STOCK', 'This country is not currently supported by Server 2.', { country, serverId: 2 })); return; }
      const countryId = val(countryRow, ['id','country_id','country']);
      const countryName = String(val(countryRow, ['name','country_name','country']) ?? country);
      if (countryId === undefined) throw new Error('SCHEMA_UNVERIFIED');
      const servicePayload = await getPayload('services?country=' + encodeURIComponent(String(countryId)));
      const serviceRows = rows(servicePayload);
      const serviceRow = serviceRows.find((r: any) => ['id','service_id','service','code','name','service_name','title'].some(k => normalize(r?.[k]) === normalize(service)));
      if (!serviceRow) { response.status(200).json(failure('NO_STOCK', 'This service is not listed for the selected country on Server 2.', { country: countryName, countryId: String(countryId), service, serverId: 2 })); return; }
      const serviceId = val(serviceRow, ['id','service_id','service','code']);
      const serviceName = String(val(serviceRow, ['name','service_name','title','service']) ?? service);
      const rawPrice = val(serviceRow, ['price','cost','rate','amount']);
      const rawStock = val(serviceRow, ['stock','count','quantity','available_quantity','available']);
      const currency = String(val(serviceRow, ['currency','currency_code']) ?? '').trim().toUpperCase();
      const providerPrice = Number(rawPrice), stock = Number(rawStock);
      if (serviceId === undefined || rawPrice === undefined || rawStock === undefined || !Number.isFinite(providerPrice) || providerPrice <= 0 || !Number.isFinite(stock) || stock < 0 || currency !== 'NGN') throw new Error('SCHEMA_UNVERIFIED');
      if (stock < 1) { response.status(200).json(failure('NO_STOCK', 'No Server 2 numbers are currently available for this country and service.', { country: countryName, countryId: String(countryId), service: serviceName, serviceId: String(serviceId), serverId: 2 })); return; }
      const price = retailPrice(providerPrice, marginPercent);
      response.status(200).json({ available: true, reason: null, country: countryName, countryId: String(countryId), service: serviceName, serviceId: String(serviceId), servers: [{ id: 'logifyx:2', provider: 'logifyx', name: 'LogifyX Server 2', serverId: 2, available: true, enabled: true, disabled: false, stock, price, currency: 'NGN', speed: 'Instant', successRate: null }], selectedServerId: 'logifyx:2', count: stock, price, currency: 'NGN', alternatives: [] });
    } catch (error: any) {
      const code = String(error?.message || 'PROVIDER_DOWN').toUpperCase();
      const reason = code === 'NO_NUMBERS' ? 'NO_STOCK' : code === 'SCHEMA_UNVERIFIED' ? 'PROVIDER_SCHEMA_UNVERIFIED' : code === 'BAD_KEY' ? 'BAD_KEY' : 'PROVIDER_DOWN';
      response.status(code === 'NO_NUMBERS' ? 200 : 503).json(failure(reason, code === 'NO_NUMBERS' ? 'No Server 2 numbers are currently available.' : code === 'BAD_KEY' ? 'Server 2 authentication failed. Please contact support.' : code === 'SCHEMA_UNVERIFIED' ? 'Server 2 price, currency or stock data could not be verified.' : 'Server 2 availability could not be verified. Please try again shortly.', { serverId: 2, providerCode: ['BAD_KEY','NO_BALANCE','NO_ACTIVATION','NO_NUMBERS'].includes(code) ? code : undefined }));
    }
    return;
  }
  const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if (!apiKey) { response.status(200).json(failure('PROVIDER_DOWN', 'Number provider is not configured. Please try again later.')); return; }
  const headers = { Accept: 'application/json', Authorization: `Bearer ${apiKey}` };
  const getJson = async (path: string) => {
    const upstream = await fetch(BASE_URL + path, { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) });
    const payload: any = await upstream.json().catch(() => null);
    if (upstream.status === 409 && String(payload?.code || '').toUpperCase() === 'NUMBER_OUT_OF_STOCK') return { __outOfStock: true, payload };
    if (!upstream.ok || !payload || payload.success === false) {
      const error: any = new Error(String(payload?.message || 'Provider request failed.'));
      error.status = upstream.status; error.code = String(payload?.code || '').toUpperCase();
      throw error;
    }
    return payload;
  };
  try {
    const countriesPayload: any = await getJson('/numbers/countries' + (false ? '?server_id=2' : ''));
    const countries = Array.isArray(countriesPayload?.data) ? countriesPayload.data : [];
    const countryRow = countries.find((row: any) => String(row.id) === country || normalize(row.short) === normalize(country) || normalize(row.name) === normalize(country));
    if (!countryRow) { response.status(200).json(failure('NO_STOCK', 'This country is not currently supported by the number provider.', { country, service })); return; }

    const servicesPayload: any = await getJson('/numbers/services?' + (false ? 'server_id=2&' : '') + 'country_id=' + encodeURIComponent(String(countryRow.id)));
    const serviceRows = Array.isArray(servicesPayload?.data) ? servicesPayload.data : [];
    const serviceRow = serviceRows.find((row: any) => String(row.service_id) === service || normalize(row.service_name) === normalize(service));
    if (!serviceRow) {
      const alternatives: any[] = [];
      for (const candidate of countries) {
        if (String(candidate.id) === String(countryRow.id) || alternatives.length >= 3) continue;
        try {
          const list: any = await getJson('/numbers/services?' + (false ? 'server_id=2&' : '') + 'country_id=' + encodeURIComponent(String(candidate.id)));
          const rows = Array.isArray(list?.data) ? list.data : [];
          const match = rows.find((row: any) => String(row.service_id) === service || normalize(row.service_name) === normalize(service));
          if (!match) continue;
          const q: any = await getJson('/numbers/quote?' + (false ? 'server_id=2&' : '') + 'country_id=' + encodeURIComponent(String(candidate.id)) + '&service_id=' + encodeURIComponent(String(match.service_id)));
          if (q.__outOfStock) continue;
          const d = q?.data ?? q;
          const stock = Math.max(0, Number(d.available_quantity) || 0);
          if (stock > 0) alternatives.push({ id: String(candidate.id), name: String(candidate.name), stock, price: retailPrice(d.price, marginPercent) });
        } catch { /* skip unavailable alternatives; never invent stock */ }
      }
      response.status(200).json(failure('NO_STOCK', 'This service is not listed for the selected country right now.', {
        country: countryRow.name, countryId: String(countryRow.id), service, alternatives
      }));
      return;
    }

    const quotePath = '/numbers/quote?' + (false ? 'server_id=2&' : '') + 'country_id=' + encodeURIComponent(String(countryRow.id)) + '&service_id=' + encodeURIComponent(String(serviceRow.service_id));
    const quote: any = await getJson(quotePath);
    if (quote.__outOfStock) {
      const alternatives: any[] = [];
      for (const candidate of countries) {
        if (String(candidate.id) === String(countryRow.id) || alternatives.length >= 3) continue;
        try {
          const list: any = await getJson('/numbers/services?' + (false ? 'server_id=2&' : '') + 'country_id=' + encodeURIComponent(String(candidate.id)));
          const rows = Array.isArray(list?.data) ? list.data : [];
          const match = rows.find((row: any) => normalize(row.service_name) === normalize(serviceRow.service_name) || String(row.service_id) === String(serviceRow.service_id));
          if (!match) continue;
          const q: any = await getJson('/numbers/quote?' + (false ? 'server_id=2&' : '') + 'country_id=' + encodeURIComponent(String(candidate.id)) + '&service_id=' + encodeURIComponent(String(match.service_id)));
          if (q.__outOfStock) continue;
          const d = q?.data ?? q;
          const stock = Math.max(0, Number(d.available_quantity) || 0);
          if (stock > 0) alternatives.push({ id: String(candidate.id), name: String(candidate.name), stock, price: retailPrice(d.price, marginPercent) });
        } catch { /* skip an unavailable alternative; never invent stock */ }
      }
      response.status(200).json(failure('NO_STOCK', 'No numbers are available for this country and service right now.', {
        country: countryRow.name, countryId: String(countryRow.id), service: serviceRow.service_name,
        serviceId: String(serviceRow.service_id), alternatives
      }));
      return;
    }
    const result = quote?.data ?? quote;
    const count = Math.max(0, Number(result.available_quantity) || 0);
    if (count < 1) {
      const alternatives: any[] = [];
      for (const candidate of countries) {
        if (String(candidate.id) === String(countryRow.id) || alternatives.length >= 3) continue;
        try {
          const list: any = await getJson('/numbers/services?' + (false ? 'server_id=2&' : '') + 'country_id=' + encodeURIComponent(String(candidate.id)));
          const rows = Array.isArray(list?.data) ? list.data : [];
          const match = rows.find((row: any) => normalize(row.service_name) === normalize(serviceRow.service_name) || String(row.service_id) === String(serviceRow.service_id));
          if (!match) continue;
          const q: any = await getJson('/numbers/quote?' + (false ? 'server_id=2&' : '') + 'country_id=' + encodeURIComponent(String(candidate.id)) + '&service_id=' + encodeURIComponent(String(match.service_id)));
          if (q.__outOfStock) continue;
          const d = q?.data ?? q;
          const stock = Math.max(0, Number(d.available_quantity) || 0);
          if (stock > 0) alternatives.push({ id: String(candidate.id), name: String(candidate.name), stock, price: retailPrice(d.price, marginPercent) });
        } catch { /* skip unavailable alternatives; never invent stock */ }
      }
      response.status(200).json(failure('NO_STOCK', 'No numbers are available for this country and service right now.', {
        country: countryRow.name, countryId: String(countryRow.id), service: serviceRow.service_name,
        serviceId: String(serviceRow.service_id), alternatives
      }));
      return;
    }
    const providerPrice = money(result.price);
    if (!(providerPrice > 0) || String(result.currency || 'NGN').toUpperCase() !== 'NGN') {
      response.status(200).json(failure('PROVIDER_DOWN', 'The provider returned an invalid live price. Please try again later.'));
      return;
    }
    const customerPrice = retailPrice(providerPrice, marginPercent);
    response.status(200).json({
      available: true, reason: null, country: countryRow.name, countryId: String(countryRow.id),
      service: serviceRow.service_name, serviceId: String(serviceRow.service_id),
      servers: [
        { id: 'logifyx:1', provider: 'logifyx', name: 'LogifyX Server 1', serverId: 1, available: serverId === '1', enabled: serverId === '1', disabled: serverId !== '1', stock: serverId === '1' ? count : 0, price: serverId === '1' ? customerPrice : null, currency: 'NGN', speed: 'Instant', successRate: null },
        { id: 'logifyx:2', provider: 'logifyx', name: 'LogifyX Server 2', serverId: 2, available: false, enabled: false, disabled: true, stock: false ? count : 0, price: false ? customerPrice : null, currency: 'NGN', speed: 'Instant', successRate: null }
      ],
      selectedServerId: 'logifyx:' + serverId, count, price: customerPrice, currency: 'NGN',
      alternatives: []
    });
  } catch (error: any) {
    const message = String(error?.message || '');
    const code = String(error?.code || '').toUpperCase();
    const lowBalance = /insufficient|low.?balance|wallet.*(low|insufficient)|balance.*(low|insufficient)|not enough balance/i.test(message) || ['LOW_BALANCE','INSUFFICIENT_BALANCE'].includes(code);
    console.error('[LogifyX number availability]', { message, code, status: Number(error?.status)||0 });
    response.status(lowBalance ? 200 : 502).json(failure(lowBalance ? 'LOW_BALANCE' : (code || 'PROVIDER_DOWN'),
      lowBalance ? 'The provider wallet cannot cover this request. Please try again later.' : 'The number provider is temporarily unavailable. Please try again shortly.',
      { retryable: !lowBalance, providerStatus: Number(error?.status)||null, providerCode: code || null }));
  }
}

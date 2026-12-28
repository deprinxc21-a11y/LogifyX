import { getRecord, TABLES } from '../_lib/appwrite.js';
type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
const BASE_URL = 'https://api.xclusiveplugs.com/api/v1';
const SERVER_ID = '1';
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
  if(url.searchParams.get('serverId')==='2'||url.searchParams.get('server')==='logifyx:2'){
    response.status(200).json(failure('SERVER_2_DISABLED', 'LogifyX Server 2 is not yet available for purchases. Please select Server 1.'));
    return;
    const countries:Record<string,string>={'345':'United Kingdom','346':'Hong Kong','348':'Canada','350':'United States','352':'United States','353':'United States'};
    const countryId=country;const countryName=countries[countryId];const apiKey=process.env.SUREPLUGLOGS_API_KEY?.trim();
    if(!countryName){response.status(200).json(failure('NO_STOCK','This country is not supported on Server 2.'));return;}
    const rules:Record<string,Record<string,number>>={'United States':{'*':1215,'Whatsapp':1890,'WhatsApp':1890,'WhatsApp PREMIUM':4050,'Whatsapp Premium 2':4050,'WhatsApp STRONG':7155,'Telegram':2700,'Signal':1350,'Signal 2':1350,'Alibaba':1620,'AliExpress':1620},Canada:{Whatsapp:1890,WhatsApp:1890},'Hong Kong':{Reddit:1620,Telegram:4725,Whatsapp:13230,WhatsApp:13230},'United Kingdom':{Telegram:3240,TikTok:1620,Whatsapp:5265,WhatsApp:5265}};
    if(!apiKey){response.status(200).json(failure('PROVIDER_DOWN','Number provider is not configured.'));return;}
    try{
      const endpoint=new URL('https://surepluglogs.com/api/v1/services');endpoint.searchParams.set('api_key',apiKey);endpoint.searchParams.set('country',countryId);
      const upstream=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(12000)});const raw=await upstream.text();let data:any;try{data=JSON.parse(raw)}catch{data=null}
      if(!upstream.ok||!data||typeof data!=='object')throw new Error('catalogue unavailable');
      const source=data.data&&typeof data.data==='object'?data.data:data;const serviceName=String(source[service]||'');
      if(!serviceName){response.status(200).json(failure('NO_STOCK','This service is not listed for the selected country.',{country:countryName,service}));return;}
      const price=rules[countryName]?.[serviceName]??rules[countryName]?.[serviceName.trim()]??rules[countryName]?.['*'];
      if(!Number.isFinite(price)||Number(price)<=0){response.status(200).json(failure('PRICING_UNAVAILABLE','Pricing is not configured for this service.',{country:countryName,service:serviceName}));return;}
      response.status(200).json({available:true,reason:null,country:countryName,countryId,service:serviceName,serviceId:service,servers:[{id:'logifyx:2',provider:'logifyx',name:'LogifyX Server 2',serverId:2,available:true,enabled:true,stock:null,stockStatus:'confirmed_at_purchase',price:Number(price),currency:'NGN',speed:'Instant',successRate:null}],selectedServerId:'logifyx:2',count:null,price:Number(price),currency:'NGN',stockStatus:'confirmed_at_purchase',alternatives:[]});
    }catch{response.status(502).json(failure('PROVIDER_DOWN','Server 2 services could not be checked right now. Please retry.'));}
    return;
  }
  const marginRecord = await getRecord<any>(TABLES.providerOrders, 'pc_margin_numbers').catch(() => null);
  const marginPercent = marginRecord?.scope === 'numbers_margin' ? Number(marginRecord.marginPercent) : 35;
  if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 99.99) { response.status(200).json(failure('PRICING_NOT_CONFIGURED', 'Number pricing is being configured. Please try again later.')); return; }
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
    const countriesPayload: any = await getJson('/numbers/countries');
    const countries = Array.isArray(countriesPayload?.data) ? countriesPayload.data : [];
    const countryRow = countries.find((row: any) => String(row.id) === country || normalize(row.short) === normalize(country) || normalize(row.name) === normalize(country));
    if (!countryRow) { response.status(200).json(failure('NO_STOCK', 'This country is not currently supported by the number provider.', { country, service })); return; }

    const servicesPayload: any = await getJson('/numbers/services?country_id=' + encodeURIComponent(String(countryRow.id)));
    const serviceRows = Array.isArray(servicesPayload?.data) ? servicesPayload.data : [];
    const serviceRow = serviceRows.find((row: any) => String(row.service_id) === service || normalize(row.service_name) === normalize(service));
    if (!serviceRow) {
      const alternatives: any[] = [];
      for (const candidate of countries) {
        if (String(candidate.id) === String(countryRow.id) || alternatives.length >= 3) continue;
        try {
          const list: any = await getJson('/numbers/services?server_id=' + SERVER_ID + '&country_id=' + encodeURIComponent(String(candidate.id)));
          const rows = Array.isArray(list?.data) ? list.data : [];
          const match = rows.find((row: any) => String(row.service_id) === service || normalize(row.service_name) === normalize(service));
          if (!match) continue;
          const q: any = await getJson('/numbers/quote?country_id=' + encodeURIComponent(String(candidate.id)) + '&service_id=' + encodeURIComponent(String(match.service_id)));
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

    const quotePath = '/numbers/quote?server_id=' + SERVER_ID + '&country_id=' + encodeURIComponent(String(countryRow.id)) + '&service_id=' + encodeURIComponent(String(serviceRow.service_id));
    const quote: any = await getJson(quotePath);
    if (quote.__outOfStock) {
      const alternatives: any[] = [];
      for (const candidate of countries) {
        if (String(candidate.id) === String(countryRow.id) || alternatives.length >= 3) continue;
        try {
          const list: any = await getJson('/numbers/services?server_id=' + SERVER_ID + '&country_id=' + encodeURIComponent(String(candidate.id)));
          const rows = Array.isArray(list?.data) ? list.data : [];
          const match = rows.find((row: any) => normalize(row.service_name) === normalize(serviceRow.service_name) || String(row.service_id) === String(serviceRow.service_id));
          if (!match) continue;
          const q: any = await getJson('/numbers/quote?server_id=' + SERVER_ID + '&country_id=' + encodeURIComponent(String(candidate.id)) + '&service_id=' + encodeURIComponent(String(match.service_id)));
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
          const list: any = await getJson('/numbers/services?server_id=' + SERVER_ID + '&country_id=' + encodeURIComponent(String(candidate.id)));
          const rows = Array.isArray(list?.data) ? list.data : [];
          const match = rows.find((row: any) => normalize(row.service_name) === normalize(serviceRow.service_name) || String(row.service_id) === String(serviceRow.service_id));
          if (!match) continue;
          const q: any = await getJson('/numbers/quote?server_id=' + SERVER_ID + '&country_id=' + encodeURIComponent(String(candidate.id)) + '&service_id=' + encodeURIComponent(String(match.service_id)));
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
        { id: 'logifyx:1', provider: 'logifyx', name: 'LogifyX Server 1', serverId: 1, available: true, enabled: true, stock: count, price: customerPrice, currency: 'NGN', speed: 'Instant', successRate: null },
        { id: 'logifyx:2', provider: 'logifyx', name: 'LogifyX Server 2', serverId: 2, available: false, enabled: false, disabled: true, stock: 0, price: null, currency: 'NGN', status: 'unavailable', message: 'Service not available at the moment. Please try again later.' }
      ],
      selectedServerId: 'logifyx:1', count, price: customerPrice, currency: 'NGN',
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

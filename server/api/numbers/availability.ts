type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
const BASE_URL = 'https://api.xclusiveplugs.com/api/v1';
const SERVER_ID = '1';
const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'no-store, max-age=0');
  if (request.method !== 'GET') { response.status(405).json({ error: 'Method not allowed.' }); return; }
  const url = new URL(request.url);
  const country = url.searchParams.get('country')?.trim() || '';
  const service = url.searchParams.get('service')?.trim() || '';
  const type = (url.searchParams.get('type') || 'standard').trim().toLowerCase();
  if (!country || !service || type !== 'standard') { response.status(400).json({ error: 'Country, service and a supported number type are required.' }); return; }
  const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if (!apiKey) { response.status(503).json({ error: 'Number provider is not configured.' }); return; }
  const headers = { Accept: 'application/json', Authorization: `Bearer ${apiKey}` };
  try {
    const getJson = async (path: string) => {
      const upstream = await fetch(BASE_URL + path, { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) });
      const payload: any = await upstream.json().catch(() => null);
      if (!upstream.ok || !payload || payload.success === false) throw new Error(typeof payload?.message === 'string' ? payload.message : 'The number provider could not complete this request.');
      return payload;
    };
    const countries = await getJson('/numbers/countries?server_id=' + SERVER_ID);
    const countryRows = Array.isArray(countries?.data) ? countries.data : [];
    const countryRow = countryRows.find((row: any) => String(row.id) === country || normalize(row.short) === normalize(country) || normalize(row.name) === normalize(country));
    if (!countryRow) { response.status(200).json({ available: false, count: 0, alternatives: countryRows.slice(0, 4).map((row: any) => ({ id: String(row.id), name: String(row.name), flag: row.image || null })) }); return; }
    const services = await getJson('/numbers/services?server_id=' + SERVER_ID + '&country_id=' + encodeURIComponent(String(countryRow.id)));
    const serviceRows = Array.isArray(services?.data) ? services.data : [];
    const serviceRow = serviceRows.find((row: any) => String(row.service_id) === service || normalize(row.service_name) === normalize(service));
    if (!serviceRow) {
      response.status(200).json({ available: false, count: 0, country: countryRow.name, service, alternatives: serviceRows.slice(0, 5).map((row: any) => ({ id: String(row.service_id), name: String(row.service_name), price: Number(row.price) || null })) });
      return;
    }
    const quoteUrl = BASE_URL + '/numbers/quote?server_id=' + SERVER_ID + '&country_id=' + encodeURIComponent(String(countryRow.id)) + '&service_id=' + encodeURIComponent(String(serviceRow.service_id));
    const quoteResponse = await fetch(quoteUrl, { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) });
    const quote: any = await quoteResponse.json().catch(() => null);
    if (quoteResponse.status === 409 && String(quote?.code || '').toUpperCase() === 'NUMBER_OUT_OF_STOCK') {
      response.status(200).json({ available: false, count: 0, country: countryRow.name, countryId: String(countryRow.id), service: serviceRow.service_name, serviceId: String(serviceRow.service_id), alternatives: serviceRows.filter((row: any) => String(row.service_id) !== String(serviceRow.service_id)).slice(0, 5).map((row: any) => ({ id: String(row.service_id), name: String(row.service_name), price: Number(row.price) || null })) });
      return;
    }
    if (!quoteResponse.ok || !quote || quote.success === false) throw new Error(typeof quote?.message === 'string' ? quote.message : 'The live number quote could not be checked.');
    const result = quote?.data ?? quote;
    const count = Math.max(0, Number(result.available_quantity) || 0);
    response.status(200).json({ available: count > 0, count, country: countryRow.name, countryId: String(countryRow.id), service: serviceRow.service_name, serviceId: String(serviceRow.service_id), serverId: 1, price: Number(result.price), currency: String(result.currency || 'NGN'), alternatives: count > 0 ? [] : serviceRows.slice(0, 5).filter((row: any) => String(row.service_id) !== String(serviceRow.service_id)).map((row: any) => ({ id: String(row.service_id), name: String(row.service_name), price: Number(row.price) || null })) });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message.slice(0, 220) : 'Could not check number availability.' });
  }
}

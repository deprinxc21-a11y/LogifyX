import { createRecord, listRecords, requireAdmin, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type Response = { status: (code: number) => Response; json: (body: unknown) => void };
type Product = StoredRecord & {
  name?: string; category?: string; description?: string; price?: number; imageUrl?: string;
  published?: boolean; supplierId?: string; supplierProductId?: string; supplierCost?: number;
  supplierCurrency?: string; supplierStock?: number; supplierAvailability?: string;
  supplierSyncedAt?: string; supplierHidden?: boolean;
};
const BASE_URL = 'https://surepluglogs.com/api/v1';

function categoryFor(title: string, type: string) {
  const value = (title + ' ' + type).toLowerCase();
  if (/telegram/.test(value)) return 'Telegram';
  if (/facebook|instagram|tiktok|twitter|\bx\b|social media/.test(value)) return 'Social Media';
  if (/whatsapp/.test(value)) return 'WhatsApp';
  if (/stream|spotify|netflix|youtube/.test(value)) return 'Streaming';
  if (/canva|capcut|adobe|design|editing/.test(value)) return 'Creative Tools';
  if (/software|license|subscription|hosting|domain|vpn|proxy/.test(value)) return 'Software & Digital Tools';
  if (/gift.?card/.test(value)) return 'Gift Cards';
  return 'Digital Products';
}

// Do not block ordinary account listings based on the word "account" or "login".
// Exclude only listings explicitly offering reusable authentication/session secrets.
function isRestrictedCredentialListing(item: Record<string, unknown>) {
  const text = [item.title, item.description, item.type].filter(v => typeof v === 'string').join(' ').toLowerCase();
  return /\b(session cookies?|auth(?:entication)? tokens?|access tokens?|refresh tokens?|2fa codes?|two[- ]factor codes?|recovery codes?|password dumps?|cookie dumps?)\b/.test(text);
}

function extractProducts(payload: any): Record<string, unknown>[] {
  const candidates = [payload?.data?.catalog, payload?.catalog, payload?.data?.products, payload?.products];
  const rows = candidates.find(Array.isArray);
  return Array.isArray(rows) ? rows.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : [];
}

export default async function handler(request: Request, response: Response) {
  response.status(200);
  if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
  try {
    await requireAdmin(request);
    const key = process.env.SUREPLUGLOGS_API_KEY?.trim();
    if (!key) { response.status(503).json({ error: 'SurePlugLogs is not configured.' }); return; }

    const upstream = new URL(BASE_URL + '/accounts/products');
    upstream.searchParams.set('key', key);
    const result = await fetch(upstream, { headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    const raw = await result.text();
    if (new TextEncoder().encode(raw).byteLength > 1024 * 1024) { response.status(502).json({ error: 'Supplier catalogue is larger than the allowed response size.' }); return; }
    let payload: any;
    try { payload = JSON.parse(raw); } catch { response.status(502).json({ error: 'Supplier returned a non-JSON catalogue response.' }); return; }
    if (!result.ok || payload?.status === false) { response.status(result.status >= 400 && result.status < 500 ? result.status : 502).json({ error: 'SurePlugLogs catalogue sync failed.' }); return; }

    const incoming = extractProducts(payload);
    if (!incoming.length) { response.status(502).json({ error: 'SurePlugLogs response did not contain a recognised catalogue array. No products were changed.' }); return; }

    const existing = await listRecords<Product>(TABLES.catalogue);
    const byRef = new Map(existing.filter(p => p.supplierId === 'surepluglogs' && p.supplierProductId).map(p => [String(p.supplierProductId).toLowerCase(), p]));
    let nextId = Math.max(13, ...existing.map(p => Number(p.id) || 0)) + 1;
    const currency = (process.env.SUREPLUGLOGS_CURRENCY || '').trim().toUpperCase();
    const currencyKnown = /^[A-Z]{3}$/.test(currency);
    const markupRaw = process.env.SUREPLUGLOGS_MARKUP_PERCENT;
    const markupPercent = markupRaw !== undefined && markupRaw.trim() !== '' ? Number(markupRaw) : Number.NaN;
    const markupConfigured = Number.isFinite(markupPercent) && markupPercent >= 0 && markupPercent <= 500;
    const now = new Date().toISOString();
    let created = 0, updated = 0, repriced = 0, excluded = 0, invalid = 0, needsCurrency = 0;

    for (const item of incoming) {
      const ref = String(item.product_ref ?? '').trim().slice(0, 100);
      const title = String(item.title ?? '').trim().slice(0, 100);
      const cost = Number(item.price);
      const stock = Number(item.stock);
      const description = String(item.description ?? '').trim().slice(0, 2000);
      const imageUrl = typeof item.image === 'string' && /^https:\/\//i.test(item.image) ? item.image.slice(0, 1000) : '';
      if (!ref || !title || !Number.isFinite(cost) || cost < 0 || !Number.isInteger(stock) || stock < 0) { invalid++; continue; }
      if (isRestrictedCredentialListing(item)) { excluded++; continue; }

      const old = byRef.get(ref.toLowerCase());
      const supplierAvailability = stock > 0 ? 'available' : 'unavailable';
      if (!old) {
        const id = String(nextId++);
        const priceCanBePublished = currencyKnown && currency === 'NGN' && markupConfigured && cost > 0;
        const product: Record<string, any> = {
          id, name: title, category: categoryFor(title, String(item.type ?? '')),
          description, price: priceCanBePublished ? Math.ceil(cost * (1 + markupPercent / 100)) : 0, imageUrl,
          published: true, pricingPending: !priceCanBePublished, featured: false, tag: 'DIGITAL PRODUCT',
          supplierId: 'surepluglogs', supplierProductId: ref, supplierCost: cost,
          ...(currencyKnown ? { supplierCurrency: currency } : {}),
          supplierStock: stock, supplierAvailability, supplierSyncedAt: now,
        };
        await createRecord(TABLES.catalogue, id, product);
        if (!priceCanBePublished) needsCurrency++;
        created++;
      } else {
        // Preserve manually configured retail prices. Repair legacy zero-price records
        // only when the verified NGN currency and explicit markup are configured.
        const canRepairPrice = currencyKnown && currency === 'NGN' && markupConfigured && cost > 0 && !(Number(old.price) > 0);
        const repairedPrice = canRepairPrice ? Math.ceil(cost * (1 + markupPercent / 100)) : Number(old.price) || 0;
        const pricingPending = canRepairPrice ? false : (old.pricingPending === true || !(Number(old.price) > 0));
        await updateRecord(TABLES.catalogue, old.id, {
          name: title, category: categoryFor(title, String(item.type ?? '')),
          description, imageUrl: imageUrl || old.imageUrl || '',
          supplierCost: cost, ...(currencyKnown ? { supplierCurrency: currency } : {}),
          supplierStock: stock, supplierAvailability, supplierSyncedAt: now,
          price: repairedPrice, pricingPending,
          published: old.published !== false, supplierHidden: old.supplierHidden === true,
        }, undefined, { supplierId: 'surepluglogs', supplierProductId: old.supplierProductId });
        if (canRepairPrice) repriced++;
        else if (pricingPending) needsCurrency++;
        updated++;
      }
    }
    response.status(200).json({
      success: true, supplier: 'surepluglogs', fetched: incoming.length,
      created, updated, repriced, excludedRestrictedCredentialListings: excluded,
      invalidSkipped: invalid, needsCurrencyConfiguration: needsCurrency,
      currencyConfigured: currencyKnown, markupConfigured, markupPercent: markupConfigured ? markupPercent : null, syncedAt: now,
      note: 'Eligible listings are published to the storefront automatically. Legacy zero-price products are repriced only when verified NGN currency and the configured markup are available. Existing non-zero retail prices and admin publication choices are preserved.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Catalogue sync failed.';
    response.status(/Administrator/.test(message) ? 403 : /Authentication/.test(message) ? 401 : 500).json({ error: message });
  }
}

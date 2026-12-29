import { createRecord, getRecord, listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type Product = StoredRecord & {
  name: string; category: string; price: number; description: string;
  imageUrl?: string; oldPrice?: number; badge?: string; tag?: string; duration?:string; warranty?:string;
  published?: boolean; featured?: boolean; digitalFilePath?: string; digitalFileName?: string;
  supplierId?: 'xclusiveplugs' | 'surepluglogs' | 'manual'; supplierProductId?: string;
  supplierCost?: number; supplierCurrency?: string; supplierStock?: number;
  supplierAvailability?: 'available' | 'unavailable' | 'unknown'; supplierSyncedAt?: string;
};
type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

const BASE: Record<number, Omit<Product, 'id'>> = {
  1: { name: 'Telegram Premium Gift — 3 Months', category: 'Telegram Premium', price: 0, description: 'A three-month Telegram Premium gift plan. Confirm recipient details and availability before fulfilment.', oldPrice: 22000, badge: 'Featured', tag: 'PREMIUM GIFT', published: false },
  2: { name: 'Telegram Premium Gift — 6 Months', category: 'Telegram Premium', price: 0, description: 'A six-month Telegram Premium gift plan for a recipient username you provide.', oldPrice: 39000, badge: 'Popular', tag: 'PREMIUM GIFT', published: false },
  3: { name: 'Telegram Premium Gift — 12 Months', category: 'Telegram Premium', price: 0, description: 'A twelve-month Telegram Premium gift plan. Availability is confirmed before fulfilment.', oldPrice: 65000, badge: 'Best value', tag: 'ANNUAL PLAN', published: false },
  4: { name: 'Canva Pro — 30-Day Subscription', category: 'Creative tools', price: 0, description: 'A sample 30-day Canva Pro subscription listing for design and content workflows.', badge: 'Creative pick', tag: 'CREATIVE TOOLS', published: false },
  5: { name: 'CapCut Pro — 30-Day Subscription', category: 'Creative tools', price: 0, description: 'A sample 30-day CapCut Pro subscription listing for video editing workflows.', tag: 'VIDEO TOOLS', published: false },
  6: { name: 'Spotify Premium — 30-Day Plan', category: 'Streaming', price: 0, description: 'A sample 30-day Spotify Premium subscription listing. Confirm current availability before fulfilment.', tag: 'STREAMING', published: false },
  7: { name: 'YouTube Premium — 30-Day Plan', category: 'Streaming', price: 0, description: 'A sample 30-day YouTube Premium subscription listing. Confirm current availability before fulfilment.', tag: 'STREAMING', published: false },
  8: { name: 'Microsoft 365 Personal — 30 Days', category: 'Productivity', price: 0, description: 'A sample 30-day Microsoft 365 Personal subscription listing for productivity tools.', badge: 'Work essentials', tag: 'PRODUCTIVITY', published: false },
  9: { name: 'Foreign X Account — 7–10 Years Old, 30+ Followers', category: 'X/Twitter accounts', price: 0, description: 'Reference label supplied: foreign X account, 7–10 years old, with 30+ followers. Availability and permitted transfer method must be confirmed.', tag: 'DRAFT LISTING', published: false },
  10: { name: 'Fresh Facebook Account — All Countries', category: 'Facebook accounts', price: 0, description: 'Reference label supplied: fresh Facebook accounts for all countries. Details, availability and permitted transfer method must be confirmed.', tag: 'DRAFT LISTING', published: false },
  11: { name: 'X/Twitter Account — Below 50 Followers', category: 'X/Twitter accounts', price: 0, description: 'Reference label supplied: X/Twitter accounts below 50 followers. Account age, country and availability were not specified.', tag: 'DRAFT LISTING', published: false },
  12: { name: 'X/Twitter Account — With Followers', category: 'X/Twitter accounts', price: 0, description: 'Reference label was incomplete: X/Twitter account with followers. Follower range and other details must be confirmed.', tag: 'DRAFT LISTING', published: false },
  13: { name: 'Tutorials — Details to Be Added', category: 'Tutorials', price: 0, description: 'Reference category supplied: tutorials. Topics, format, contents and delivery method have not yet been provided.', tag: 'DRAFT LISTING', published: false },
};

export default async function handler(request: Request, response: ApiResponse) {
  try {
    await requireAdmin(request);
    if (request.method === 'GET') {
      const saved = await listRecords<Product>(TABLES.catalogue);
      const overrides = new Map(saved.map(item => [Number(item.id), item]));
      const base = Object.entries(BASE).map(([key, product]) => {
        const id = Number(key);
        return { imageUrl: '', featured: false, ...product, ...(overrides.get(id) ?? {}), id };
      });
      const custom = saved.filter(item => !BASE[Number(item.id)]).map(item => ({
        imageUrl: '', featured: false, ...item, id: Number(item.id),
      }));
      response.status(200).json({ products: [...base, ...custom] });
      return;
    }
    if (request.method !== 'POST') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const input = await request.json() as Record<string, unknown>;
    const id = Number(input.id);
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const category = typeof input.category === 'string' ? input.category.trim() : '';
    const price = Number(input.price);
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    const imageUrl = typeof input.imageUrl === 'string' ? input.imageUrl.trim() : '';
    const published = input.published !== false;
    if (!Number.isInteger(id) || id < 1 || id > 5000 || !name || name.length > 100 || !category || category.length > 50 || !Number.isFinite(price) || price < 0 || (published && price <= 0) || price > 100000000 || description.length > 2000 || (imageUrl && !/^https:\/\//i.test(imageUrl))) {
      response.status(400).json({ error: 'Check the product name, category, price, description and HTTPS image link.' });
      return;
    }
    const existing = await getRecord<Product>(TABLES.catalogue, String(id));
    // Enforce supplier identity uniqueness on the server, not only in the admin UI.
    // A supplier product_ref must map to one LogifyX catalogue row.
    if (supplierId && supplierProductId) {
      const duplicate = (await listRecords<Product>(TABLES.catalogue)).find(item =>
        String(item.id) !== String(id) &&
        item.supplierId === supplierId &&
        String(item.supplierProductId ?? '').trim().toLowerCase() === supplierProductId.toLowerCase()
      );
      if (duplicate) {
        response.status(409).json({ error: 'This supplier product is already linked to another catalogue product.', duplicateProductId: duplicate.id });
        return;
      }
    }
    // Supplier provenance and source-cost fields are admin-only metadata. Keep
    // existing values when older product-edit forms omit these new fields.
    const supplierId = ['xclusiveplugs','surepluglogs','manual'].includes(String(input.supplierId))
      ? input.supplierId as Product['supplierId'] : existing?.supplierId;
    const supplierProductId = typeof input.supplierProductId === 'string'
      ? input.supplierProductId.trim().slice(0,100) : existing?.supplierProductId;
    const supplierCost = input.supplierCost !== undefined
      ? Number(input.supplierCost) : existing?.supplierCost;
    const supplierCurrency = typeof input.supplierCurrency === 'string'
      ? input.supplierCurrency.trim().toUpperCase().slice(0,3) : existing?.supplierCurrency;
    const supplierStock = input.supplierStock !== undefined
      ? Number(input.supplierStock) : existing?.supplierStock;
    const supplierAvailability = ['available','unavailable','unknown'].includes(String(input.supplierAvailability))
      ? input.supplierAvailability as Product['supplierAvailability'] : existing?.supplierAvailability;
    const supplierSyncedAt = typeof input.supplierSyncedAt === 'string'
      ? input.supplierSyncedAt.slice(0,40) : existing?.supplierSyncedAt;
    if ((supplierId && !['xclusiveplugs','surepluglogs','manual'].includes(supplierId)) ||
        (supplierProductId && supplierProductId.length > 100) ||
        (supplierCost !== undefined && (!Number.isFinite(supplierCost) || supplierCost < 0 || supplierCost > 100000000)) ||
        (supplierCurrency && !/^[A-Z]{3}$/.test(supplierCurrency)) ||
        (supplierStock !== undefined && (!Number.isInteger(supplierStock) || supplierStock < 0 || supplierStock > 100000000)) ||
        (supplierAvailability && !['available','unavailable','unknown'].includes(supplierAvailability))) {
      response.status(400).json({ error: 'Check the supplier, source product ID, source cost, currency and stock values.' });
      return;
    }
    const record = {
      id: String(id), name, category, price, description, imageUrl,
      oldPrice: Number(input.oldPrice) || 0,
      badge: typeof input.badge === 'string' ? input.badge.slice(0, 50) : '',
      tag: typeof input.tag === 'string' ? input.tag.slice(0, 50) : 'DIGITAL PRODUCT',
      duration: typeof input.duration === 'string' ? input.duration.trim().slice(0, 100) : '',
      warranty: typeof input.warranty === 'string' ? input.warranty.trim().slice(0, 300) : '',
      published, featured: input.featured === true,
      digitalFilePath: typeof input.digitalFilePath === 'string' ? input.digitalFilePath.slice(0, 200) : '',
      digitalFileName: typeof input.digitalFileName === 'string' ? input.digitalFileName.slice(0, 140) : '',
      ...(supplierId ? { supplierId } : {}),
      ...(supplierProductId ? { supplierProductId } : {}),
      ...(supplierCost !== undefined ? { supplierCost } : {}),
      ...(supplierCurrency ? { supplierCurrency } : {}),
      ...(supplierStock !== undefined ? { supplierStock } : {}),
      ...(supplierAvailability ? { supplierAvailability } : {}),
      ...(supplierSyncedAt ? { supplierSyncedAt } : {}),
      updatedAt: new Date().toISOString(),
    };
    // Built-in IDs 1–13 may be saved as catalogue overrides. New product IDs
    // are allocated by the Admin UI above 13, so this also preserves custom IDs.
    if (existing) {
      const { updateRecord } = await import('../_lib/appwrite.js');
      await updateRecord(TABLES.catalogue, String(id), record);
    } else {
      await createRecord(TABLES.catalogue, String(id), record);
    }
    response.status(200).json({ saved: true, product: record });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not process product request.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}

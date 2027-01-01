import { getRecord, listRecords, TABLES, type StoredRecord } from './_lib/appwrite.js';

type ProductRecord = StoredRecord & {
  name?: string;
  price?: number;
  category?: string;
  description?: string;
  published?: boolean;
  imageUrl?: string;
  oldPrice?: number;
  badge?: string;
  rating?: number;
  tag?: string;
  duration?:string;
  warranty?:string;
  featured?: boolean;
  digitalFilePath?: string;
  digitalFileName?: string;
  supplierId?: 'xclusiveplugs' | 'surepluglogs' | 'manual';
  supplierProductId?: string; supplierCost?: number; supplierCurrency?: string; supplierHidden?: boolean;
  supplierStock?: number; supplierAvailability?: 'available' | 'unavailable' | 'unknown'; supplierSyncedAt?: string; pricingPending?: boolean;
};

type InventoryRecord = StoredRecord & { productId: number; status: string; orderId?:string; reservationExpiresAt?:string };

export const PRODUCTS: Record<number, Omit<ProductRecord, 'id'>> = {
  1: { name: 'Telegram Premium Gift — 3 Months', price: 0, published: false, oldPrice: 22000, category: 'Telegram Premium', description: 'A three-month Telegram Premium gift plan. Confirm recipient details and availability before fulfilment.', badge: 'Featured', tag: 'PREMIUM GIFT' },
  2: { name: 'Telegram Premium Gift — 6 Months', price: 0, published: false, oldPrice: 39000, category: 'Telegram Premium', description: 'A six-month Telegram Premium gift plan for a recipient username you provide.', badge: 'Popular', tag: 'PREMIUM GIFT' },
  3: { name: 'Telegram Premium Gift — 12 Months', price: 0, published: false, oldPrice: 65000, category: 'Telegram Premium', description: 'A twelve-month Telegram Premium gift plan. Availability is confirmed before fulfilment.', badge: 'Best value', tag: 'ANNUAL PLAN' },
  4: { name: 'Canva Pro — 30-Day Subscription', price: 0, published: false, category: 'Creative tools', description: 'A sample 30-day Canva Pro subscription listing for design and content workflows.', badge: 'Creative pick', tag: 'CREATIVE TOOLS' },
  5: { name: 'CapCut Pro — 30-Day Subscription', price: 0, published: false, category: 'Creative tools', description: 'A sample 30-day CapCut Pro subscription listing for video editing workflows.', tag: 'VIDEO TOOLS' },
  6: { name: 'Spotify Premium — 30-Day Plan', price: 0, published: false, category: 'Streaming', description: 'A sample 30-day Spotify Premium subscription listing. Confirm current availability before fulfilment.', tag: 'STREAMING' },
  7: { name: 'YouTube Premium — 30-Day Plan', price: 0, published: false, category: 'Streaming', description: 'A sample 30-day YouTube Premium subscription listing. Confirm current availability before fulfilment.', tag: 'STREAMING' },
  8: { name: 'Microsoft 365 Personal — 30 Days', price: 0, published: false, category: 'Productivity', description: 'A sample 30-day Microsoft 365 Personal subscription listing for productivity tools.', badge: 'Work essentials', tag: 'PRODUCTIVITY' },
  9: { name: 'Foreign X Account — 7–10 Years Old, 30+ Followers', price: 0, category: 'X/Twitter accounts', description: 'Reference label supplied: foreign X account, 7–10 years old, with 30+ followers. Availability and permitted transfer method must be confirmed.', tag: 'DRAFT LISTING', published: false },
  10: { name: 'Fresh Facebook Account — All Countries', price: 0, category: 'Facebook accounts', description: 'Reference label supplied: fresh Facebook accounts for all countries. Details, availability and permitted transfer method must be confirmed.', tag: 'DRAFT LISTING', published: false },
  11: { name: 'X/Twitter Account — Below 50 Followers', price: 0, category: 'X/Twitter accounts', description: 'Reference label supplied: X/Twitter accounts below 50 followers. Account age, country and availability were not specified.', tag: 'DRAFT LISTING', published: false },
  12: { name: 'X/Twitter Account — With Followers', price: 0, category: 'X/Twitter accounts', description: 'Reference label was incomplete: X/Twitter account with followers. Follower range and other details must be confirmed.', tag: 'DRAFT LISTING', published: false },
  13: { name: 'Tutorials — Details to Be Added', price: 0, category: 'Tutorials', description: 'Reference category supplied: tutorials. Topics, format, contents and delivery method have not yet been provided.', tag: 'DRAFT LISTING', published: false },
};

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

export default async function handler(_request: unknown, response: ApiResponse) {
  try {
    const [saved, inventory, orders, storefrontRow] = await Promise.all([
      listRecords<ProductRecord>(TABLES.catalogue),
      listRecords<InventoryRecord>(TABLES.inventory),
      listRecords<StoredRecord>(TABLES.orders),
      getRecord<StoredRecord>('logifyx_banners', 'catalogue-appearance'),
    ]);
    const storefront = storefrontRow?.settings && typeof storefrontRow.settings === 'object' ? storefrontRow.settings as Record<string, unknown> : {};
    const disabledProducts = new Set(Array.isArray(storefront.disabledProductIds) ? storefront.disabledProductIds.map(String) : []);
    const disabledCategories = new Set(Array.isArray(storefront.disabledCategories) ? storefront.disabledCategories.map((value: unknown) => String(value).trim().toLowerCase()) : []);
    const storeAvailable = storefront.storeEnabled !== false && storefront.catalogueEnabled !== false;
    const ordersById=new Map(orders.map(order=>[String(order.id),order]));
    const nowMs=Date.now();
    const overrides = new Map(saved.map(item => [Number(item.id), item]));
    const available = new Map<number, number>();
    for (const item of inventory) {
      const expired= item.status==='reserved' && Boolean(item.reservationExpiresAt) && Date.parse(String(item.reservationExpiresAt))<=nowMs;
      const order=expired?ordersById.get(String(item.orderId||'')):undefined;
      const releasable=expired&&(!order||(order.status!=='paid'&&!order.transferReference&&order.paymentStatus==='awaiting_customer_transfer')||order.status==='payment_rejected');
      if (item.status === 'available' || releasable) available.set(Number(item.productId), (available.get(Number(item.productId)) ?? 0) + 1);
    }
    const base = Object.entries(PRODUCTS).map(([key, product]) => {
      const id = Number(key);
      const override = overrides.get(id);
      return {
        imageUrl: '',
        featured: false,
        ...product,
        ...(override ?? {}),
        id,
        // Supplier-managed SurePlugLogs listings use the last successfully
        // synced provider stock snapshot; manual inventory remains unchanged.
        availableStock: (override?.supplierId === 'surepluglogs' && Number.isInteger(override.supplierStock))
          ? (override.supplierAvailability === 'unavailable' ? 0 : Number(override.supplierStock))
          : (available.get(id) ?? 0),
      };
    });
    const custom = saved.filter(item => !PRODUCTS[Number(item.id)]).map(item => ({
      imageUrl: '',
      featured: false,
      ...item,
      id: Number(item.id),
      // Do not require local inventory rows for supplier-fulfilled catalogue
      // items; use the provider stock snapshot only for SurePlugLogs products.
      availableStock: (item.supplierId === 'surepluglogs' && Number.isInteger(item.supplierStock))
        ? (item.supplierAvailability === 'unavailable' ? 0 : Number(item.supplierStock))
        : (available.get(Number(item.id)) ?? 0),
    }));
    const publicProducts = storeAvailable ? [...base, ...custom].filter(product => product.published !== false && !(product.supplierId === 'surepluglogs' && (product.supplierHidden === true || product.pricingPending === true || !(Number(product.price) > 0))) && !disabledProducts.has(String(product.id)) && !disabledCategories.has(String(product.category || '').trim().toLowerCase()) && (storefront.showOutOfStock !== false || Number(product.availableStock || 0) > 0)).map(({ digitalFilePath, digitalFileName, supplierId, supplierProductId, supplierCost, supplierCurrency, supplierStock, supplierAvailability, supplierSyncedAt, ...product }) => ({ ...product, isSurePlugProduct: supplierId === 'surepluglogs' })) : [];
    response.status(200).json({ products: publicProducts });
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Could not load products.' });
  }
}

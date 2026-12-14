import { createRecord, getRecord, listRecords, requireAdmin, TABLES, STORAGE_BUCKET_ID, type StoredRecord } from '../_lib/appwrite.js';

type Product = StoredRecord & {
  name: string; category: string; price: number; description: string;
  imageUrl?: string; oldPrice?: number; badge?: string; tag?: string;
  published?: boolean; featured?: boolean; digitalFilePath?: string; digitalFileName?: string;
};
type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

const BASE: Record<number, Omit<Product, 'id'>> = {
  1: { name: 'Telegram Premium Gift — 3 Months', category: 'Telegram Premium', price: 18000, description: 'A three-month Telegram Premium gift plan. Confirm recipient details and availability before fulfilment.', oldPrice: 22000, badge: 'Featured', tag: 'PREMIUM GIFT', published: true },
  2: { name: 'Telegram Premium Gift — 6 Months', category: 'Telegram Premium', price: 32000, description: 'A six-month Telegram Premium gift plan for a recipient username you provide.', oldPrice: 39000, badge: 'Popular', tag: 'PREMIUM GIFT', published: true },
  3: { name: 'Telegram Premium Gift — 12 Months', category: 'Telegram Premium', price: 55000, description: 'A twelve-month Telegram Premium gift plan. Availability is confirmed before fulfilment.', oldPrice: 65000, badge: 'Best value', tag: 'ANNUAL PLAN', published: true },
  4: { name: 'Canva Pro — 30-Day Subscription', category: 'Creative tools', price: 7500, description: 'A sample 30-day Canva Pro subscription listing for design and content workflows.', badge: 'Creative pick', tag: 'CREATIVE TOOLS', published: true },
  5: { name: 'CapCut Pro — 30-Day Subscription', category: 'Creative tools', price: 8000, description: 'A sample 30-day CapCut Pro subscription listing for video editing workflows.', tag: 'VIDEO TOOLS', published: true },
  6: { name: 'Spotify Premium — 30-Day Plan', category: 'Streaming', price: 6500, description: 'A sample 30-day Spotify Premium subscription listing. Confirm current availability before fulfilment.', tag: 'STREAMING', published: true },
  7: { name: 'YouTube Premium — 30-Day Plan', category: 'Streaming', price: 8500, description: 'A sample 30-day YouTube Premium subscription listing. Confirm current availability before fulfilment.', tag: 'STREAMING', published: true },
  8: { name: 'Microsoft 365 Personal — 30 Days', category: 'Productivity', price: 12000, description: 'A sample 30-day Microsoft 365 Personal subscription listing for productivity tools.', badge: 'Work essentials', tag: 'PRODUCTIVITY', published: true },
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
        return { imageUrl: '', rating: 4.8, featured: false, ...product, ...(overrides.get(id) ?? {}), id };
      });
      const custom = saved.filter(item => !BASE[Number(item.id)]).map(item => ({
        imageUrl: '', rating: 4.8, featured: false, ...item, id: Number(item.id),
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
    const oldPrice = input.oldPrice == null || input.oldPrice === '' ? 0 : Number(input.oldPrice);
    const digitalFilePath = typeof input.digitalFilePath === 'string' ? input.digitalFilePath.trim() : '';
    const validFilePath = !digitalFilePath || (
      digitalFilePath.startsWith(STORAGE_BUCKET_ID + ':') &&
      /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(digitalFilePath.slice(STORAGE_BUCKET_ID.length + 1))
    );
    if (!Number.isSafeInteger(id) || id < 1 || id > 5000 || !name || name.length > 100 ||
        !category || category.length > 50 || !Number.isSafeInteger(price) || price < 0 ||
        (published && price <= 0) || price > 100000000 || !Number.isSafeInteger(oldPrice) ||
        oldPrice < 0 || oldPrice > 100000000 || description.length > 2000 ||
        imageUrl.length > 2000 || (imageUrl && !imageUrl.startsWith('https://')) || !validFilePath) {
      response.status(400).json({ error: 'Check the product name, category, price, description and HTTPS image link.' });
      return;
    }
    const record = {
      id: String(id), name, category, price, description, imageUrl,
      oldPrice,
      badge: typeof input.badge === 'string' ? input.badge.slice(0, 50) : '',
      tag: typeof input.tag === 'string' ? input.tag.slice(0, 50) : 'DIGITAL PRODUCT',
      published, featured: input.featured === true,
      digitalFilePath,
      digitalFileName: typeof input.digitalFileName === 'string' ? input.digitalFileName.slice(0, 140) : '',
      updatedAt: new Date().toISOString(),
    };
    const existing = await getRecord<Product>(TABLES.catalogue, String(id));
    if (existing) {
      const { updateRecord } = await import('../_lib/appwrite');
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
).test(digitalFilePath);
    if (!Number.isSafeInteger(id) || id < 1 || id > 5000 || !name || name.length > 100 || !category || category.length > 50 || !Number.isSafeInteger(price) || price < 0 || (published && price <= 0) || price > 100000000 || !Number.isSafeInteger(oldPrice) || oldPrice < 0 || oldPrice > 100000000 || description.length > 2000 || imageUrl.length > 2000 || (imageUrl && !/^https:\/\//i.test(imageUrl)) || !validFilePath) {
      response.status(400).json({ error: 'Check the product name, category, price, description and HTTPS image link.' });
      return;
    }
    const record = {
      id: String(id), name, category, price, description, imageUrl,
      oldPrice: Number(input.oldPrice) || 0,
      badge: typeof input.badge === 'string' ? input.badge.slice(0, 50) : '',
      tag: typeof input.tag === 'string' ? input.tag.slice(0, 50) : 'DIGITAL PRODUCT',
      published, featured: input.featured === true,
      digitalFilePath: typeof input.digitalFilePath === 'string' ? input.digitalFilePath.slice(0, 200) : '',
      digitalFileName: typeof input.digitalFileName === 'string' ? input.digitalFileName.slice(0, 140) : '',
      updatedAt: new Date().toISOString(),
    };
    const existing = await getRecord<Product>(TABLES.catalogue, String(id));
    if (existing) {
      const { updateRecord } = await import('../_lib/appwrite');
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

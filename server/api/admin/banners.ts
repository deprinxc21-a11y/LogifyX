import { getRecord, listRecords, requireAdmin, type StoredRecord, getTablesDB, DATABASE_ID } from '../_lib/appwrite.js';
type Banner = StoredRecord & { title: string; description: string; imageUrl: string; alt: string; buttonText: string; destinationUrl: string; active: boolean; order: number };
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
export default async function handler(request: Request, response: Response) {
  try {
    await requireAdmin(request);
    if (request.method === 'GET') {
      const banners = await listRecords<Banner>('logifyx_banners');
      // The storefront settings document shares this table but is not a banner.
      const publicBanners = banners.filter(banner => banner.id !== 'catalogue-appearance');
      response.status(200).json({ banners: publicBanners.sort((a,b) => Number(a.order ?? 0)-Number(b.order ?? 0)) }); return;
    }
    if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const input = await request.json() as Record<string, unknown>, action = String(input.action ?? 'save'), id = String(input.id ?? '');
    if (id === 'catalogue-appearance') { response.status(400).json({ error: 'This record is reserved for storefront settings.' }); return; }
    if (action === 'delete') {
      // The catalogue appearance settings share this table under a reserved row ID.
      // Never allow the banner manager to delete or overwrite that settings record.
      if (id === 'catalogue-appearance') { response.status(400).json({ error: 'This record is reserved for storefront settings.' }); return; }
      if (!/^[a-zA-Z0-9._-]{1,36}$/.test(id)) { response.status(400).json({ error: 'Invalid banner ID.' }); return; }
      const existing = await getRecord<Banner>('logifyx_banners', id);
      if (!existing) { response.status(404).json({ error: 'Banner not found.' }); return; }
      const db = getTablesDB();
      const tx = await db.createTransaction({ ttl: 60 });
      try {
        await db.deleteRow({ databaseId: DATABASE_ID, tableId: 'logifyx_banners', rowId: id, transactionId: tx.$id });
        await db.updateTransaction({ transactionId: tx.$id, commit: true });
      } catch (error) {
        try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
        throw error;
      }
      // Verify only after commit: reads outside a transaction cannot see staged deletes.
      const deletedRecord = await getRecord<Banner>('logifyx_banners', id);
      if (deletedRecord) {
        response.status(503).json({ error: 'The banner deletion was committed but could not be verified. Reload the banner list before retrying.', committed: true }); return;
      }
      response.status(200).json({ deleted: true, verified: true }); return;
    }
    const title = String(input.title ?? '').trim();
    const imageUrl = String(input.imageUrl ?? input.image_url ?? input.image ?? '').trim();
    const links = Array.isArray(input.destination_links) ? input.destination_links : Array.isArray(input.destinationLinks) ? input.destinationLinks : [];
    const destinationUrl = String(input.destinationUrl ?? input.destination_url ?? links[0] ?? '').trim();
    const description = String(input.description ?? '').trim();
    const safeDestination = /^https:\/\//i.test(destinationUrl);
    if (title.length > 100 || !imageUrl || !/^https:\/\//i.test(imageUrl) || imageUrl.length > 2000 || description.length > 240 || !safeDestination) { response.status(400).json({ error: 'Enter a valid banner image and destination link.' }); return; }
    const banner = { id: id || crypto.randomUUID().replace(/-/g,'').slice(0,24), title, description, imageUrl, alt: String(input.alt ?? 'Homepage banner').slice(0,160), buttonText: String(input.buttonText ?? 'Shop Now').trim().slice(0,40) || 'Shop Now', destinationUrl, active: input.active !== false, order: Math.max(0, Math.min(99, Number(input.order) || 0)), updatedAt: new Date().toISOString() };
    const existing = await getRecord<Banner>('logifyx_banners', banner.id);
    const now = new Date().toISOString();
    const createdAt = existing?.createdAt || now;
    const persisted = { ...banner, createdAt };
    const data = {
      payload: JSON.stringify(persisted),
      status: banner.active ? 'active' : 'inactive',
      createdAt,
    };
    const db = getTablesDB();
    const tx = await db.createTransaction({ ttl: 60 });
    try {
      if (existing) {
        await db.updateRow({ databaseId: DATABASE_ID, tableId: 'logifyx_banners', rowId: banner.id, data, permissions: ['read("any")'], transactionId: tx.$id });
      } else {
        await db.createRow({ databaseId: DATABASE_ID, tableId: 'logifyx_banners', rowId: banner.id, data, permissions: ['read("any")'], transactionId: tx.$id });
      }
      await db.updateTransaction({ transactionId: tx.$id, commit: true });
    } catch (error) {
      try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
      throw error;
    }
    // Verify the committed row, not the pre-commit state visible outside the transaction.
    const savedRecord = await getRecord<Banner>('logifyx_banners', banner.id);
    let savedPayload: Record<string, any> | null = null;
    try { savedPayload = savedRecord?.payload ? JSON.parse(String(savedRecord.payload)) : null; } catch {}
    if (!savedRecord || !savedPayload || savedPayload.title !== persisted.title ||
        savedPayload.imageUrl !== persisted.imageUrl || savedPayload.destinationUrl !== persisted.destinationUrl ||
        savedPayload.active !== persisted.active || Number(savedPayload.order) !== persisted.order) {
      response.status(503).json({ error: 'The banner write was committed but could not be verified. Reload the banner list before retrying.', committed: true }); return;
    }
    response.status(200).json({ saved: true, verified: true, banner });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not process banner request.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}

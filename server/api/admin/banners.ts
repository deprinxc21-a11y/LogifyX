import { getRecord, listRecords, requireAdmin, type StoredRecord, getTablesDB, DATABASE_ID } from '../_lib/appwrite.js';
type Banner = StoredRecord & { title: string; description: string; imageUrl: string; alt: string; buttonText: string; destinationUrl: string; active: boolean; order: number };
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
export default async function handler(request: Request, response: Response) {
  try {
    await requireAdmin(request);
    if (request.method === 'GET') {
      const banners = await listRecords<Banner>('logifyx_banners');
      response.status(200).json({ banners: banners.sort((a,b) => Number(a.order ?? 0)-Number(b.order ?? 0)) }); return;
    }
    if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const input = await request.json() as Record<string, unknown>, action = String(input.action ?? 'save'), id = String(input.id ?? '');
    if (action === 'delete') {
      if (!/^[a-zA-Z0-9._-]{1,36}$/.test(id)) { response.status(400).json({ error: 'Invalid banner ID.' }); return; }
      await getTablesDB().deleteRow({ databaseId: DATABASE_ID, tableId: 'logifyx_banners', rowId: id });
      response.status(200).json({ deleted: true }); return;
    }
    const title = String(input.title ?? '').trim();
    const imageUrl = String(input.imageUrl ?? input.image_url ?? input.image ?? '').trim();
    const links = Array.isArray(input.destination_links) ? input.destination_links : Array.isArray(input.destinationLinks) ? input.destinationLinks : [];
    const destinationUrl = String(input.destinationUrl ?? input.destination_url ?? links[0] ?? '').trim();
    const description = String(input.description ?? '').trim();
    const safeDestination = /^https:\/\//i.test(destinationUrl);
    if (!title || title.length > 100 || !imageUrl || !/^https:\/\//i.test(imageUrl) || imageUrl.length > 2000 || description.length > 240 || !safeDestination) { response.status(400).json({ error: 'Enter a title and valid image and destination links.', fields: { titlePresent: Boolean(title), imageUrlPresent: Boolean(imageUrl), imageUrlHttps: /^https:\/\//i.test(imageUrl), destinationUrlPresent: Boolean(destinationUrl), destinationUrlHttps: safeDestination } }); return; }
    const banner = { id: id || crypto.randomUUID().replace(/-/g,'').slice(0,24), title, description, imageUrl, alt: String(input.alt ?? title).slice(0,160), buttonText: 'Shop Now', destinationUrl, active: true, order: Math.max(0, Math.min(99, Number(input.order) || 0)), updatedAt: new Date().toISOString() };
    const existing = await getRecord<Banner>('logifyx_banners', banner.id);
    if (existing) {
      await getTablesDB().updateRow({ databaseId: DATABASE_ID, tableId: 'logifyx_banners', rowId: banner.id, data: { payload: JSON.stringify({ ...banner, createdAt: existing.createdAt }), status: banner.active ? 'active' : 'inactive', createdAt: existing.createdAt || new Date().toISOString() } });
    } else {
      // logifyx_banners has only payload, status and createdAt columns.
      // Keep updatedAt inside the JSON payload; never send it as a table column.
      await getTablesDB().createRow({ databaseId: DATABASE_ID, tableId: 'logifyx_banners', rowId: banner.id, data: { payload: JSON.stringify({ ...banner, createdAt: new Date().toISOString() }), status: banner.active ? 'active' : 'inactive', createdAt: new Date().toISOString() } });
    }
    response.status(200).json({ saved: true, banner });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not process banner request.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}

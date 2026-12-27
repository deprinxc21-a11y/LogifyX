import { getRecord, requireAdmin, getTablesDB, DATABASE_ID } from '../_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
const ID = 'catalogue-appearance';
const defaults = { background:'white', cardSize:'compact', desktopColumns:3, mobileColumns:2, cardStyle:'rounded', imageSize:'medium', layout:'grid', showDescription:true, showRatings:true, showBadges:true, buttonColor:'green' };
function clean(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return defaults;
  const safe = (value: unknown, depth = 0): unknown => {
    if (depth > 5) return undefined;
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
    if (typeof value === 'string') return value.slice(0, 1000);
    if (Array.isArray(value)) return value.slice(0, 100).map(item => safe(item, depth + 1)).filter(item => item !== undefined);
    if (typeof value === 'object') {
      const result: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 150)) {
        if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,60}$/.test(key) || ['__proto__','constructor','prototype'].includes(key)) continue;
        const cleaned = safe(item, depth + 1);
        if (cleaned !== undefined) result[key] = cleaned;
      }
      return result;
    }
    return undefined;
  };
  const cleaned = safe(input) as Record<string, unknown> | undefined;
  if (!cleaned || JSON.stringify(cleaned).length > 30000) throw new Error('Storefront settings are too large. Reduce the number of settings and try again.');
  return { ...defaults, ...cleaned };
}
export default async function handler(request: Request, response: Response) {
  try {
    await requireAdmin(request);
    if (request.method === 'GET') {
      const row = await getRecord('logifyx_banners', ID);
      let settings = defaults;
      if (row?.settings && typeof row.settings === 'object') settings = clean(row.settings);
      response.status(200).json({ settings }); return;
    }
    if (request.method !== 'POST') { response.status(405).json({ error:'Method not allowed.' }); return; }
    const body = await request.json() as { settings?: unknown };
    const settings = clean(body.settings);
    const existing = await getRecord('logifyx_banners', ID);
    const now = new Date().toISOString();
    const createdAt = existing?.createdAt || now;
    const record = { settings, updatedAt:now, createdAt };
    const data = { payload:JSON.stringify(record), status:'active', createdAt };
    const db = getTablesDB();
    const tx = await db.createTransaction({ ttl: 60 });
    try {
      if (existing) {
        await db.updateRow({ databaseId:DATABASE_ID, tableId:'logifyx_banners', rowId:ID, data, permissions:['read("any")'], transactionId:tx.$id });
        const latest = await getRecord('logifyx_banners', ID);
        if (!latest || JSON.stringify(latest) !== JSON.stringify(existing)) {
          throw new Error('Storefront settings changed while they were being saved. Reload the page and try again.');
        }
      } else {
        await db.createRow({ databaseId:DATABASE_ID, tableId:'logifyx_banners', rowId:ID, data, permissions:['read("any")'], transactionId:tx.$id });
        if (await getRecord('logifyx_banners', ID)) {
          throw new Error('Storefront settings were created by another administrator. Reload the page.');
        }
      }
      await db.updateTransaction({ transactionId:tx.$id, commit:true });
    } catch (error) {
      try { await db.updateTransaction({ transactionId:tx.$id, rollback:true }); } catch {}
      throw error;
    }
    response.status(200).json({ saved:true, settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save catalogue appearance.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500).json({ error:message });
  }
}

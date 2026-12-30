import { createRecord, getRecord, listRecords, requireAdmin, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type Response = { status: (code: number) => Response; json: (body: unknown) => void };
const TABLE = 'logifyx_site_content';
const DRAFT_ID = 'site-editor-draft';
const PUBLISHED_ID = 'site-editor-live';
const MAX_CONFIG_BYTES = 48000;

function clean(value: unknown, depth = 0): unknown {
  if (depth > 8) return undefined;
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') return value.slice(0, 4000);
  if (Array.isArray(value)) return value.slice(0, 250).map(v => clean(v, depth + 1)).filter(v => v !== undefined);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 250)) {
      if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(key) || ['__proto__','constructor','prototype'].includes(key)) continue;
      const next = clean(item, depth + 1);
      if (next !== undefined) out[key] = next;
    }
    return out;
  }
  return undefined;
}
function validConfig(input: unknown) {
  const result = clean(input);
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('A valid site configuration is required.');
  if (JSON.stringify(result).length > MAX_CONFIG_BYTES) throw new Error('Site configuration is too large.');
  return result as Record<string, unknown>;
}
const stamp = () => new Date().toISOString();
function parse(record: StoredRecord | null) {
  if (!record) return null;
  try { return JSON.parse(String(record.payload ?? '{}')) as Record<string, unknown>; }
  catch { return null; }
}
export default async function handler(request: Request, response: Response) {
  try {
    const admin = await requireAdmin(request);
    if (request.method === 'GET') {
      const [draftRow, publishedRow, versions] = await Promise.all([
        getRecord(TABLE, DRAFT_ID), getRecord(TABLE, PUBLISHED_ID),
        listRecords(TABLE, [JSON.stringify({ method:'equal', attribute:'kind', values:['version'] }), JSON.stringify({ method:'orderDesc', attribute:'createdAt' }), JSON.stringify({ method:'limit', values:[50] })]),
      ]);
      response.status(200).json({ draft:parse(draftRow), published:parse(publishedRow), versions:versions.map(v => ({ id:v.id, createdAt:v.createdAt, publisher:v.status, label:parse(v)?.label ?? 'Published version' })) }); return;
    }
    if (request.method !== 'POST') { response.status(405).json({ error:'Method not allowed.' }); return; }
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action ?? '');
    const now = stamp();
    if (action === 'saveDraft') {
      const config = validConfig(body.config);
      const existing = await getRecord(TABLE, DRAFT_ID);
      const payload = JSON.stringify({ config, updatedAt:now, updatedBy:admin.email ?? admin.$id });
      if (existing) await updateRecord(TABLE, DRAFT_ID, { payload, kind:'draft', status:'draft', updatedAt:now });
      else await createRecord(TABLE, DRAFT_ID, { payload, kind:'draft', status:'draft', createdAt:now, updatedAt:now });
      response.status(200).json({ saved:true, draft:{ config, updatedAt:now } }); return;
    }
    if (action === 'publish') {
      const draft = await getRecord(TABLE, DRAFT_ID);
      const draftData = parse(draft);
      const config = validConfig(body.config ?? draftData?.config);
      const versionId = 'ver-' + crypto.randomUUID().replace(/-/g,'').slice(0,24);
      const versionPayload = JSON.stringify({ config, label:String(body.label ?? 'Published site update').slice(0,100), publishedAt:now, publishedBy:admin.email ?? admin.$id });
      // Immutable history row is created first. It is never updated or deleted.
      await createRecord(TABLE, versionId, { payload:versionPayload, kind:'version', status:admin.email ?? admin.$id, createdAt:now });
      const currentPayload = JSON.stringify({ config, versionId, publishedAt:now, publishedBy:admin.email ?? admin.$id });
      const current = await getRecord(TABLE, PUBLISHED_ID);
      if (current) await updateRecord(TABLE, PUBLISHED_ID, { payload:currentPayload, kind:'published', status:'published', updatedAt:now });
      else await createRecord(TABLE, PUBLISHED_ID, { payload:currentPayload, kind:'published', status:'published', createdAt:now, updatedAt:now });
      response.status(200).json({ published:true, versionId, publishedAt:now }); return;
    }
    if (action === 'restore') {
      const versionId = String(body.versionId ?? '');
      if (!/^ver-[a-f0-9]{24}$/.test(versionId)) { response.status(400).json({ error:'Invalid version ID.' }); return; }
      const version = await getRecord(TABLE, versionId);
      if (!version || version.kind !== 'version') { response.status(404).json({ error:'Version not found.' }); return; }
      const previous = parse(version);
      const config = validConfig(previous?.config);
      const newId = 'ver-' + crypto.randomUUID().replace(/-/g,'').slice(0,24);
      const restoredPayload = JSON.stringify({ config, label:'Restored from '+versionId, restoredFrom:versionId, publishedAt:now, publishedBy:admin.email ?? admin.$id });
      await createRecord(TABLE, newId, { payload:restoredPayload, kind:'version', status:admin.email ?? admin.$id, createdAt:now });
      const currentPayload = JSON.stringify({ config, versionId:newId, publishedAt:now, publishedBy:admin.email ?? admin.$id, restoredFrom:versionId });
      const current = await getRecord(TABLE, PUBLISHED_ID);
      if (current) await updateRecord(TABLE, PUBLISHED_ID, { payload:currentPayload, kind:'published', status:'published', updatedAt:now });
      else await createRecord(TABLE, PUBLISHED_ID, { payload:currentPayload, kind:'published', status:'published', createdAt:now, updatedAt:now });
      response.status(200).json({ published:true, restoredFrom:versionId, versionId:newId, publishedAt:now }); return;
    }
    response.status(400).json({ error:'Unknown Site Editor action.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Site Editor request failed.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500).json({ error:message });
  }
}

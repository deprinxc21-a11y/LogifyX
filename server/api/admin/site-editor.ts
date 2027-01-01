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

async function writePublished(payload: string, versionId: string, now: string, expectedPayload?: unknown) {
  let before: StoredRecord | null;
  try { before = await getRecord(TABLE, PUBLISHED_ID); }
  catch { return { confirmed:false, unchanged:false }; }
  try {
    if (before) await updateRecord(TABLE, PUBLISHED_ID, { payload, kind:'published', status:'published', updatedAt:now }, undefined, expectedPayload === undefined ? undefined : { payload:expectedPayload });
    else await createRecord(TABLE, PUBLISHED_ID, { payload, kind:'published', status:'published', createdAt:now, updatedAt:now });
  } catch (writeError) {
    let observed: StoredRecord | null = null;
    try { observed = await getRecord(TABLE, PUBLISHED_ID); } catch { /* unverifiable */ }
    const observedVersion = parse(observed)?.versionId ?? null;
    const previousVersion = parse(before)?.versionId ?? null;
    if (observedVersion === versionId) return { confirmed:true, unchanged:false };
    return { confirmed:false, unchanged:observedVersion === previousVersion };
  }
  let observed: StoredRecord | null = null;
  try { observed = await getRecord(TABLE, PUBLISHED_ID); } catch {
    return { confirmed:false, unchanged:false };
  }
  if (parse(observed)?.versionId === versionId) return { confirmed:true, unchanged:false };
  return { confirmed:false, unchanged:(parse(observed)?.versionId ?? null) === (parse(before)?.versionId ?? null) };
}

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
      const draftData = parse(draftRow);
      const publishedData = parse(publishedRow);
      const baseVersionId = typeof draftData?.baseVersionId === 'string' ? draftData.baseVersionId : null;
      const liveVersionId = typeof publishedData?.versionId === 'string' ? publishedData.versionId : null;
      response.status(200).json({ draft:draftData ? { ...draftData, stale:!!draftData && baseVersionId !== liveVersionId, baseVersionId, currentPublishedVersionId:liveVersionId } : null, published:publishedData, versions:versions.map(v => ({ id:v.id, createdAt:v.createdAt, publisher:v.status, label:parse(v)?.label ?? 'Published version', restoredFrom:parse(v)?.restoredFrom ?? null })) }); return;
    }
    if (request.method !== 'POST') { response.status(405).json({ error:'Method not allowed.' }); return; }
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action ?? '');
    const now = stamp();
    if (action === 'rebaseDraft') {
      const published = parse(await getRecord(TABLE, PUBLISHED_ID));
      if (!published || typeof published.versionId !== 'string') {
        response.status(409).json({ error:'No verified published version is available to rebase this draft. The existing draft was left unchanged.' }); return;
      }
      const config = validConfig(published.config);
      const existing = await getRecord(TABLE, DRAFT_ID);
      const payload = JSON.stringify({ config, updatedAt:now, updatedBy:admin.email ?? admin.$id, baseVersionId:published.versionId });
      if (existing) await updateRecord(TABLE, DRAFT_ID, { payload, kind:'draft', status:'draft', updatedAt:now });
      else await createRecord(TABLE, DRAFT_ID, { payload, kind:'draft', status:'draft', createdAt:now, updatedAt:now });
      response.status(200).json({ rebased:true, draft:{ config, updatedAt:now, baseVersionId:published.versionId, stale:false }, published:{versionId:published.versionId} }); return;
    }
    if (action === 'saveDraft') {
      const config = validConfig(body.config);
      const existing = await getRecord(TABLE, DRAFT_ID);
      const published = parse(await getRecord(TABLE, PUBLISHED_ID));
      const currentVersionId = typeof published?.versionId === 'string' ? published.versionId : null;
      const existingDraft = parse(existing);
      const existingBaseVersionId = typeof existingDraft?.baseVersionId === 'string' ? existingDraft.baseVersionId : null;
      if (existing && existingBaseVersionId !== currentVersionId && body.rebase !== true) {
        response.status(409).json({ error:'This draft is based on an older published version. Save again to explicitly rebase your current editor changes as a new private draft; the live site will remain unchanged.' }); return;
      }
      const payload = JSON.stringify({ config, updatedAt:now, updatedBy:admin.email ?? admin.$id, baseVersionId:currentVersionId });
      if (existing) await updateRecord(TABLE, DRAFT_ID, { payload, kind:'draft', status:'draft', updatedAt:now });
      else await createRecord(TABLE, DRAFT_ID, { payload, kind:'draft', status:'draft', createdAt:now, updatedAt:now });
      // A successful write call is not proof of persistence. Read the row back
      // and compare the complete draft payload before reporting success.
      const savedRow = await getRecord(TABLE, DRAFT_ID);
      let savedDraft: Record<string, unknown> | null = null;
      try { savedDraft = savedRow?.payload ? JSON.parse(String(savedRow.payload)) : null; } catch {}
      if (!savedDraft || savedDraft.baseVersionId !== currentVersionId ||
          JSON.stringify(savedDraft.config) !== JSON.stringify(config)) {
        response.status(503).json({ error:'The draft write was accepted but Appwrite read-back verification failed. The live site was not changed; reload the editor before retrying.', saved:false, persistence:'unverified' }); return;
      }
      response.status(200).json({ saved:true, verified:true, baseVersionId:currentVersionId, draft:{ config, updatedAt:now, baseVersionId:currentVersionId } }); return;
    }
    if (action === 'publish') {
      const draftRow = await getRecord(TABLE, DRAFT_ID);
      const draftData = parse(draftRow);
      if (!draftData || !draftData.config) { response.status(409).json({ error:'Save a private draft before publishing.' }); return; }
      const liveRow = await getRecord(TABLE, PUBLISHED_ID);
      const liveData = parse(liveRow);
      const liveVersionId = typeof liveData?.versionId === 'string' ? liveData.versionId : null;
      const baseVersionId = typeof draftData.baseVersionId === 'string' ? draftData.baseVersionId : null;
      if (baseVersionId !== liveVersionId) { response.status(409).json({ error:'This draft is outdated. It was preserved; rebase it against the latest published version before publishing.' }); return; }
      const config = validConfig(body.config ?? draftData.config);
      const newId = 'ver-' + crypto.randomUUID().replace(/-/g,'').slice(0,24);
      // Preserve the current live version as an immutable recovery point before changing it.
      if (liveData && liveVersionId) {
        const priorSnapshotId = liveVersionId.match(/^ver-[a-f0-9]{24}$/) ? liveVersionId : 'ver-' + crypto.randomUUID().replace(/-/g,'').slice(0,24);
        if (!liveVersionId.match(/^ver-[a-f0-9]{24}$/) || !(await getRecord(TABLE, priorSnapshotId))) {
          await createRecord(TABLE, priorSnapshotId, { payload:JSON.stringify({ config:validConfig(liveData.config), versionId:liveVersionId, label:'Automatic pre-publish backup', publishedAt:liveData.publishedAt ?? now, publishedBy:liveData.publishedBy ?? 'system' }), kind:'version', status:admin.email ?? admin.$id, createdAt:now });
        }
      }
      const snapshotPayload = JSON.stringify({ config, label:'Published from Site Editor', publishedAt:now, publishedBy:admin.email ?? admin.$id });
      await createRecord(TABLE, newId, { payload:snapshotPayload, kind:'version', status:admin.email ?? admin.$id, createdAt:now });
      const publishedPayload = JSON.stringify({ config, versionId:newId, publishedAt:now, publishedBy:admin.email ?? admin.$id });
      const result = await writePublished(publishedPayload, newId, now, liveRow?.payload);
      if (!result.confirmed) {
        response.status(503).json({ error:result.unchanged ? 'Backup snapshot was saved, but publishing did not change the live site. The previous version remains active.' : 'Backup snapshot was saved, but the published state could not be verified. Do not retry until the live version is checked.', snapshotCreated:true, snapshotVersionId:newId, liveState:result.unchanged ? 'unchanged' : 'unverified' }); return;
      }
      // Align the stored draft with the newly published version so it is not falsely marked stale.
      const refreshedDraft = JSON.stringify({ config, updatedAt:now, updatedBy:admin.email ?? admin.$id, baseVersionId:newId });
      try {
        if (draftRow) await updateRecord(TABLE, DRAFT_ID, { payload:refreshedDraft, kind:'draft', status:'draft', updatedAt:now }, undefined, { payload:draftRow.payload });
      } catch { /* publish is already verified; next editor load will detect stale state if this refresh raced */ }
      response.status(200).json({ published:true, versionId:newId, publishedAt:now, snapshotCreated:true }); return;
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
      const result = await writePublished(currentPayload, newId, now);
      if (!result.confirmed) {
        response.status(503).json({ error:result.unchanged ? 'Rollback snapshot was saved, but the published site was not changed. The previous live version remains active.' : 'Rollback snapshot was saved, but the published state could not be verified. Do not assume the live site changed; check the published version before retrying.', snapshotCreated:true, snapshotVersionId:newId, liveState:result.unchanged ? 'unchanged' : 'unverified' }); return;
      }
      response.status(200).json({ published:true, restoredFrom:versionId, versionId:newId, publishedAt:now, draftRefreshRequired:true }); return;
    }
    response.status(400).json({ error:'Unknown Site Editor action.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Site Editor request failed.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500).json({ error:message });
  }
}

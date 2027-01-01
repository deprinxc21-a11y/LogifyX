import { getRecord } from './_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
export default async function handler(_request: Request, response: Response) {
  try {
    const row = await getRecord('logifyx_site_content', 'site-editor-live');
    if (!row || row.kind !== 'published') { response.status(200).json({ published:false, config:null }); return; }
    let record: Record<string, unknown> = {};
    try { record = JSON.parse(String(row.payload ?? '{}')); } catch { /* fail closed to no config */ }
    const config = record.config && typeof record.config === 'object' && !Array.isArray(record.config) ? record.config : null;
    response.status(200).json({ published:true, config, publishedAt:record.publishedAt ?? null, versionId:record.versionId ?? null });
  } catch {
    response.status(503).json({ error:'Published site settings are temporarily unavailable.' });
  }
}

import { getRecord, type StoredRecord } from './_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
const defaults = { background:'white', cardSize:'compact', desktopColumns:3, mobileColumns:2, cardStyle:'rounded', imageSize:'medium', layout:'grid', showDescription:true, showRatings:true, showBadges:true, buttonColor:'green' };
export default async function handler(_request: Request, response: Response) {
  try {
    const row = await getRecord<StoredRecord>('logifyx_banners', 'catalogue-appearance');
    let settings = defaults;
    if (row && typeof row.payload === 'string') {
      try { const parsed = JSON.parse(row.payload); if (parsed && typeof parsed === 'object' && parsed.settings) settings = { ...defaults, ...parsed.settings }; } catch {}
    }
    response.status(200).json({ settings });
  } catch {
    response.status(200).json({ settings: defaults });
  }
}

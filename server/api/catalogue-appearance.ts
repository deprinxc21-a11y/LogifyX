import { getRecord, type StoredRecord } from './_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
const defaults = { background:'white', cardSize:'compact', desktopColumns:3, mobileColumns:2, cardStyle:'rounded', imageSize:'medium', layout:'grid', showDescription:true, showRatings:true, showBadges:true, buttonColor:'green' };
export default async function handler(_request: Request, response: Response) {
  try {
    const row = await getRecord<StoredRecord>('logifyx_banners', 'catalogue-appearance');
    let settings = defaults;
    if (row && row.settings && typeof row.settings === 'object') settings = { ...defaults, ...row.settings };
    response.status(200).json({ settings });
  } catch {
    response.status(200).json({ settings: defaults });
  }
}

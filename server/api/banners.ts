import { listRecords, type StoredRecord } from './_lib/appwrite.js';
type Banner = StoredRecord & { active?: boolean; order?: number };
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
export default async function handler(_request: Request, response: Response) {
  try {
    const banners = await listRecords<Banner>('logifyx_banners');
    response.status(200).json({ banners: banners.filter(item => item.active === true).sort((a,b) => Number(a.order ?? 0)-Number(b.order ?? 0)) });
  } catch (error) { response.status(500).json({ error: error instanceof Error ? error.message : 'Could not load homepage banners.' }); }
}

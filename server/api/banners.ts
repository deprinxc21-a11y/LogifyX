import { listRecords, type StoredRecord } from './_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
type Banner = { id: string; title: string; description?: string; imageUrl: string; alt?: string; buttonText?: string; destinationUrl: string; active: boolean; order?: number };

export default async function handler(_request: Request, response: Response) {
  try {
    // Read homepage banners server-side with the existing Appwrite API key.
    // This avoids relying on anonymous TablesDB access at the public endpoint.
    const rows = await listRecords<StoredRecord & { payload?: string; status?: string }>('logifyx_banners');
    const banners = rows.flatMap(row => {
      try {
        const banner = (typeof row.payload === 'string' ? JSON.parse(row.payload) : row) as Banner;
        return banner && banner.active === true && /^https:\/\//i.test(banner.imageUrl)
          ? [{ ...banner, id: banner.id || row.id }]
          : [];
      } catch { return []; }
    }).sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
    response.status(200).json({ banners });
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Could not load homepage banners.' });
  }
}

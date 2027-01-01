import { listRecords, type StoredRecord } from './_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
type Banner = { id: string; title: string; description?: string; imageUrl: string; alt?: string; buttonText?: string; destinationUrl: string; active: boolean; order?: number };

function isPublicImageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch { return false; }
}

export default async function handler(_request: Request, response: Response) {
  response.status(200);
  try {
    const rows = await listRecords<StoredRecord & { payload?: string; status?: string }>('logifyx_banners');
    const banners = rows.flatMap(row => {
      try {
        const banner = (typeof row.payload === 'string' ? JSON.parse(row.payload) : row) as Banner;
        // Return the stored public HTTPS image URL directly. This supports both
        // Appwrite files with file-level read("any") and externally hosted images,
        // and avoids hiding banners when the optional image proxy is unavailable.
        return banner && banner.active === true && isPublicImageUrl(banner.imageUrl)
          ? [{ ...banner, id: banner.id || row.id }]
          : [];
      } catch { return []; }
    }).sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
    response.json({ banners });
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Could not load homepage banners.' });
  }
}

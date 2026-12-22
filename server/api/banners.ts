import { listRecords, APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, STORAGE_BUCKET_ID, type StoredRecord } from './_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
type Banner = { id: string; title: string; description?: string; imageUrl: string; alt?: string; buttonText?: string; destinationUrl: string; active: boolean; order?: number };

function getStoredImageFileId(imageUrl: string): string | null {
  try {
    const saved = new URL(imageUrl);
    const endpoint = new URL(APPWRITE_ENDPOINT!);
    const match = saved.pathname.match(/^\/v1\/storage\/buckets\/([^/]+)\/files\/([^/]+)\/view$/);
    if (saved.origin !== endpoint.origin || saved.searchParams.get('project') !== APPWRITE_PROJECT_ID) return null;
    if (decodeURIComponent(match?.[1] || '') !== STORAGE_BUCKET_ID) return null;
    const fileId = decodeURIComponent(match?.[2] || '');
    return /^[a-zA-Z0-9]{1,36}$/.test(fileId) ? fileId : null;
  } catch { return null; }
}

export default async function handler(_request: Request, response: Response) {
  try {
    // Read homepage banners server-side with the existing Appwrite API key.
    // Images are served from this site's own API so browsers never need direct
    // access to Appwrite's storage host or its cross-origin response handling.
    const rows = await listRecords<StoredRecord & { payload?: string; status?: string }>('logifyx_banners');
    const banners = rows.flatMap(row => {
      try {
        const banner = (typeof row.payload === 'string' ? JSON.parse(row.payload) : row) as Banner;
        const fileId = banner && typeof banner.imageUrl === 'string' ? getStoredImageFileId(banner.imageUrl) : null;
        return banner && banner.active === true && fileId
          ? [{ ...banner, id: banner.id || row.id, imageUrl: APPWRITE_ENDPOINT!.replace(/\\/+$/, '') + '/storage/buckets/' + encodeURIComponent(STORAGE_BUCKET_ID) + '/files/' + encodeURIComponent(fileId) + '/view?project=' + encodeURIComponent(APPWRITE_PROJECT_ID!) }]
          : [];
      } catch { return []; }
    }).sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
    response.status(200).json({ banners });
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Could not load homepage banners.' });
  }
}

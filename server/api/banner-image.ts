import { listRecords, APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, STORAGE_BUCKET_ID, type StoredRecord } from './_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  send: (body: Buffer) => void;
};

type BannerRecord = StoredRecord & { payload?: string; imageUrl?: string; active?: boolean };

function parseBanner(row: BannerRecord): BannerRecord {
  if (typeof row.payload !== 'string') return row;
  try { return { ...row, ...(JSON.parse(row.payload) as Partial<BannerRecord>) }; }
  catch { return row; }
}

export default async function handler(request: Request, response: ApiResponse) {
  try {
    if (request.method !== 'GET') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const fileId = new URL(request.url).searchParams.get('id') || '';
    if (!/^[a-zA-Z0-9]{1,36}$/.test(fileId)) {
      response.status(400).json({ error: 'Invalid banner image reference.' });
      return;
    }

    // Validate against active banner records, including the JSON payload format
    // used by the Homepage Banner Manager.
    const rows = await listRecords<BannerRecord>('logifyx_banners');
    const allowed = rows.map(parseBanner).some((banner) => {
      if (banner.active !== true || typeof banner.imageUrl !== 'string') return false;
      try {
        const saved = new URL(banner.imageUrl);
        const expected = new URL(APPWRITE_ENDPOINT!);
        const match = saved.pathname.match(/^\/v1\/storage\/buckets\/([^/]+)\/files\/([^/]+)\/view$/);
        return saved.origin === expected.origin
          && saved.searchParams.get('project') === APPWRITE_PROJECT_ID
          && decodeURIComponent(match?.[1] || '') === STORAGE_BUCKET_ID
          && decodeURIComponent(match?.[2] || '') === fileId;
      } catch { return false; }
    });
    if (!allowed) {
      response.status(404).json({ error: 'Banner image not found.' });
      return;
    }

    const endpoint = APPWRITE_ENDPOINT!.replace(/\/+$/, '');
    const url = endpoint + '/storage/buckets/' + encodeURIComponent(STORAGE_BUCKET_ID)
      + '/files/' + encodeURIComponent(fileId) + '/view?project=' + encodeURIComponent(APPWRITE_PROJECT_ID!);
    const upstream = await fetch(url, {
      headers: {
        'X-Appwrite-Project': APPWRITE_PROJECT_ID!,
        'X-Appwrite-Key': process.env.APPWRITE_API_KEY!,
        accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!upstream.ok) {
      console.error('[LogifyX banner image] Appwrite returned', upstream.status);
      response.status(502).json({ error: 'The banner image could not be retrieved from storage.' });
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(contentType)) {
      response.status(502).json({ error: 'Storage returned an unsupported banner image format.' });
      return;
    }

    const bytes = Buffer.from(await upstream.arrayBuffer());
    response.setHeader('Content-Type', contentType);
    response.setHeader('Content-Length', String(bytes.byteLength));
    response.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.status(200).send(bytes);
  } catch (error) {
    console.error('[LogifyX banner image] delivery failed', error);
    response.status(502).json({ error: 'The banner image could not be delivered.' });
  }
}

type Response = { status: (code: number) => Response; json: (body: unknown) => void };
type Banner = { id: string; title: string; description?: string; imageUrl: string; alt?: string; buttonText?: string; destinationUrl: string; active: boolean; order?: number };

export default async function handler(_request: Request, response: Response) {
  try {
    // Homepage banners are public content. Read rows using the public Appwrite
    // row permission; this route intentionally does not use the admin SDK,
    // API key, or Appwrite Storage.
    const endpoint = String(process.env.APPWRITE_ENDPOINT || process.env.VITE_APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1').replace(/\\/+$/, '');
    const projectId = String(process.env.APPWRITE_PROJECT_ID || process.env.VITE_APPWRITE_PROJECT_ID || '6b18735400303227e97f').trim();
    const url = new URL(`${endpoint}/tablesdb/logifyx/tables/logifyx_banners/rows`);
    url.searchParams.append('queries[]', JSON.stringify({ method: 'limit', values: [100] }));
    const result = await fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json', 'X-Appwrite-Project': projectId },
      signal: AbortSignal.timeout(12000),
    });
    const body = await result.text();
    if (!result.ok) throw new Error(`Public banner database read failed with HTTP ${result.status}: ${body.slice(0, 300)}`);
    const parsed = JSON.parse(body) as { rows?: Array<{ $id: string; payload?: string }> };
    const banners = (parsed.rows ?? []).flatMap(row => {
      try {
        const banner = JSON.parse(String(row.payload ?? '')) as Banner;
        return banner && banner.active === true && /^https:\\/\\//i.test(banner.imageUrl) ? [{ ...banner, id: banner.id || row.$id }] : [];
      } catch { return []; }
    }).sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
    response.status(200).json({ banners });
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Could not load homepage banners.' });
  }
}

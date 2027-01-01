import { STORAGE_BUCKET_ID, requireAdmin } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

export default async function handler(request: Request, response: ApiResponse) {
  try {
    if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    await requireAdmin(request);
    const body = await request.json() as Record<string, unknown>;
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 140) : '';
    const contentType = typeof body.contentType === 'string' ? body.contentType.toLowerCase() : '';
    const base64 = typeof body.base64 === 'string' ? body.base64 : '';
    const maxBytes = 5 * 1024 * 1024;
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!allowed.has(contentType) || !base64 || base64.length > Math.ceil(maxBytes * 4 / 3) + 8 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
      response.status(400).json({ error: 'Choose a JPG, PNG or WEBP image under 5 MB.' }); return;
    }
    const buffer = Buffer.from(base64, 'base64');
    if (!buffer.length || buffer.length > maxBytes || buffer.toString('base64').replace(/=+$/, '') !== base64.replace(/=+$/, '')) {
      response.status(400).json({ error: 'The uploaded image is invalid or exceeds the 5 MB limit.' }); return;
    }
    if (!process.env.APPWRITE_ENDPOINT || !process.env.APPWRITE_PROJECT_ID || !process.env.APPWRITE_API_KEY) {
      throw new Error('Appwrite server configuration is incomplete.');
    }
    const endpoint = process.env.APPWRITE_ENDPOINT.replace(/\/+$/, '');
    const projectId = process.env.APPWRITE_PROJECT_ID;
    const fileId = crypto.randomUUID();
    const safeName = (fileName || 'homepage-banner').replace(/[^a-zA-Z0-9._-]/g, '_');
    const form = new FormData();
    form.append('fileId', fileId);
    form.append('file', new Blob([buffer], { type: contentType }), safeName);
    const url = new URL(endpoint + '/storage/buckets/' + encodeURIComponent(STORAGE_BUCKET_ID) + '/files');
    url.searchParams.append('permissions[]', 'read("any")');
    const upload = await fetch(url, {
      method: 'POST',
      headers: { 'X-Appwrite-Project': projectId, 'X-Appwrite-Key': process.env.APPWRITE_API_KEY, accept: 'application/json' },
      body: form,
      signal: AbortSignal.timeout(25000),
    });
    const responseText = await upload.text();
    let result: Record<string, any> = {};
    try { result = responseText ? JSON.parse(responseText) : {}; } catch { /* handled below */ }
    if (!upload.ok) {
      const detail = typeof result.message === 'string' ? result.message : 'Appwrite rejected the image upload (HTTP ' + upload.status + ').';
      console.error('[LogifyX banner upload] Appwrite REST upload failed', { status: upload.status, detail });
      response.status(upload.status >= 400 && upload.status < 500 ? 400 : 502).json({ error: detail });
      return;
    }
    const imageUrl = endpoint + '/storage/buckets/' + encodeURIComponent(STORAGE_BUCKET_ID) + '/files/' + encodeURIComponent(String(result.$id || fileId)) + '/view?project=' + encodeURIComponent(projectId);
    response.status(200).json({ imageUrl, fileId: result.$id || fileId, bucketId: STORAGE_BUCKET_ID, fileName: result.name || safeName });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The banner image upload could not be completed.';
    console.error('[LogifyX banner upload] request failed', error);
    const status = /Administrator/.test(message) ? 403 : /Authentication/.test(message) ? 401 : 500;
    response.status(status).json({ error: message });
  }
}

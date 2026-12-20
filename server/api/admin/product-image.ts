import { ID, Permission, Role } from 'node-appwrite';
import { InputFile } from 'node-appwrite/file';
import { getStorage, requireAdmin, STORAGE_BUCKET_ID } from '../_lib/appwrite.js';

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
    const safeName = (fileName || 'homepage-banner').replace(/[^a-zA-Z0-9._-]/g, '_');
    const storage = getStorage();
    const file = await storage.createFile({
      bucketId: STORAGE_BUCKET_ID,
      fileId: ID.unique(),
      file: InputFile.fromBuffer(buffer, safeName),
      permissions: [Permission.read(Role.any())],
    });
    // The shared bucket also contains private digital downloads, so keep bucket-level
    // permissions private and grant public READ only to this uploaded banner file.
    const sdkView = String(storage.getFileView({ bucketId: STORAGE_BUCKET_ID, fileId: file.$id }) ?? '').trim();
    const endpoint = String(process.env.APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1').replace(/\/+$/, '');
    const projectId = String(process.env.APPWRITE_PROJECT_ID || '').trim();
    const publicView = new URL('/storage/buckets/' + encodeURIComponent(STORAGE_BUCKET_ID) + '/files/' + encodeURIComponent(file.$id) + '/view', endpoint);
    if (projectId) publicView.searchParams.set('project', projectId);
    const imageUrl = sdkView.startsWith('https://') ? sdkView : publicView.toString();
    console.info('[LogifyX banner upload] Appwrite file created', { bucketId: STORAGE_BUCKET_ID, fileId: file.$id, sdkView, imageUrl });
    if (!imageUrl.startsWith('https://')) throw new Error('Appwrite image URL could not be generated. Check APPWRITE_ENDPOINT and APPWRITE_PROJECT_ID.');
    response.status(200).json({ imageUrl, image_url: imageUrl, url: imageUrl, fileId: file.$id, bucketId: STORAGE_BUCKET_ID, path: STORAGE_BUCKET_ID + ':' + file.$id, fileName: file.name });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The banner image upload could not be completed.';
    const status = /Administrator/.test(message) ? 403 : /Authentication/.test(message) ? 401 : 500;
    response.status(status).json({ error: message });
  }
}

import { ID, Permission, Role, Storage } from 'node-appwrite';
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
    const allowed = new Set(['image/jpeg', 'image/png']);
    if (!allowed.has(contentType) || !base64 || base64.length > Math.ceil(maxBytes * 4 / 3) + 8 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
      response.status(400).json({ error: 'Choose a JPG or PNG image under 5 MB.' }); return;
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
    const imageUrl = String(storage.getFileView({ bucketId: STORAGE_BUCKET_ID, fileId: file.$id }));
    if (!/^https:\/\//i.test(imageUrl)) throw new Error('Appwrite Storage did not return a public HTTPS file URL.');
    response.status(200).json({ imageUrl, image_url: imageUrl, url: imageUrl, path: `${STORAGE_BUCKET_ID}:${file.$id}`, fileName: file.name });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The banner image upload could not be completed.';
    const status = /Administrator/.test(message) ? 403 : /Authentication/.test(message) ? 401 : 500;
    response.status(status).json({ error: message });
  }
}

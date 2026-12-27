import { ID, Permission, Role } from 'node-appwrite';
import { createHash } from 'node:crypto';
import { InputFile } from 'node-appwrite/file';
import { getStorage, requireAdmin, STORAGE_BUCKET_ID, APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const DIGITAL_TYPES = new Set([
  'application/pdf', 'application/zip', 'application/x-zip-compressed',
  'application/octet-stream', 'text/plain', 'application/epub+zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'image/jpeg', 'image/png', 'image/webp',
]);

export default async function handler(request: Request, response: ApiResponse) {
  try {
    if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    await requireAdmin(request);
    const kind = new URL(request.url).pathname.split('/').pop();
    if (kind !== 'product-image' && kind !== 'digital-file') {
      response.status(404).json({ error: 'Upload endpoint not found.' }); return;
    }

    const body = await request.json() as Record<string, unknown>;
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 140) : '';
    const contentType = typeof body.contentType === 'string' ? body.contentType : '';
    const base64 = typeof body.base64 === 'string' ? body.base64 : '';
    const isImage = kind === 'product-image';
    const allowed = isImage ? IMAGE_TYPES : DIGITAL_TYPES;
    const maxBytes = isImage ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
    if (!allowed.has(contentType) || !base64 || base64.length > Math.ceil(maxBytes * 4 / 3) + 8 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
      response.status(400).json({ error: isImage ? 'Choose a JPG, PNG, WEBP or GIF image under 5 MB.' : 'Choose a supported PDF, ZIP, TXT, EPUB, Office document or image up to 10 MB.' });
      return;
    }
    const buffer = Buffer.from(base64, 'base64');
    if (!buffer.length || buffer.length > maxBytes || buffer.toString('base64').replace(/=+$/, '') !== base64.replace(/=+$/, '')) {
      response.status(400).json({ error: 'The uploaded file is invalid or exceeds the size limit.' }); return;
    }
    const safeName = (fileName || (isImage ? 'product-image' : 'digital-download')).replace(/[^a-zA-Z0-9._-]/g, '_');
    const file = await getStorage().createFile({
      bucketId: STORAGE_BUCKET_ID,
      fileId: ID.unique(),
      file: InputFile.fromBuffer(buffer, safeName),
      // Explicitly keep digital stock private; only storefront images receive public-read access.
      permissions: isImage ? [Permission.read(Role.any())] : [],
    });
    const path = `${STORAGE_BUCKET_ID}:${file.$id}`;
    if (isImage) {
      // Build the public file-view URL from the configured Appwrite endpoint.
      // This avoids SDK URL-object serialization differences between versions.
      const imageUrl = new URL(
        `${APPWRITE_ENDPOINT!.replace(/\/+$/, '')}/storage/buckets/${encodeURIComponent(STORAGE_BUCKET_ID)}/files/${encodeURIComponent(file.$id)}/view`,
      );
      imageUrl.searchParams.set('project', APPWRITE_PROJECT_ID!);
      const publicImageUrl = imageUrl.toString();
      if (imageUrl.protocol !== 'https:') throw new Error('Appwrite could not construct a public HTTPS image URL.');
      response.status(200).json({ imageUrl: publicImageUrl, path, fileName: file.name });
    } else {
      response.status(200).json({ path, fileName: file.name, contentHash: createHash('sha256').update(buffer).digest('hex'), contentType });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The file upload could not be completed.';
    const status = message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500;
    response.status(status).json({ error: message });
  }
}

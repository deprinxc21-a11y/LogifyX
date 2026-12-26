import { getAuthenticatedUser, getRecord, getStorage, TABLES, STORAGE_BUCKET_ID, type StoredRecord } from '../../_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  send: (body: Buffer) => void;
};
type Order = StoredRecord & {
  userId?: string;
  email: string;
  status: string;
  items: Array<{ id: number; quantity: number }>;
  deliveredFiles?: Array<{ itemId?:string; productId: number; fileName: string; storagePath: string }>;
};

export default async function handler(request: Request, response: ApiResponse) {
  try {
    if (request.method !== 'GET') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const user = await getAuthenticatedUser(request);
    const parts = new URL(request.url).pathname.split('/').filter(Boolean);
    const reference = decodeURIComponent(parts[parts.length - 2] ?? '');
    const downloadKey = decodeURIComponent(parts[parts.length - 1] ?? '');
    const productId = Number(downloadKey);
    if (!reference || !downloadKey || ( !Number.isInteger(productId) || productId < 1) && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(downloadKey)) {
      response.status(400).json({ error: 'Invalid download request.' }); return;
    }
    const order = await getRecord<Order>(TABLES.orders, reference);
    if (!order || order.status !== 'paid' || order.fulfillmentStatus !== 'delivered') { response.status(404).json({ error: 'A paid and delivered order for this download could not be found.' }); return; }
    const ownsOrder = order.userId === user.$id || (user.emailVerification === true && order.email?.toLowerCase() === user.email?.toLowerCase());
    if (!ownsOrder) { response.status(403).json({ error: 'This purchase does not belong to your account.' }); return; }
    const delivered = order.deliveredFiles?.find(file => file.itemId ? file.itemId === downloadKey : Number(file.productId) === productId);
    if (!delivered || !order.items?.some(item => Number(item.id) === Number(delivered.productId))) {
      response.status(403).json({ error: 'This product is not part of the order.' }); return;
    }
    if (!delivered?.storagePath) { response.status(404).json({ error: 'The digital download is not attached to this order yet.' }); return; }
    const [bucketId, fileId] = delivered.storagePath.split(':');
    if (bucketId !== STORAGE_BUCKET_ID || !fileId || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(fileId)) {
      response.status(500).json({ error: 'The stored download reference is invalid.' }); return;
    }
    const storage = getStorage();
    const metadata = await storage.getFile({ bucketId, fileId });
    const permissions = Array.isArray(metadata.$permissions) ? metadata.$permissions as string[] : [];
    if (permissions.some(permission => /^read\\(\\\"any\\\"\\)$/.test(permission))) {
      response.status(403).json({ error: 'This digital file is not private. Contact LogifyX support before downloading.' }); return;
    }
    const binary = await storage.getFileDownload({ bucketId, fileId });
    const filename = (delivered.fileName || metadata.name || 'download').replace(/[\r\n"\\]/g, '_');
    response.setHeader('Content-Type', metadata.mimeType || 'application/octet-stream');
    response.setHeader('Content-Length', String(binary.byteLength));
    response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    response.setHeader('Cache-Control', 'private, no-store, max-age=0');
    response.status(200).send(Buffer.from(binary));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The download could not be started.';
    const status = message.includes('Authentication') ? 401 : message.includes('not found') ? 404 : 500;
    response.status(status).json({ error: message });
  }
}

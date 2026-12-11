import { requireAdmin } from '../../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

export default async function handler(request: Request, response: ApiResponse) {
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  try {
    await requireAdmin(request);
    response.status(503).json({
      error: 'This AI feature is temporarily unavailable while LogifyX is being migrated. Your account and marketplace data are not affected.',
      code: 'AI_PROVIDER_NOT_CONFIGURED',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Authentication failed.';
    response.status(message.includes('Administrator') ? 403 : 401).json({ error: message });
  }
}

import { getAuthenticatedUser, requireAdmin } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

/**
 * AI features previously depended on AppDeploy's proprietary AI service.
 * Keep the endpoints explicit while no replacement provider is configured.
 * This avoids misleading 404s and never fabricates AI-generated content.
 */
export default async function handler(request: Request, response: ApiResponse) {
  const path = new URL(request.url).pathname;
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    if (path.includes('/admin/')) {
      await requireAdmin(request);
    } else if (path.endsWith('/account/ai-support')) {
      await getAuthenticatedUser(request);
    }

    response.status(503).json({
      error: 'This AI feature is temporarily unavailable while LogifyX is being migrated. Your account and marketplace data are not affected.',
      code: 'AI_PROVIDER_NOT_CONFIGURED',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Authentication failed.';
    const status = message.includes('Administrator') ? 403 : 401;
    response.status(status).json({ error: message });
  }
}

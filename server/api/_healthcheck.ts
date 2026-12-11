type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: Record<string, unknown>) => void;
};

export default async function handler(_request: unknown, response: ApiResponse) {
  const endpoint = process.env.APPWRITE_ENDPOINT?.trim().replace(/\/+$/, '');
  const configured = Boolean(
    endpoint &&
    process.env.APPWRITE_PROJECT_ID &&
    process.env.APPWRITE_API_KEY
  );

  if (!configured || !endpoint) {
    response.status(503).json({
      ok: false,
      service: 'logifyx-api',
      appwriteConfigured: false,
      appwriteReachable: false,
      message: 'Appwrite server environment variables are not configured.'
    });
    return;
  }

  const startedAt = Date.now();
  try {
    const probe = await fetch(`${endpoint}/health/version`, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
      headers: { accept: 'application/json' }
    });
    response.status(probe.ok ? 200 : 502).json({
      ok: probe.ok,
      service: 'logifyx-api',
      appwriteConfigured: true,
      appwriteReachable: true,
      appwriteHttpStatus: probe.status,
      latencyMs: Date.now() - startedAt,
      message: probe.ok
        ? 'Appwrite endpoint is reachable from the Vercel server.'
        : 'Appwrite endpoint responded, but its health check was not successful.'
    });
  } catch (error) {
    response.status(502).json({
      ok: false,
      service: 'logifyx-api',
      appwriteConfigured: true,
      appwriteReachable: false,
      latencyMs: Date.now() - startedAt,
      errorType: error instanceof Error ? error.name : 'UnknownError',
      message: 'Vercel could not reach the Appwrite endpoint.'
    });
  }
}

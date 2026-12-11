type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: Record<string, unknown>) => void;
};

export default async function handler(_request: unknown, response: ApiResponse) {
  const endpoint = process.env.APPWRITE_ENDPOINT?.trim().replace(/\/+$/, '');
  const projectId = process.env.APPWRITE_PROJECT_ID;
  const apiKey = process.env.APPWRITE_API_KEY;
  const configured = Boolean(endpoint && projectId && apiKey);

  if (!configured || !endpoint || !projectId || !apiKey) {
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
    const probe = await fetch(
      `${endpoint}/tablesdb/logifyx/tables/logifyx_catalogue/rows?queries%5B%5D=limit(1)`,
      {
        method: 'GET',
        signal: AbortSignal.timeout(10000),
        headers: {
          accept: 'application/json',
          'X-Appwrite-Project': projectId,
          'X-Appwrite-Key': apiKey
        }
      }
    );

    response.status(probe.ok ? 200 : 502).json({
      ok: probe.ok,
      service: 'logifyx-api',
      appwriteConfigured: true,
      appwriteReachable: true,
      databaseAccess: probe.ok,
      appwriteHttpStatus: probe.status,
      latencyMs: Date.now() - startedAt,
      message: probe.ok
        ? 'Vercel can reach Appwrite and read the LogifyX catalogue table.'
        : 'Appwrite responded, but the authenticated catalogue read was rejected.'
    });
  } catch (error) {
    response.status(502).json({
      ok: false,
      service: 'logifyx-api',
      appwriteConfigured: true,
      appwriteReachable: false,
      databaseAccess: false,
      latencyMs: Date.now() - startedAt,
      errorType: error instanceof Error ? error.name : 'UnknownError',
      message: 'Vercel could not complete the authenticated Appwrite catalogue request.'
    });
  }
}

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: Record<string, unknown>) => void;
};

export default function handler(_request: unknown, response: ApiResponse) {
  const configured = Boolean(
    process.env.APPWRITE_ENDPOINT &&
    process.env.APPWRITE_PROJECT_ID &&
    process.env.APPWRITE_API_KEY
  );

  response.status(configured ? 200 : 503).json({
    ok: configured,
    service: 'logifyx-api',
    appwriteConfigured: configured,
    message: configured
      ? 'Server environment variables are present.'
      : 'Appwrite server environment variables are not configured.'
  });
}

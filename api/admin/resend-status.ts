import handler from '../../server/api/admin/resend-status';

export default async function resendStatusRoute(request: Request): Promise<Response> {
  let statusCode = 200;
  let payload: unknown = {};

  await handler(request, {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: unknown) {
      payload = body;
    },
  });

  return Response.json(payload, { status: statusCode });
}

import handler from '../../server/api/admin/product-image';

export default async function productImageRoute(request: Request): Promise<Response> {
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

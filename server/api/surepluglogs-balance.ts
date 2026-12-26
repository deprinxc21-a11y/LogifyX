import balanceAction from './surepluglogs/[action].js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

export default async function handler(request: Request, response: ApiResponse) {
  const url = new URL(request.url);
  url.pathname = '/api/surepluglogs/balance';
  const routedRequest = new Request(url.toString(), {
    method: request.method,
    headers: request.headers,
  });
  return balanceAction(routedRequest, response);
}

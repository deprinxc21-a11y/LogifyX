import resendTestHandler from '../server/api/admin/resend-test.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
};

export default async function handler(request: Request, response: ApiResponse) {
  return resendTestHandler(request, response);
}

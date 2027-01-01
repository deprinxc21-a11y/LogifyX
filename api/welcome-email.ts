import welcomeHandler from '../server/api/auth/welcome.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

export default async function handler(request: Request, response: ApiResponse) {
  return welcomeHandler(request, response);
}

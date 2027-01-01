import { getAuthenticatedUser, isAdminEmail } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

export default async function handler(request: Request, response: ApiResponse) {
  try {
    const user = await getAuthenticatedUser(request);
    response.status(200).json({ allowed: isAdminEmail(user.email) });
  } catch {
    response.status(401).json({ allowed: false, error: 'Authentication required.' });
  }
}

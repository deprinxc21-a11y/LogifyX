import { Account, Client, Databases, Storage } from 'node-appwrite';

const endpoint = process.env.APPWRITE_ENDPOINT;
const projectId = process.env.APPWRITE_PROJECT_ID;
const apiKey = process.env.APPWRITE_API_KEY;

function requireServerConfig() {
  if (!endpoint || !projectId || !apiKey) {
    throw new Error('Appwrite server configuration is incomplete. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID and APPWRITE_API_KEY in Vercel.');
  }
}

export function getAdminClient(): Client {
  requireServerConfig();
  return new Client()
    .setEndpoint(endpoint!)
    .setProject(projectId!)
    .setKey(apiKey!);
}

export function getDatabases(): Databases {
  return new Databases(getAdminClient());
}

export function getStorage(): Storage {
  return new Storage(getAdminClient());
}

/**
 * Verify the Appwrite user JWT sent by the browser.
 * Never accept a user ID or email supplied in the request body as identity.
 */
export async function getAuthenticatedUser(request: Request) {
  requireServerConfig();
  const authorization = request.headers.get('authorization') ?? '';
  const match = authorization.match(/^Bearer\\s+(.+)$/i);
  if (!match) {
    throw new Error('Authentication required.');
  }

  const userClient = new Client()
    .setEndpoint(endpoint!)
    .setProject(projectId!)
    .setJWT(match[1]);

  return new Account(userClient).get();
}

const ADMIN_EMAILS = new Set(['deprinxc21@gmail.com']);

export function isAdminEmail(email?: string | null): boolean {
  return ADMIN_EMAILS.has((email ?? '').trim().toLowerCase());
}

export async function requireAdmin(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!isAdminEmail(user.email)) {
    throw new Error('Administrator access required.');
  }
  return user;
}

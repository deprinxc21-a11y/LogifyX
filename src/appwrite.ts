import { Account, Client, ID } from 'appwrite';

export const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1')
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID || '6b18735400303227e97f');

export const account = new Account(client);

export type LogifyXUser = {
  userId: string;
  email?: string;
  name?: string;
  role?: string;
};

export async function getCurrentUser(): Promise<LogifyXUser | null> {
  try {
    const user = await account.get();
    return { userId: user.$id, email: user.email, name: user.name };
  } catch {
    return null;
  }
}

export async function signIn(email: string, password: string): Promise<LogifyXUser> {
  await account.createEmailPasswordSession(email.trim(), password);
  const user = await account.get();
  return { userId: user.$id, email: user.email, name: user.name };
}

export async function signUp(name: string, email: string, password: string): Promise<LogifyXUser> {
  await account.create(ID.unique(), email.trim(), password, name.trim());
  return signIn(email, password);
}

export async function signOut(): Promise<void> {
  await account.deleteSession('current');
}

export async function getUserJwt(): Promise<string | null> {
  try {
    const result = await account.createJWT();
    return result.jwt;
  } catch {
    return null;
  }
}

export async function pingAppwrite(): Promise<void> {
  try {
    await client.ping();
    console.info('[Appwrite] Connection successful.');
  } catch (error) {
    console.error('[Appwrite] Connection check failed:', error);
  }
}

export async function requestPasswordRecovery(email: string): Promise<void> {
  const redirectUrl = new URL('/', window.location.origin);
  redirectUrl.searchParams.set('recovery', '1');
  await account.createRecovery(email.trim(), redirectUrl.toString());
}

export async function completePasswordRecovery(userId: string, secret: string, password: string): Promise<void> {
  await account.updateRecovery(userId, secret, password, password);
}

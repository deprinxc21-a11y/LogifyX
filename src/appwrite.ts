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
  const user = await signIn(email, password);
  // Registration must succeed even if the email provider is temporarily unavailable.
  try {
    const jwt = await getUserJwt();
    if (!jwt) {
      console.error('[LogifyX welcome email] Skipped: Appwrite did not return a user JWT after registration.');
    } else {
      const response = await fetch('/api/welcome-email', {
        method: 'POST',
        headers: { Authorization: `Bearer ${jwt}` },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error('[LogifyX welcome email] Failed:', {
          status: response.status,
          result: result?.status || 'unknown',
          error: result?.error || 'No error detail returned',
        });
      } else {
        console.info('[LogifyX welcome email] Provider accepted:', {
          status: result?.status || 'unknown',
          messageIdPresent: Boolean(result?.providerMessageId),
        });
      }
    }
  } catch (error) {
    console.error('[LogifyX welcome email] Request failed:', error instanceof Error ? error.name : 'unknown');
  }
  return user;
}

export async function signOut(): Promise<void> {
  await account.deleteSession('current');
}

export async function getUserJwt(): Promise<string | null> {
  try {
    const result = await account.createJWT();
    return result.jwt;
  } catch (error) {
    console.warn('[LogifyX auth] JWT creation failed:', error instanceof Error ? error.name : 'unknown');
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

export async function requestPasswordRecovery(email: string): Promise<string> {
  const recovery = await account.createRecovery(email.trim(), `${window.location.origin}/?recovery=1`);
  return recovery.userId;
}

export async function completePasswordRecovery(userId: string, secret: string, password: string): Promise<void> {
  await account.updateRecovery(userId, secret.trim(), password);
}

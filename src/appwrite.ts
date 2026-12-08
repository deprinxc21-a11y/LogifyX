import { Client } from 'appwrite';

// Public project configuration. Never put an Appwrite API key in browser code.
export const client = new Client()
  .setEndpoint('https://fra.cloud.appwrite.io/v1')
  .setProject('6b18735400303227e97f');

export async function pingAppwrite(): Promise<void> {
  try {
    await client.ping();
    console.info('[Appwrite] Connection successful.');
  } catch (error) {
    console.error('[Appwrite] Connection check failed:', error);
  }
}

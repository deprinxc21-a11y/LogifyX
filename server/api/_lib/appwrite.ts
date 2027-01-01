import { Client, Storage, TablesDB } from 'node-appwrite';

export const APPWRITE_ENDPOINT = process.env.APPWRITE_ENDPOINT;
export const APPWRITE_PROJECT_ID = process.env.APPWRITE_PROJECT_ID;
const endpoint = APPWRITE_ENDPOINT;
const projectId = APPWRITE_PROJECT_ID;
const apiKey = process.env.APPWRITE_API_KEY;

export const DATABASE_ID = 'logifyx';
export const TABLES = {
  catalogue: 'logifyx_catalogue',
  orders: 'logifyx_orders',
  inventory: 'logifyx_inventory',
  wallets: 'logifyx_wallets',
  topups: 'logifyx_wallet_topups',
  ledger: 'logifyx_wallet_ledger',
  promoCodes: 'logifyx_promo_codes',
  promoClaims: 'logifyx_promo_claims',
  promoSettings: 'logifyx_promo_settings',
  tickets: 'logifyx_support_tickets',
  providerOrders: 'logifyx_provider_orders',
} as const;
export const STORAGE_BUCKET_ID = 'logifyx_product_images';

function requireServerConfig() {
  if (!endpoint || !projectId || !apiKey) {
    throw new Error('Appwrite server configuration is incomplete. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID and APPWRITE_API_KEY in Vercel.');
  }
}

export function getAdminClient(): Client {
  requireServerConfig();
  return new Client().setEndpoint(endpoint!).setProject(projectId!).setKey(apiKey!);
}

export function getTablesDB(): TablesDB {
  return new TablesDB(getAdminClient());
}

export function getStorage(): Storage {
  return new Storage(getAdminClient());
}

/** Verify the Appwrite user JWT sent by the browser. Never trust identity in request bodies. */
export async function getAuthenticatedUser(request: Request): Promise<{ $id: string; email?: string; emailVerification?: boolean; [key: string]: any }> {
  requireServerConfig();
  const authorization = request.headers.get('authorization') ?? '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error('Authentication required.');

  // Use the native Node fetch implementation for JWT verification.
  // The Appwrite Node SDK's fetch adapter can conflict with Vercel's
  // Undici dispatcher ("invalid onError method") in some serverless runs.
  const response = await fetch(`${endpoint!.replace(/\/+$/, '')}/account`, {
    method: 'GET',
    headers: {
      accept: 'application/json',
      'X-Appwrite-Project': projectId!,
      'X-Appwrite-JWT': match[1],
    },
    signal: AbortSignal.timeout(12000),
  });

  const responseText = await response.text();
  let user: Record<string, any> = {};
  try {
    user = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error('Appwrite returned an invalid authentication response.');
  }

  if (!response.ok) {
    const error = new Error(
      response.status === 401 || response.status === 403
        ? 'Authentication required.'
        : 'Appwrite authentication request failed.',
    ) as Error & { code?: number };
    error.code = response.status;
    throw error;
  }

  if (typeof user.$id !== 'string' || !user.$id) {
    throw new Error('Appwrite returned an invalid user identity.');
  }
  return user as { $id: string; email?: string; emailVerification?: boolean; [key: string]: any };
}

const ADMIN_EMAILS = new Set(['deprinxz1@gmail.com', 'deprinxc21@gmail.com']);
export function getAdminAlertEmails(): string[] { return [...ADMIN_EMAILS]; }

export function isAdminEmail(email?: string | null): boolean {
  return ADMIN_EMAILS.has((email ?? '').trim().toLowerCase());
}

export async function requireAdmin(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!isAdminEmail(user.email)) throw new Error('Administrator access required.');
  return user;
}

export type StoredRecord = Record<string, any> & { id: string };

function mergePayload(base: Record<string, any>, next: Record<string, any>): Record<string, any> {
  const merged: Record<string, any> = { ...base };
  for (const [key, value] of Object.entries(next)) {
    const previous = merged[key];
    if (value && typeof value === 'object' && !Array.isArray(value) &&
        previous && typeof previous === 'object' && !Array.isArray(previous)) {
      merged[key] = mergePayload(previous as Record<string, any>, value as Record<string, any>);
    } else {
      merged[key] = value;
    }
  }
  return merged;
}

function unpackPayload(value: unknown, depth = 0): Record<string, any> {
  if (depth >= 6 || typeof value !== 'string') return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const current = parsed as Record<string, any>;
    // Unwrap older double-serialized records from the inside out. The outer
    // wrapper is newer and therefore takes precedence, while nested objects
    // (such as provider details) retain fields present at either layer.
    const nested = unpackPayload(current.payload, depth + 1);
    const own = Object.fromEntries(Object.entries(current).filter(([key]) => key !== 'payload'));
    return mergePayload(nested, own);
  } catch {
    return {};
  }
}

function parseRow(row: Record<string, any>): StoredRecord {
  const payload = unpackPayload(row.payload);
  // Typed Appwrite columns are authoritative when populated. Null database
  // columns must not erase values kept only in the JSON payload.
  const columns = Object.fromEntries(
    Object.entries(row).filter(([key, value]) => key !== 'payload' && value !== null && value !== undefined),
  );
  return {
    ...payload,
    ...columns,
    // Keep the serialized payload available to callers that parse record.payload.
    // The expanded fields above are convenient for typed access, but dropping the
    // raw column made Site Editor (and other payload-backed records) unreadable.
    payload: typeof row.payload === 'string' ? row.payload : JSON.stringify(payload),
    ...(row.balanceKobo !== undefined ? { balanceKobo: Number(row.balanceKobo) } : {}),
    id: String(row.$id ?? row.id ?? ''),
  };
}
function rowData(record: Record<string, any>) {
  return {
    payload: JSON.stringify(record),
    ...(typeof record.userId === 'string' ? { userId: record.userId } : {}),
    ...(typeof record.status === 'string' ? { status: record.status } : {}),
    ...(Number.isInteger(record.productId) ? { productId: record.productId } : {}),
    ...(typeof record.email === 'string' ? { email: record.email.slice(0, 320) } : {}),
    ...(Number.isFinite(record.amount) ? { amount: Math.trunc(record.amount) } : {}),
    ...(Number.isSafeInteger(record.balanceKobo) ? { balanceKobo: record.balanceKobo } : {}),
    ...(Number.isSafeInteger(record.bonusBalanceKobo) ? { bonusBalanceKobo: record.bonusBalanceKobo } : {}),
    ...(typeof record.kind === 'string' && record.kind.length <= 8 ? { kind: record.kind } : {}),
    ...(Number.isSafeInteger(record.amountKobo) ? { amountKobo: record.amountKobo } : {}),
    ...(typeof record.providerOrderId === 'string' ? { providerOrderId: record.providerOrderId.slice(0, 100) } : {}),
    ...(typeof record.createdAt === 'string' ? { createdAt: record.createdAt } : {}),
    // updatedAt remains in the JSON payload; not every Appwrite table defines this column.
    // Sending it as a typed column makes support-ticket writes fail with Unknown attribute.

  };
}

export async function getRecord<T extends StoredRecord = StoredRecord>(tableId: string, id: string): Promise<T | null> {
  try {
    const row = await getTablesDB().getRow({ databaseId: DATABASE_ID, tableId, rowId: id });
    return parseRow(row as unknown as Record<string, any>) as T;
  } catch (error) {
    if ((error as { code?: number })?.code === 404) return null;
    throw error;
  }
}

export async function listRecords<T extends StoredRecord = StoredRecord>(tableId: string, queries: string[] = []): Promise<T[]> {
  requireServerConfig();
  const allRows: Record<string, any>[] = [];
  const pageSize = 100;
  let offset = 0;

  while (true) {
    const url = new URL(`${endpoint!.replace(/\/+$/, '')}/tablesdb/${encodeURIComponent(DATABASE_ID)}/tables/${encodeURIComponent(tableId)}/rows`);
    url.searchParams.append('queries[]', JSON.stringify({ method: 'limit', values: [pageSize] }));
    if (offset > 0) url.searchParams.append('queries[]', JSON.stringify({ method: 'cursorAfter', values: [String(allRows[allRows.length - 1]?.$id ?? '')] }));
    for (const query of queries) url.searchParams.append('queries[]', query);

    const result = await fetch(url, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        'X-Appwrite-Project': projectId!,
        'X-Appwrite-Key': apiKey!,
      },
      signal: AbortSignal.timeout(15000),
    });

    const responseText = await result.text();
    if (!result.ok) {
      let message = `Appwrite listRows failed with HTTP ${result.status}.`;
      try {
        const parsed = JSON.parse(responseText);
        if (typeof parsed.message === 'string') message = parsed.message;
      } catch { /* keep safe HTTP message */ }
      throw new Error(message);
    }

    const data = JSON.parse(responseText) as { rows?: Record<string, any>[] };
    const rows = data.rows ?? [];
    allRows.push(...rows);
    if (rows.length < pageSize) break;
    offset += rows.length;
  }

  return allRows.map(row => parseRow(row)) as T[];
}

export async function createRecord(tableId: string, id: string, record: Record<string, any>, transactionId?: string): Promise<void> {
  await getTablesDB().createRow({
    databaseId: DATABASE_ID,
    tableId,
    rowId: id,
    data: rowData(record),
    ...(transactionId ? { transactionId } : {}),
  });
}

function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => sameValue(value, right[index]));
  }
  const leftObject = left as Record<string, unknown>;
  const rightObject = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftObject).sort();
  const rightKeys = Object.keys(rightObject).sort();
  return leftKeys.length === rightKeys.length &&
    leftKeys.every((key, index) => key === rightKeys[index] && sameValue(leftObject[key], rightObject[key]));
}

export async function updateRecord(tableId: string, id: string, patch: Record<string, any>, transactionId?: string, expected?: Record<string, any>): Promise<StoredRecord> {
  const current = await getRecord(tableId, id);
  if (!current) throw new Error('Record not found.');
  // Expected values can contain nested payload objects (for example refundRequest).
  // Compare their contents, not object identity: each Appwrite read creates fresh objects.
  if (expected && Object.entries(expected).some(([key, value]) => !sameValue(current[key], value))) throw new Error('Record changed before transaction staging.');
  const updated = { ...current, ...patch, id };
  await getTablesDB().updateRow({
    databaseId: DATABASE_ID,
    tableId,
    rowId: id,
    data: rowData(updated),
    ...(transactionId ? { transactionId } : {}),
  });
  return updated;
}

/** Resolve a customer's account email server-side for transactional notices.
 * Uses the Appwrite server key; never expose this endpoint or key to the browser.
 */
export async function getUserEmailById(userId: string): Promise<string | null> {
  requireServerConfig();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(userId)) return null;
  const response = await fetch(
    `${endpoint!.replace(/\/+$/, '')}/users/${encodeURIComponent(userId)}`,
    {
      method: 'GET',
      headers: { accept: 'application/json', 'X-Appwrite-Project': projectId!, 'X-Appwrite-Key': apiKey! },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) return null;
  const user = await response.json() as { email?: unknown; emailVerification?: unknown };
  const email = typeof user.email === 'string' ? user.email.trim() : '';
  return user.emailVerification === true && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

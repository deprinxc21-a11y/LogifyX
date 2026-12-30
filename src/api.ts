import { getUserJwt } from './appwrite';

type ApiResponse<T = any> = { data: T };

async function request<T>(method: string, path: string, body?: unknown): Promise<ApiResponse<T>> {
  const jwt = await getUserJwt();
  const response = await fetch(path, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = String(data?.code || data?.reason || `HTTP_${response.status}`);
    const message = String(data?.error || data?.message || `Request failed (${code}). Please try again.`);
    const error = Object.assign(new Error(message), { status: response.status, data, code, path, method });
    console.error('[LogifyX API]', { method, path, status: response.status, code, message });
    throw error;
  }
  return { data } as ApiResponse<T>;
}

async function download(path: string): Promise<Blob> {
  const jwt = await getUserJwt();
  const response = await fetch(path, { headers: jwt ? { Authorization: `Bearer ${jwt}` } : {} });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const code = String(data?.code || data?.reason || `HTTP_${response.status}`);
    const message = String(data?.error || data?.message || `Download failed (${code}).`);
    console.error('[LogifyX API download]', { path, status: response.status, code, message });
    throw Object.assign(new Error(message), { status: response.status, data, code, path });
  }
  return response.blob();
}

export const api = {
  get: <T = any>(path: string) => request<T>('GET', path),
  post: <T = any>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T = any>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  download,
};

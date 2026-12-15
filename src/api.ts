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
    throw Object.assign(new Error(typeof data.error === 'string' ? data.error : data.message || `Request failed (${response.status})`), { status: response.status, data });
  }
  return { data } as ApiResponse<T>;
}

async function download(path: string): Promise<Blob> {
  const jwt = await getUserJwt();
  const response = await fetch(path, { headers: jwt ? { Authorization: `Bearer ${jwt}` } : {} });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(typeof data.error === 'string' ? data.error : `Download failed (${response.status})`);
  }
  return response.blob();
}

export const api = {
  get: <T = any>(path: string) => request<T>('GET', path),
  post: <T = any>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T = any>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  download,
};

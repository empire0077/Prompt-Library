import type { ApiRequest, ApiResponse } from '../shared/api';

type Transport = (req: ApiRequest) => Promise<ApiResponse>;

export interface Client {
  send: Transport;
  signIn(): void;
  signOut(): Promise<void>;
  /** The demo page cannot save files, so it hides the download buttons. */
  canDownload: boolean;
  demo: boolean;
}

export const server: Client = {
  async send({ method, path, body }) {
    try {
      const res = await fetch(`/api/${path}`, {
        method,
        ...(method !== 'GET' && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
      });
      return { status: res.status, body: await res.json() };
    } catch {
      return { status: 0, body: { error: 'เชื่อมต่อระบบไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่' } };
    }
  },
  signIn() { location.href = '/api/auth/start'; },
  async signOut() { await fetch('/api/auth/signout', { method: 'POST' }); },
  canDownload: true,
  demo: false,
};

let client = server;
export const useClient = (c: Client) => { client = c; };
export const getClient = () => client;

export async function call<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await client.send({ method, path, body });
  if (res.status !== 200) throw new Error((res.body as { error?: string })?.error ?? 'ระบบขัดข้อง ลองใหม่อีกครั้ง');
  return res.body as T;
}

/** Small per-browser conveniences. The page works without them. */
export function remember<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(`hub:${key}`) ?? '') as T; } catch { return fallback; }
}
/** Returns false when the browser's storage is full or blocked. */
export function keep(key: string, value: unknown): boolean {
  try { localStorage.setItem(`hub:${key}`, JSON.stringify(value)); return true; } catch { return false; }
}
export function forget(key: string) {
  try { localStorage.removeItem(`hub:${key}`); } catch { /* nothing was kept */ }
}

export function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

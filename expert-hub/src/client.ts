import type { ApiRequest, ApiResponse } from '../shared/api';

type Transport = (req: ApiRequest) => Promise<ApiResponse>;

export interface Client {
  send: Transport;
  signIn(): void;
  signOut(): Promise<void>;
  /** False when the file was not saved. */
  download(name: string, data: string | Uint8Array): Promise<boolean>;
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
  signIn() { location.href = `/api/auth/start?to=${encodeURIComponent(location.hash)}`; },
  async signOut() { await fetch('/api/auth/signout', { method: 'POST' }); },
  async download(name, data) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data as BlobPart], { type: typeof data === 'string' ? 'text/plain;charset=utf-8' : 'application/zip' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  },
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

/** What was typed into the blanks of each item, kept until the tab is closed. In memory when the browser blocks storage. */
const typed = new Map<string, string>();
const FILLED = 'hub:filled-';
export function filled(id: number): Record<string, string> {
  let text = typed.get(FILLED + id);
  try { text = sessionStorage.getItem(FILLED + id) ?? text; } catch { /* the copy in memory is used */ }
  return text ? JSON.parse(text) : {};
}
export function keepFilled(id: number, values: Record<string, string>) {
  const text = JSON.stringify(values);
  typed.set(FILLED + id, text);
  try { sessionStorage.setItem(FILLED + id, text); } catch { /* kept in memory */ }
}
/** The next person on a shared computer must not see it. */
export function forgetFilled() {
  typed.clear();
  try { for (const k of Object.keys(sessionStorage)) if (k.startsWith(FILLED)) sessionStorage.removeItem(k); } catch { /* nothing was kept */ }
}

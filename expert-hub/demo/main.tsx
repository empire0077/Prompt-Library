import { createRoot } from 'react-dom/client';
import { handleApi } from '../shared/api';
import { MemoryStore, type MemoryState, type Seed } from '../shared/memoryStore';
import { qualityOf } from '../shared/quality';
import { STARTERS } from '../shared/starters';
import type { User } from '../shared/types';
import App from '../src/App';
import { keep, remember, useClient } from '../src/client';
import '../src/styles.css';
import { EXAMPLES } from './examples';
import { showLooks } from './looks';

/** The real API code, running in the page on a copy of the library. */
const VERSION = 1;
/** Stands in for the picture of a Google account. */
const PICTURE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' fill='%23d7dbe3'/%3E%3Ccircle cx='20' cy='16' r='7' fill='%23596275'/%3E%3Cpath d='M6 40a14 14 0 0 1 28 0z' fill='%23596275'/%3E%3C/svg%3E";
const MEMBER: User = { id: 1, email: 'demo@example.com', name: 'ผู้ทดลองใช้', avatar: PICTURE, role: 'admin' };

async function start() {
  let extra: Seed[] = [];
  try {
    const res = await fetch('./library.json');
    if (res.ok) extra = await res.json();
  } catch { /* the page still works with the starter content */ }

  const saved = remember<{ version: number; state: MemoryState } | null>('demo', null);
  const save = () => keep('demo', { version: VERSION, state: store.state });
  const store: MemoryStore = saved?.version === VERSION ? new MemoryStore(saved.state, save) : MemoryStore.fromSeeds([...extra, ...STARTERS], save);
  // A browser that kept an earlier copy gets the new items and samples, and keeps its own changes.
  for (const seed of extra) {
    const known = store.state.rows.some(r => r.item.id === seed.id);
    store.addOnce(seed);
    const row = store.state.rows.find(r => r.item.id === seed.id)!;
    if (!known) row.item.uses = seed.uses ?? 0;
    if (!row.sample && seed.sample) {
      row.sample = seed.sample;
      row.item.hasSample = true;
      row.item.quality = qualityOf(row.item.type, row.versions.at(-1)!.content, seed.sample);
    }
  }
  for (const { files, ...seed } of EXAMPLES) store.addOnce(seed, files);
  await store.archiveItem(9901); // an earlier example that browsers may still hold
  let user: User | null = remember('demo-member', false) ? MEMBER : null;
  const setUser = (u: User | null) => { user = u; keep('demo-member', !!u); };

  let refresh = () => {};
  const render = () => {
    const root = createRoot(document.getElementById('root')!);
    refresh = () => { root.unmount(); render(); };
    root.render(<App />);
  };
  useClient({
    // A copy each way, as over a network, so the page cannot change stored data by accident.
    send: async req => structuredClone(await handleApi(store, user, structuredClone(req))),
    signIn() { setUser(MEMBER); refresh(); },
    async signOut() { setUser(null); },
    // The page around the demo saves files, after asking the person.
    async download(filename, data) {
      const claude = (window as unknown as { claude?: { use(name: string): Promise<{ save(f: { filename: string; data: string | Uint8Array }): Promise<unknown> } | null> } }).claude;
      const files = await claude?.use('downloads');
      if (!files) throw new Error('หน้านี้ดาวน์โหลดไม่ได้ เปิดตัวทดลองในเบราว์เซอร์แล้วลองใหม่');
      try { await files.save({ filename, data }); return true; } catch { return false; }
    },
    demo: true,
  });
  render();
  showLooks();
}
start();

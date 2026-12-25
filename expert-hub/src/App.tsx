import { Bookmark, ChartNoAxesColumn, Compass, House, LogOut, Moon, Package, Plus, Search, Sun, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, categoryOf } from '../shared/categories';
import type { Catalog, Item, ItemType } from '../shared/types';
import Browse from './Browse';
import { call, getClient, keep, remember } from './client';
import Detail from './Detail';
import Editor from './Editor';
import Home from './Home';
import { HubContext, type Hub } from './hub';
import { CATEGORY_ICONS } from './List';
import { Insights, Mine } from './Mine';
import { useTheme } from './theme';
import Workforce from './Workforce';

const SKILLS: ItemType[] = ['skill'];
const readHash = (url: string) => { try { return decodeURIComponent(new URL(url).hash.slice(1)); } catch { return ''; } };
const currentHash = () => readHash(location.href);
const itemIn = (hash: string) => (/^item-\d+$/.test(hash) ? Number(hash.slice(5)) : null);

/** The mark and the violet of the original Prompt Library. */
export function Logo() {
  return (
    <a className="logo" href="#home" aria-label="Prompt Marketplace หน้าแรก">
      <svg viewBox="16 6 70 92" aria-hidden="true">
        <rect x="28" y="10" width="44" height="54" rx="8" fill="#fff" stroke="#cbd5e1" strokeWidth="1.5" />
        <path d="M50 82v14l5-5 5 5V82z" fill="#5b21b6" /><rect x="20" y="24" width="62" height="60" rx="14" fill="#8b5cf6" />
        <path d="M37 36h28a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H47l-7 6v-6h-3a6 6 0 0 1-6-6V42a6 6 0 0 1 6-6z" fill="#fff" />
        <path d="M51 41c0 6-4 11-11 11 7 0 11 5 11 11 0-6 4-11 11-11-7 0-11-5-11-11z" fill="#7c3aed" />
      </svg>
      <span><b>PROMPT</b> MARKETPLACE</span>
    </a>
  );
}

export default function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [failed, setFailed] = useState('');
  const [hash, setHash] = useState(currentHash);
  const [page, setPage] = useState(() => (itemIn(currentHash()) ? 'home' : currentHash() || 'home'));
  const [query, setQueryNow] = useState('');
  const [toast, setToast] = useState('');
  const [why, setWhy] = useState('');
  const [job, setJobNow] = useState<string | null>(() => remember('job', null));
  const [recentIds, setRecentIds] = useState<number[]>(() => remember('recent', []));
  const searchBox = useRef<HTMLInputElement>(null);
  const client = getClient();
  const { theme, setTheme } = useTheme();

  const reload = useCallback(async () => {
    try { setCatalog(await call<Catalog>('GET', 'catalog')); setFailed(''); } catch (e) { setFailed((e as Error).message); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  useEffect(() => {
    const onHash = (e: HashChangeEvent) => {
      const next = readHash(e.newURL) || 'home';
      setHash(next);
      if (itemIn(next)) return; // details open on top of the page behind them
      setPage(prev => { if (prev !== next) { setQueryNow(''); scrollTo(0, 0); } return next; });
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  const say = useCallback((text: string) => setToast(text), []);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('signin') !== 'failed') return;
    history.replaceState(null, '', location.pathname);
    say('เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง');
  }, [say]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // On the home page the header's search box appears once the large one has scrolled away.
  const [past, setPast] = useState(false);
  useEffect(() => {
    const onScroll = () => setPast(scrollY > 340);
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, []);

  const searching = query.trim() !== '';
  const setQuery = (q: string) => { if (!searching && q.trim()) scrollTo(0, 0); setQueryNow(q); };
  // The home page's search box gives way to the one in the header as soon as something is typed.
  useEffect(() => {
    if (!searching) return;
    const box = searchBox.current;
    if (box && document.activeElement !== box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
  }, [searching]);

  // On phones the menu is a row that scrolls: keep the open page's name in view.
  const ready = !!catalog;
  useEffect(() => { document.querySelector('.main-nav [aria-current]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }, [page, ready]);

  const byId = useMemo(() => new Map(catalog?.items.map(i => [i.id, i])), [catalog]);

  if (!catalog) {
    return <div className="boot">{failed ? <><p role="alert">{failed}</p><button className="btn" onClick={reload}>ลองใหม่</button></> : <p role="status">กำลังเปิด Prompt Marketplace</p>}</div>;
  }

  const hub: Hub = {
    catalog, byId, job, reload, say, askSignIn: setWhy,
    recent: recentIds.map(id => byId.get(id)).filter(i => !!i),
    setJob(id) { setJobNow(id); keep('job', id); },
    async act(change, done) {
      try { await change(); await reload(); if (done) say(done); return true; } catch (e) { say((e as Error).message); return false; }
    },
    async use(item: Item, text: string) {
      try { await navigator.clipboard.writeText(text); say('คัดลอกแล้ว วางในเครื่องมือ AI ได้เลย'); } catch { say('เบราว์เซอร์ไม่ให้คัดลอก เลือกข้อความแล้วกด Ctrl+C แทน'); }
      const ids = [item.id, ...recentIds.filter(i => i !== item.id)].slice(0, 12);
      setRecentIds(ids); keep('recent', ids);
      call('POST', 'events', { type: 'use', itemId: item.id }).then(reload, () => {});
    },
    toggleFavorite(item) {
      if (!catalog.me) return setWhy('เข้าสู่ระบบเพื่อเก็บรายการโปรด');
      hub.act(() => call('POST', `items/${item.id}/favorite`, { on: !catalog.favorites.includes(item.id) }));
    },
  };

  const itemId = itemIn(hash);
  const editId = /^edit-\d+$/.test(page) ? Number(page.slice(5)) : null;
  const catSlug = page.startsWith('cat-') ? page.slice(4) : '';
  const browse = searching || page === 'explore' || page === 'skills' || !!catSlug;
  const nav = [['home', 'หน้าแรก', House], ['explore', 'สำรวจ', Compass], ['skills', 'Skills', Package], ['workforce', 'AI Workforce', Users], ['mine', 'ของฉัน', Bookmark], ['insights', 'สถิติ', ChartNoAxesColumn]] as const;
  const cats = CATEGORIES.map(c => ({ ...c, count: catalog.items.filter(i => i.category === c.slug).length })).filter(c => c.count).sort((a, b) => b.count - a.count);
  const clearSearch = () => setQueryNow('');

  return (
    <HubContext.Provider value={hub}>
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus(); }}>ข้ามไปเนื้อหา</a>
      <header className="top">
        <Logo />
        <div className="bar">
          <label className={`search ${searching || past || page !== 'home' ? '' : 'late'}`}><Search size={18} aria-hidden="true" />
            <input ref={searchBox} id="top-search" type="search" aria-label="ค้นหาจากงานที่ต้องทำ" placeholder="พิมพ์งานที่ต้องทำ" value={query} onChange={e => setQuery(e.target.value)} autoComplete="off" />
            {query && <button onClick={clearSearch} aria-label="ล้างคำค้น"><X size={16} /></button>}
          </label>
          <span className="spacer" />
          <div className="modes" role="group" aria-label="โหมดสี">
            <button aria-label="โหมดสว่าง" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={18} aria-hidden="true" /><span>สว่าง</span></button>
            <button aria-label="โหมดมืด" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={18} aria-hidden="true" /><span>มืด</span></button>
          </div>
          <a className="btn small" href="#create" aria-label="สร้าง" onClick={clearSearch}><Plus size={18} />สร้าง</a>
          {catalog.me
            ? <button className="btn small signout" aria-label="ออกจากระบบ" title={catalog.me.name} onClick={async () => { await client.signOut(); await reload(); say('ออกจากระบบแล้ว'); }}><LogOut size={18} aria-hidden="true" />ออกจากระบบ</button>
            : <button className="btn small main" onClick={client.signIn}>เข้าสู่ระบบ</button>}
        </div>
        <nav className="main-nav" aria-label="เมนูหลัก">{nav.map(([k, name, Icon]) => <a key={k} href={`#${k}`} aria-current={page === k && !searching ? 'page' : undefined} onClick={clearSearch}><Icon size={19} aria-hidden="true" />{name}</a>)}</nav>
        <nav className="cat-nav" aria-labelledby="cat-nav-title"><h2 id="cat-nav-title">หมวดงาน</h2>
          {cats.map(c => { const Icon = CATEGORY_ICONS[c.slug]; return <a key={c.slug} href={`#cat-${c.slug}`} aria-current={catSlug === c.slug && !searching ? 'page' : undefined} onClick={clearSearch}><Icon size={19} aria-hidden="true" />{c.name}<i aria-label={`${c.count} รายการ`}>{c.count}</i></a>; })}
        </nav>
      </header>

      <main id="main" tabIndex={-1}>
        {browse ? <Browse key={searching ? 'search' : page} query={query} setQuery={setQueryNow} types={!searching && page === 'skills' ? SKILLS : undefined}
            category={searching ? '' : catSlug} title={page === 'skills' ? 'Skills' : catSlug ? categoryOf(catSlug).name : 'สำรวจทั้งหมด'} />
          : page === 'workforce' ? <Workforce />
          : page === 'mine' ? <Mine />
          : page === 'insights' ? <Insights />
          : page === 'create' || editId ? <Editor key={page} id={editId} />
          : <Home setQuery={setQuery} />}
      </main>
      <footer>Prompt Marketplace พัฒนาต่อจาก Your Prompt Library{client.demo && ' (ตัวทดลอง ข้อมูลที่เพิ่มอยู่ในเบราว์เซอร์นี้เท่านั้น)'}</footer>

      {itemId && <Detail id={itemId} onClose={() => { location.hash = page; }} />}
      {why && (
        <SignIn why={why} onClose={() => setWhy('')} onSignIn={() => { setWhy(''); client.signIn(); }} demo={client.demo} />
      )}
      <Toast text={toast} />
    </HubContext.Provider>
  );
}

function SignIn({ why, onClose, onSignIn, demo }: { why: string; onClose(): void; onSignIn(): void; demo: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => opener?.focus({ preventScroll: true });
  }, []);
  return (
    <dialog ref={ref} className="ask" onClose={onClose} aria-labelledby="ask-title">
      <h2 id="ask-title">{why}</h2>
      <div className="row"><button className="btn main" onClick={onSignIn}>{demo ? 'ทดลองเป็นสมาชิก' : 'เข้าสู่ระบบด้วย Google'}</button><button className="btn" onClick={onClose}>ไว้ทีหลัง</button></div>
    </dialog>
  );
}

/** A popover sits above open dialogs, where a normal element would be hidden. */
function Toast({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (text) el.showPopover();
  }, [text]);
  return <div ref={ref} className="toast" popover="manual" role="status">{text}</div>;
}

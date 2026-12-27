import { Bookmark, Braces, House, MessageSquareText, Moon, Package, Plus, Search, Sun, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, categoryOf } from '../shared/categories';
import { fromHash, itemIn, queryIn, searchPage, toHash } from '../shared/route';
import type { Catalog, Item, ItemType } from '../shared/types';
import { Approvals, held } from './Approval';
import Browse from './Browse';
import { Avatar } from './Avatar';
import CategoryNav from './CategoryNav';
import { call, forgetFilled, getClient, keep, remember } from './client';
import Detail from './Detail';
import Editor from './Editor';
import Home from './Home';
import { HubContext, type Hub, type Question } from './hub';
import { Insights, Mine } from './Mine';
import { useTheme } from './theme';
import Workforce from './Workforce';

const SKILLS: ItemType[] = ['skill'];
/** Assistants, workflows and teams are kept among the prompts, each under its own tab. */
const JSONS: ItemType[] = ['json'];
const PROMPTS: ItemType[] = ['prompt', 'agent', 'workflow', 'team'];
const currentHash = () => fromHash(location.hash);
/** How many steps back in the browser's history the page behind an open item is. 0 when the item was opened by its link. */
const stepsBack = () => Number(history.state?.steps) || 0;

const TITLES: Record<string, string> = {
  explore: 'สำรวจทั้งหมด', 'search/': 'สำรวจทั้งหมด', prompts: 'Prompts', skills: 'Skills', json: 'JSON', workforce: 'AI Workforce', mine: 'ของฉัน', approvals: 'รออนุมัติ', insights: 'สถิติ', create: 'สร้าง', edit: 'แก้ไข',
};

const SLOGAN = 'แชร์คำสั่ง AI หยิบใช้ได้เลย';

export function Logo() {
  return (
    <a className="logo" href="#home" aria-label={`Prompt Hub ${SLOGAN} หน้าแรก`}>
      <svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" style={{ fill: 'var(--brand)' }} /><path d="M7.5 27.2V13.7a8.7 8.7 0 1 1 8.7 8.7h-2.6z" fill="#fff" /><path d="M13.9 9.9l4.4 3.9-4.4 3.9" fill="none" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: 'var(--brand)' }} /></svg>
      <span>Prompt Hub<small>{SLOGAN}</small></span>
    </a>
  );
}

export default function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [failed, setFailed] = useState('');
  const [hash, setHash] = useState(currentHash);
  const [page, setPage] = useState(() => (itemIn(currentHash()) ? 'home' : currentHash() || 'home'));
  const [typed, setTyped] = useState(() => queryIn(currentHash()) ?? ''); // what the header's search box holds
  const [toast, setToast] = useState('');
  const [why, setWhy] = useState('');
  const [question, setQuestion] = useState<Question & { answer(yes: boolean): void } | null>(null);
  const [job, setJobNow] = useState<string | null>(() => remember('job', null));
  const [recentIds, setRecentIds] = useState<number[]>(() => remember('recent', []));
  const pageNow = useRef(page);
  pageNow.current = page;
  const itemSteps = useRef(stepsBack());
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined); // a search that starts once typing pauses
  const searchBox = useRef<HTMLInputElement>(null);
  const client = getClient();
  const { theme, setTheme } = useTheme();

  const reload = useCallback(async () => {
    try { setCatalog(await call<Catalog>('GET', 'catalog')); setFailed(''); } catch (e) { setFailed((e as Error).message); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  useEffect(() => {
    const onHash = (e: HashChangeEvent) => {
      clearTimeout(waiting.current);
      const next = fromHash(new URL(e.newURL).hash) || 'home'; // not the current address: two changes in a row arrive as two events
      setHash(next);
      if (itemIn(next)) { // details open on top of the page behind them
        if (history.state?.steps === undefined) {
          const fromItem = itemIn(fromHash(new URL(e.oldURL).hash));
          const steps = !fromItem ? 1 : itemSteps.current && itemSteps.current + 1;
          history.replaceState({ steps }, '');
        }
        itemSteps.current = stepsBack();
        return;
      }
      setTyped(queryIn(next) ?? '');
      if (pageNow.current !== next) {
        scrollTo(0, 0);
        document.getElementById('main')?.focus({ preventScroll: true }); // keyboard users start at the new page, not at the menu again
      }
      setPage(next);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  const say = useCallback((text: string) => setToast(text), []);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('signin') !== 'failed') return;
    history.replaceState(history.state, '', location.pathname + location.hash);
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
    const onScroll = () => {
      const box = document.getElementById('hero-search');
      // The header grows when its box appears and may push the page down, hence the wider limit for hiding it again.
      if (box) setPast(was => box.getBoundingClientRect().bottom < (was ? 64 : 0));
    };
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, []);

  const query = queryIn(page);
  const searching = query !== null;
  /** Shows a page without waiting for the browser, either as a new step in its history or in place of the current one. */
  const show = (next: string, inPlace: boolean, state: unknown = null) => {
    history[inPlace ? 'replaceState' : 'pushState'](state, '', toHash(next));
    setHash(next);
    setPage(next);
    if (!inPlace) scrollTo(0, 0);
  };
  /** One search is one step in the history, however many letters it takes to type. */
  const search = (q: string) => {
    clearTimeout(waiting.current);
    setTyped(q);
    const inPlace = queryIn(currentHash()) !== null;
    // A search from a list keeps the category and filters chosen there.
    const fromList = ['explore', 'prompts', 'skills', 'json'].includes(page) || page.startsWith('cat-');
    const view = fromList && { ...history.state?.view, ...(page === 'skills' && { type: 'skill' }), ...(page === 'json' && { type: 'json' }), tag: '', limit: undefined };
    if (inPlace || q.trim()) show(searchPage(q.trim()), inPlace, view ? { view } : null);
  };
  /** While typing, results follow after a short pause and from the second letter on, so half a word is not a failed search. */
  const typeSearch = (q: string) => {
    if (!q.trim()) return search(q);
    clearTimeout(waiting.current);
    setTyped(q);
    if (q.trim().length > 1) waiting.current = setTimeout(() => search(q), 300);
  };
  /** Another category is another page. The other filters chosen so far go along, and the focus stays on the list of categories. */
  const toCategory = (slug: string, view: object) => {
    show(slug ? `cat-${slug}` : 'explore', false, { view });
    requestAnimationFrame(() => document.getElementById('f-category')?.focus({ preventScroll: true }));
  };
  const toResults = () => document.getElementById('main')?.focus({ preventScroll: true });
  const closeItem = () => { if (stepsBack()) history.go(-stepsBack()); else show(page, true); };

  const byId = useMemo(() => new Map(catalog?.items.map(i => [i.id, i])), [catalog]);

  const heading = byId.get(itemIn(hash) ?? 0)?.title ?? (query ? `ค้นหา ${query}` : page.startsWith('cat-') ? categoryOf(page.slice(4)).name : TITLES[page.replace(/-\d+$/, '')]);
  useEffect(() => { document.title = heading ? `${heading} | Prompt Hub` : 'Prompt Hub'; }, [heading]);

  if (!catalog) {
    return <div className="boot">{failed ? <><p role="alert">{failed}</p><button className="btn" onClick={reload}>ลองใหม่</button></> : <p role="status">กำลังเปิด Prompt Hub</p>}</div>;
  }

  const hub: Hub = {
    catalog, byId, job, reload, say, askSignIn: setWhy,
    confirm: q => new Promise(resolve => setQuestion({ ...q, answer(yes) { setQuestion(null); resolve(yes); } })),
    recent: recentIds.map(id => byId.get(id)).filter(i => !!i),
    setJob(id) { setJobNow(id); keep('job', id); },
    async act(change, done) {
      try { await change(); await reload(); if (done) say(done); return true; } catch (e) { say((e as Error).message); return false; }
    },
    async use(item: Item, text: string, blanks = 0) {
      try { await navigator.clipboard.writeText(text); say(item.type === 'json' ? 'คัดลอกแล้ว วางในโปรแกรมได้เลย' : blanks ? `คัดลอกแล้ว อย่าลืมเติมอีก ${blanks} ช่องใน AI` : 'คัดลอกแล้ว วางในเครื่องมือ AI ได้เลย'); } catch {
        say(matchMedia('(pointer: coarse)').matches ? 'คัดลอกไม่ได้ แตะค้างที่ข้อความเพื่อคัดลอกเอง' : 'คัดลอกไม่ได้ ลากเลือกข้อความแล้วคัดลอกเอง');
        return false;
      }
      hub.count(item);
      return true;
    },
    count(item) {
      const ids = [item.id, ...recentIds.filter(i => i !== item.id)].slice(0, 12);
      setRecentIds(ids); keep('recent', ids);
      call('POST', 'events', { type: 'use', itemId: item.id }).then(reload, () => {});
    },
    async signOut() { await client.signOut(); forgetFilled(); await reload(); say('ออกจากระบบแล้ว'); },
    toggleFavorite(item) {
      if (!catalog.me) return setWhy('เข้าสู่ระบบเพื่อเก็บรายการโปรด');
      hub.act(() => call('POST', `items/${item.id}/favorite`, { on: !catalog.favorites.includes(item.id) }));
    },
  };

  const itemId = itemIn(hash);
  const editId = /^edit-\d+$/.test(page) ? Number(page.slice(5)) : null;
  const catSlug = page.startsWith('cat-') ? page.slice(4) : '';
  const browse = searching || ['explore', 'prompts', 'skills'].includes(page) || (page === 'json' && catalog.items.some(i => i.type === 'json')) || !!catSlug;
  // What belongs to an account, "ของฉัน" and "สร้าง", is in the menu only for people who are signed in.
  const nav = ([['home', 'หน้าแรก', House], ['prompts', 'Prompts', MessageSquareText], ['skills', 'Skills', Package], ['json', 'JSON', Braces], ['mine', 'ของฉัน', Bookmark]] as const).filter(([k]) => k !== 'mine' || catalog.me);
  const toApprove = catalog.me?.role === 'admin' ? catalog.items.filter(i => held(i) && i.approval === 'waiting').length : 0;
  const cats = CATEGORIES.filter(c => catalog.items.some(i => i.category === c.slug));

  return (
    <HubContext.Provider value={hub}>
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus(); }}>ข้ามไปเนื้อหา</a>
      <header className="top">
        <Logo />
        <form className={`search ${past || page !== 'home' ? '' : 'late'}`} role="search" onSubmit={e => { e.preventDefault(); search(typed); if (typed.trim()) toResults(); }}><Search size={18} aria-hidden="true" />
          <input ref={searchBox} id="top-search" type="search" aria-label="ค้นหาจากงานที่ต้องทำ" placeholder="พิมพ์งานที่ต้องทำ" value={typed} onChange={e => typeSearch(e.target.value)} autoComplete="off" />
          {typed && <button type="button" onClick={() => { search(''); searchBox.current?.focus(); }} aria-label="ล้างคำค้น"><X size={16} /></button>}
        </form>
        <nav className="main-nav" aria-label="เมนูหลัก">{nav.map(([k, name, Icon]) => <a key={k} href={`#${k}`} aria-current={page === k ? 'page' : k === 'prompts' && page === 'workforce' ? 'true' : undefined}><Icon size={19} aria-hidden="true" />{name}{k === 'mine' && toApprove > 0 && <span className="badge">{toApprove}<span className="sr"> รายการรออนุมัติ</span></span>}</a>)}</nav>
        <CategoryNav cats={cats} current={catSlug} />
        <span className="spacer" />
        <button className="icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'} title={theme === 'dark' ? 'โหมดสว่าง' : 'โหมดมืด'}>{theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button>
        <div className="account">
        {catalog.me && <a className="me" href="#mine" aria-label={`บัญชีของ ${catalog.me.name}`} title={catalog.me.name}><Avatar src={catalog.me.avatar} /><span>{catalog.me.name}</span></a>}
        {catalog.me && <a className="btn small" href="#create" aria-label="สร้าง"><Plus size={18} />สร้าง</a>}
        {catalog.me
          ? <button className="btn small signout" onClick={hub.signOut}>ออกจากระบบ</button>
          : <button className="btn small main" onClick={client.signIn}>เข้าสู่ระบบ</button>}
        </div>
      </header>

      <aside className="modes" aria-label="โหมดสี">
        <button aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={18} aria-hidden="true" />สว่าง</button>
        <button aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={18} aria-hidden="true" />มืด</button>
      </aside>
      <main id="main" tabIndex={-1}>
        {browse ? <Browse key={searching ? 'search' : page} query={query ?? ''} setQuery={search} types={page === 'skills' ? SKILLS : page === 'json' ? JSONS : page === 'prompts' ? PROMPTS : undefined}
            category={catSlug} toCategory={catSlug || page === 'explore' ? toCategory : undefined} title={catSlug ? categoryOf(catSlug).name : searching ? TITLES.explore : TITLES[page]} />
          : page === 'json' ? <div className="page empty"><h1>JSON</h1><p>ที่เก็บไฟล์งานอัตโนมัติที่ส่งออกจากโปรแกรม เช่น n8n ตอนนี้ยังไม่มีรายการ</p><div className="row"><a className="btn main" href="#create">เพิ่มไฟล์ JSON</a><a className="btn" href="#prompts">ดู Prompts</a><a className="btn" href="#skills">ดู Skills</a></div></div>
          : page === 'workforce' ? <Workforce />
          : page === 'mine' ? <Mine />
          : page === 'approvals' ? <Approvals />
          : page === 'insights' ? <Insights />
          : page === 'create' || editId ? <Editor key={page} id={editId} />
          : <Home search={q => { search(q); toResults(); }} />}
      </main>
      <footer>Prompt Hub พัฒนาต่อจาก Your Prompt Library{client.demo && ' (ตัวทดลอง ข้อมูลที่เพิ่มอยู่ในเบราว์เซอร์นี้เท่านั้น)'} <a href="#insights">สถิติการใช้งาน</a></footer>

      {itemId && <Detail id={itemId} onClose={closeItem} />}
      {why && (
        <SignIn why={why} onClose={() => setWhy('')} onSignIn={() => { setWhy(''); client.signIn(); }} demo={client.demo} />
      )}
      {question && <Confirm {...question} />}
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

function Confirm({ title, note, yes, no = 'เก็บไว้', mild, answer }: Question & { answer(yes: boolean): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => opener?.focus({ preventScroll: true });
  }, []);
  return (
    <dialog ref={ref} className="ask" onClose={() => answer(false)} aria-labelledby="confirm-title" aria-describedby={note && 'confirm-note'}>
      <h2 id="confirm-title">{title}</h2>
      {note && <p id="confirm-note">{note}</p>}
      {/* The second half of a double click must not count as the answer. */}
      <div className="row"><button className="btn" onClick={() => answer(false)}>{no}</button><button className={`btn ${mild ? 'main' : 'danger'}`} onClick={e => { if (e.detail < 2) answer(true); }}>{yes}</button></div>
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

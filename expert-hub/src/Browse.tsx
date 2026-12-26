import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, JOBS, PLATFORMS } from '../shared/categories';
import { fromHash, itemIn } from '../shared/route';
import { popularity, search, TYPE_ABOUT, TYPE_NAMES } from '../shared/search';
import { ITEM_TYPES, type ItemType } from '../shared/types';
import { call } from './client';
import { useHub } from './hub';
import { Grid } from './Rail';

const BATCH = 24;
interface View { type: ItemType | ''; category: string; platform: string; sort: string; tag: string; job: string; saved: boolean; limit: number }

export default function Browse({ query, setQuery, title, types = ITEM_TYPES, category: startCategory = '' }: {
  query: string; setQuery(q: string): void; title: string; types?: ItemType[]; category?: string;
}) {
  const { catalog, askSignIn } = useHub();
  const start: View = { type: '', category: startCategory, platform: '', sort: 'best', tag: '', job: '', saved: false, limit: BATCH };
  // Kept with this step of the browser's history, so Back and refresh bring the same list again.
  const [view, setView] = useState<View>(() => { const kept = history.state?.view; return { ...start, ...kept, limit: kept?.limit ?? BATCH }; });
  const { type, category, platform, sort, tag, job, limit } = view;
  const saved = view.saved && !!catalog.me;
  const pick = (change: Partial<View>) => setView({ ...view, limit: BATCH, ...change });
  useEffect(() => { if (!itemIn(fromHash(location.hash))) history.replaceState({ ...history.state, view }, ''); }, [view, query]);
  const [open, setOpen] = useState(false); // on phones the filters stay folded until asked for

  const scoped = useMemo(() => catalog.items.filter(i => types.includes(i.type)), [catalog.items, types]);
  const matched = useMemo(() => search(scoped, query), [scoped, query]);
  const filtered = useMemo(() => {
    const work = JOBS.find(j => j.id === job)?.categories;
    return matched.filter(i =>
      (!category || i.category === category) && (!work || work.includes(i.category)) && (!platform || i.platforms.includes(platform))
      && (!tag || i.tags.some(t => t.toLowerCase() === tag)) && (!saved || catalog.favorites.includes(i.id)));
  }, [matched, category, job, platform, tag, saved, catalog.favorites]);
  const shown = useMemo(() => {
    const list = filtered.filter(i => !type || i.type === type);
    if (sort === 'uses') list.sort((a, b) => b.uses - a.uses);
    else if (sort === 'rating') list.sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount);
    else if (sort === 'new') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else if (!query.trim()) list.sort((a, b) => popularity(b) - popularity(a));
    return list;
  }, [filtered, type, sort, query]);
  const tags = useMemo(() => {
    const count = new Map<string, number>();
    for (const i of matched) for (const t of new Set(i.tags.map(t => t.toLowerCase()))) count.set(t, (count.get(t) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t]) => t);
  }, [matched]);

  const list = useRef<HTMLDivElement>(null);
  const lastQuery = useRef(query);
  useEffect(() => { if (lastQuery.current !== query) { lastQuery.current = query; setView(v => ({ ...v, limit: BATCH })); } }, [query]);
  const grown = useRef(false);
  // The first of the added cards takes the focus, so keyboard users carry on from there.
  useEffect(() => { if (grown.current) list.current?.querySelectorAll<HTMLElement>('.card > a')[limit - BATCH]?.focus({ preventScroll: true }); grown.current = false; }, [limit]);

  // Searches that find nothing show what is missing from the library.
  useEffect(() => {
    if (query.trim().length < 3 || matched.length || !scoped.length) return;
    const timer = setTimeout(() => { call('POST', 'events', { type: 'search_miss', query }).catch(() => {}); }, 1500);
    return () => clearTimeout(timer);
  }, [query, matched.length, scoped.length]);

  const clear = () => { setView({ ...start, category: '', sort }); setQuery(''); };
  const active = [category !== startCategory, job, platform, saved].filter(Boolean).length;
  return (
    <div className="page">
      <h1>{query.trim() ? `ผลการค้นหา ${query.trim()}` : title}</h1>
      {types.length > 1 && (
        <>
          <div className="types" role="group" aria-label="ประเภท">
            {(['', ...types] as const).map(t => (
              <button key={t} aria-pressed={type === t} onClick={() => pick({ type: t })}>{t ? TYPE_NAMES[t] : 'ทั้งหมด'} <span>{t ? filtered.filter(i => i.type === t).length : filtered.length}</span></button>
            ))}
          </div>
          {type && <p className="note">{TYPE_NAMES[type]} คือ{TYPE_ABOUT[type]}</p>}
        </>
      )}
      <button className="btn small unfold" aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)}><SlidersHorizontal size={18} aria-hidden="true" />ตัวกรอง{active > 0 && ` (${active})`}</button>
      <div className={`filters ${open ? 'open' : ''}`} id="filters">
        <select id="f-category" aria-label="หมวดหมู่" value={category} onChange={e => pick({ category: e.target.value })}>
          <option value="">ทุกหมวด</option>
          {CATEGORIES.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
        <select id="f-job" aria-label="ตำแหน่งงาน" value={job} onChange={e => pick({ job: e.target.value })}>
          <option value="">ทุกตำแหน่ง</option>
          {JOBS.map(j => <option key={j.id} value={j.id}>{j.name}</option>)}
        </select>
        <select id="f-platform" aria-label="เครื่องมือ AI" value={platform} onChange={e => pick({ platform: e.target.value })}>
          <option value="">ทุกเครื่องมือ AI</option>
          {PLATFORMS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select id="f-sort" aria-label="เรียงตาม" value={sort} onChange={e => pick({ sort: e.target.value })}>
          <option value="best">ตรงที่สุด</option>
          <option value="uses">ถูกนำไปใช้บ่อย</option>
          <option value="rating">คะแนนสูงสุด</option>
          <option value="new">ใหม่ล่าสุด</option>
        </select>
        <button className={`chip ${saved ? 'on' : ''}`} aria-pressed={saved} onClick={() => (catalog.me ? pick({ saved: !saved }) : askSignIn('เข้าสู่ระบบเพื่อดูรายการโปรดของคุณ'))}>เฉพาะรายการโปรด</button>
      </div>
      <p className="count" role="status">{shown.length} รายการ</p>
      {tags.length > 1 && (
        <div className="chips tags" role="group" aria-label="แท็ก">
          {tags.map(t => <button key={t} className={`chip ${tag === t ? 'on' : ''}`} aria-pressed={tag === t} onClick={() => pick({ tag: tag === t ? '' : t })}>{t}</button>)}
        </div>
      )}
      {shown.length ? (
        <div ref={list}>
          <Grid items={shown.slice(0, limit)} />
          {shown.length > limit && <p className="more"><button className="btn" onClick={() => { grown.current = true; setView({ ...view, limit: limit + BATCH }); }}>แสดงเพิ่มอีก {Math.min(BATCH, shown.length - limit)} รายการ</button></p>}
        </div>
      ) : query && query.length < 3 && !matched.length ? <p className="note">ยังไม่พบรายการ ลองพิมพ์คำที่ยาวขึ้น</p> : (
        <div className="empty">
          <h2>ยังไม่มีรายการที่ตรงกับเงื่อนไขนี้</h2>
          <p>ลองใช้คำที่สั้นลง หรือล้างตัวกรอง ถ้ายังไม่เจอ สร้างขึ้นเองได้จากคำถาม 5 ข้อ</p>
          <button className="btn" onClick={clear}>ล้างทั้งหมด</button> <a className="btn main" href="#create">สร้างใหม่</a>
        </div>
      )}
    </div>
  );
}

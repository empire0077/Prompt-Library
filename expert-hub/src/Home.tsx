import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, JOBS, jobsFor } from '../shared/categories';
import { popularity, recommend } from '../shared/search';
import type { Item } from '../shared/types';
import { Cover } from './Cover';
import { useHub } from './hub';
import type { Look } from './look';
import { Card, Grid, Rail } from './Rail';

/** Cards in one row of the home page. The rest are one click away, in the full list. */
const ROW = 8;
const TASKS = ['ทำสไลด์นำเสนอ', 'สรุปการประชุม', 'วิเคราะห์ข้อมูล', 'ร่าง TOR', 'ประเมินความเสี่ยง'];

export default function Home({ setQuery, look }: { setQuery(q: string): void; look: Look }) {
  const { catalog, recent, job, setJob, byId } = useHub();
  const { items } = catalog;
  const ranked = useMemo(() => [...items].sort((a, b) => popularity(b) - popularity(a)), [items]);
  const top = useMemo(() => [...items].filter(i => i.uses > 0).sort((a, b) => b.uses - a.uses).slice(0, 10), [items]);
  const liked = useMemo(
    () => [...new Set([...catalog.favorites.map(id => byId.get(id)), ...recent])].filter(i => !!i),
    [catalog.favorites, recent, byId]);
  const picks = useMemo(() => recommend(items, job, liked, ROW), [items, job, liked]);
  const jobInfo = JOBS.find(j => j.id === job);
  const rows = useMemo(() => {
    const first = jobInfo?.categories ?? [];
    return [...first, ...CATEGORIES.map(c => c.slug).filter(s => !first.includes(s))]
      .map(slug => ({ slug, name: CATEGORIES.find(c => c.slug === slug)!.name, items: ranked.filter(i => i.category === slug) }))
      .filter(r => r.items.length);
  }, [ranked, jobInfo]);
  // A category with only a few items would leave most of its row empty, so those share one row.
  const long = rows.filter(r => r.items.length > 3);
  const few = rows.filter(r => r.items.length <= 3).flatMap(r => r.items);
  const [cat, setCat] = useState('');
  const open = rows.find(r => r.slug === cat) ?? rows[0];
  const wall = useMemo(() => {
    // One cover per category in turn, so the wall shows the whole range.
    const groups = rows.map(r => r.items);
    return Array.from({ length: 5 }, (_, n) => groups.map(g => g[n]).filter(Boolean)).flat().slice(0, 24);
  }, [rows]);
  const skills = ranked.filter(i => i.type === 'skill');
  const workers = ranked.filter(i => ['agent', 'workflow', 'team'].includes(i.type));

  const picked = picks.length > 0 && (
    <Rail title={jobInfo ? `แนะนำสำหรับ${jobInfo.name}` : 'จากที่คุณเคยใช้และเก็บไว้'}>{picks.map(p => <Card key={p.item.id} item={p.item} note={p.why} />)}</Rail>
  );
  const topTen = top.length > 0 && (
    <Rail id="row-top" title="10 อันดับที่ใช้มากที่สุด" className="top10" hint={<span>นับทุกครั้งที่คัดลอกหรือดาวน์โหลด รวมยอดจากเว็บเดิม</span>}>
      {top.map((i, n) => <div className="ranked" key={i.id}><span className="rank" aria-hidden="true">{n + 1}</span><Card item={i} /></div>)}
    </Rail>
  );
  const skillRow = (n: number) => skills.length > 0 && <Rail id="row-skills" title="Skills สำหรับติดตั้งใน AI" className={n === 4 ? 'four' : ''} hint={<a href="#skills">ดูทั้งหมด<span className="sr"> Skills</span></a>}>{skills.slice(0, n).map(i => <Card key={i.id} item={i} />)}</Rail>;
  const workRow = (n: number) => workers.length > 0 && <Rail id="row-workforce" title="AI Workforce พร้อมเข้าทีม" className={n === 4 ? 'four' : ''} hint={<a href="#workforce">ดูทั้งหมด<span className="sr"> AI Workforce</span></a>}>{workers.slice(0, n).map(i => <Card key={i.id} item={i} />)}</Rail>;

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>วันนี้ให้ AI ช่วยงานอะไร</h1>
          <label className="big-search">
            <Search aria-hidden="true" />
            <input id="hero-search" type="search" placeholder="พิมพ์งานที่ต้องทำ เช่น สรุปรายงานประชุม" aria-label="ค้นหาจากงานที่ต้องทำ"
              onChange={e => setQuery(e.target.value)} autoComplete="off" />
          </label>
          <div className="chips">
            {TASKS.map(t => <button key={t} className="chip" onClick={() => setQuery(t)}>{t}</button>)}
          </div>
          {!recent.length && (
            <ol className="start" aria-label="วิธีเริ่มใช้">
              <li>ค้นหางานที่ต้องทำ</li><li>เติมช่องสีเหลือง</li><li>คัดลอกไปวางใน AI</li>
            </ol>
          )}
        </div>
        {/* Decoration comes last, so the search box is first for anything that reads the page as text. */}
        <div className="wall" aria-hidden="true">{wall.map(i => <Cover key={i.id} item={i} />)}</div>
      </section>

      {look.home === 'rows' ? (
        <CategoryBar stops={[
          ...long.map(r => ({ id: `row-${r.slug}`, name: r.name })),
          ...(few.length ? [{ id: 'row-few', name: 'หมวดอื่นๆ' }] : []),
          ...(recent.length ? [{ id: 'row-recent', name: 'ใช้ล่าสุด' }] : []),
          ...(top.length ? [{ id: 'row-top', name: '10 อันดับ' }] : []),
          ...(skills.length ? [{ id: 'row-skills', name: 'Skills' }] : []),
          ...(workers.length ? [{ id: 'row-workforce', name: 'AI Workforce' }] : []),
        ]} />
      ) : (
        <nav className="catbar" aria-label="เลือกหมวด">
          <ul>{rows.map(r => (
            <li key={r.slug}><button aria-current={open?.slug === r.slug ? 'true' : undefined} onClick={() => { setCat(r.slug); document.getElementById('row-cat')?.scrollIntoView(); }}>{r.name}</button></li>
          ))}</ul>
        </nav>
      )}

      <label className="job-pick">จัดเรียงให้ตรงกับงานของ
        <select id="job" value={job ?? ''} onChange={e => setJob(e.target.value || null)}>
          <option value="">ทุกตำแหน่ง</option>
          {JOBS.map(j => <option key={j.id} value={j.id}>{j.name}</option>)}
        </select>
      </label>

      {look.home === 'rows' ? (
        <>
          {jobInfo && picked}
          {long.map(r => <CategoryRow key={r.slug} {...r} />)}
          {few.length > 0 && <Rail id="row-few" title="หมวดอื่นๆ" hint={<a href="#explore">ดูทุกหมวด</a>}>{few.map(i => <Card key={i.id} item={i} />)}</Rail>}
          {recent.length > 0 && <Rail id="row-recent" title="ใช้ล่าสุด">{recent.map(i => <Card key={i.id} item={i} />)}</Rail>}
          {!jobInfo && picked}
          {topTen}
          {skillRow(ROW)}
          {workRow(ROW)}
        </>
      ) : (
        <>
          {topTen}
          {picked}
          {skillRow(4)}
          {workRow(4)}
          {open && (
            <section className="rail" id="row-cat">
              <header><h2>{open.name}</h2><a href={`#cat-${open.slug}`}>ดูทั้งหมด {open.items.length}<span className="sr"> รายการใน{open.name}</span></a></header>
              <div className="page-grid"><Grid items={open.items.slice(0, ROW)} /></div>
            </section>
          )}
        </>
      )}
    </>
  );
}

function CategoryRow({ slug, name, items }: { slug: string; name: string; items: Item[] }) {
  const who = jobsFor(slug).slice(0, 2).join(' ');
  return (
    <Rail id={`row-${slug}`} title={name} hint={<a href={`#cat-${slug}`}>ดูทั้งหมด {items.length}<span className="sr"> รายการใน{name}</span></a>}>
      {items.slice(0, ROW).map(i => <Card key={i.id} item={i} note={who && `เหมาะกับ${who}`} />)}
    </Rail>
  );
}

/** Jumps to a row, and shows which row is on screen. */
function CategoryBar({ stops }: { stops: { id: string; name: string }[] }) {
  const [here, setHere] = useState('');
  const bar = useRef<HTMLElement>(null);
  const ids = stops.map(s => s.id).join();
  useEffect(() => {
    const seen = () => {
      const line = bar.current!.getBoundingClientRect().bottom + 60;
      let now = '', best = -Infinity;
      for (const id of ids.split(',')) {
        const at = document.getElementById(id)?.getBoundingClientRect().top ?? Infinity;
        if (at <= line && at > best) { now = id; best = at; }
      }
      setHere(now);
    };
    seen();
    addEventListener('scroll', seen, { passive: true });
    return () => removeEventListener('scroll', seen);
  }, [ids]);
  useEffect(() => {
    // Keeps the current name in view inside the bar, without moving the page.
    const list = bar.current?.firstElementChild, now = list?.querySelector<HTMLElement>('[aria-current]');
    if (list && now) list.scrollTo({ left: now.offsetLeft - list.clientWidth / 2 + now.offsetWidth / 2, behavior: 'smooth' });
  }, [here]);
  const go = (id: string) => {
    const row = document.getElementById(id);
    row?.scrollIntoView();
    row?.querySelector('h2')?.focus({ preventScroll: true });
  };
  return (
    <nav className="catbar" ref={bar} aria-label="ไปที่หมวด">
      <ul>{stops.map(s => <li key={s.id}><button aria-current={here === s.id ? 'true' : undefined} onClick={() => go(s.id)}>{s.name}</button></li>)}</ul>
    </nav>
  );
}

import { Search } from 'lucide-react';
import { useMemo } from 'react';
import { CATEGORIES, JOBS } from '../shared/categories';
import { popularity, recommend } from '../shared/search';
import { Cover } from './Cover';
import { useHub } from './hub';
import { Card, Rail } from './Rail';

const TASKS = ['ทำสไลด์นำเสนอ', 'สรุปการประชุม', 'วิเคราะห์ข้อมูล', 'ร่าง TOR', 'ประเมินความเสี่ยง'];

export default function Home({ setQuery }: { setQuery(q: string): void }) {
  const { catalog, recent, job, setJob, byId } = useHub();
  const { items } = catalog;
  const ranked = useMemo(() => [...items].sort((a, b) => popularity(b) - popularity(a)), [items]);
  const top = useMemo(() => [...items].filter(i => i.uses > 0).sort((a, b) => b.uses - a.uses).slice(0, 10), [items]);
  const liked = useMemo(
    () => [...new Set([...catalog.favorites.map(id => byId.get(id)), ...recent])].filter(i => !!i),
    [catalog.favorites, recent, byId]);
  const picks = useMemo(() => recommend(items, job, liked), [items, job, liked]);
  const jobInfo = JOBS.find(j => j.id === job);
  const rows = useMemo(() => {
    const first = jobInfo?.categories ?? [];
    return [...first, ...CATEGORIES.map(c => c.slug).filter(s => !first.includes(s))]
      .map(slug => ({ slug, name: CATEGORIES.find(c => c.slug === slug)!.name, items: ranked.filter(i => i.category === slug) }))
      .filter(r => r.items.length);
  }, [ranked, jobInfo]);
  const wall = useMemo(() => {
    // One cover per category in turn, so the wall shows the whole range.
    const groups = rows.map(r => r.items);
    return Array.from({ length: 5 }, (_, n) => groups.map(g => g[n]).filter(Boolean)).flat().slice(0, 24);
  }, [rows]);
  const skills = ranked.filter(i => i.type === 'skill');
  const workers = ranked.filter(i => ['agent', 'workflow', 'team'].includes(i.type));

  return (
    <>
      <section className="hero">
        <div className="wall" aria-hidden="true">{wall.map(i => <Cover key={i.id} item={i} />)}</div>
        <div className="hero-text">
          <h1>วันนี้ให้ AI ช่วยงานอะไร</h1>
          <label className="big-search">
            <Search aria-hidden="true" />
            <input id="hero-search" type="search" placeholder="พิมพ์งานที่ต้องทำ" aria-label="ค้นหา AI Expert"
              onChange={e => setQuery(e.target.value)} autoComplete="off" />
          </label>
          <div className="chips">
            {TASKS.map(t => <button key={t} className="chip" onClick={() => setQuery(t)}>{t}</button>)}
          </div>
        </div>
      </section>

      <div className="jobs">
        <span id="jobs-label">งานของคุณ</span>
        <div className="chips" role="group" aria-labelledby="jobs-label">
          {JOBS.map(j => (
            <button key={j.id} className={`chip ${job === j.id ? 'on' : ''}`} aria-pressed={job === j.id} onClick={() => setJob(job === j.id ? null : j.id)}>{j.name}</button>
          ))}
        </div>
      </div>

      {recent.length > 0 && <Rail title="ใช้ล่าสุด">{recent.map(i => <Card key={i.id} item={i} />)}</Rail>}
      {picks.length > 0 && (
        <Rail title={jobInfo ? `แนะนำสำหรับ${jobInfo.name}` : 'แนะนำสำหรับคุณ'}>{picks.map(p => <Card key={p.item.id} item={p.item} note={p.why} />)}</Rail>
      )}
      {top.length > 0 && (
        <Rail title="10 อันดับที่ใช้มากที่สุด" className="top10">
          {top.map((i, n) => <div className="ranked" key={i.id}><span className="rank" aria-hidden="true">{n + 1}</span><Card item={i} /></div>)}
        </Rail>
      )}
      {skills.length > 0 && <Rail title="Skills ติดตั้งให้ AI ทำเป็น" hint={<a href="#skills">ดูทั้งหมด</a>}>{skills.map(i => <Card key={i.id} item={i} />)}</Rail>}
      {workers.length > 0 && <Rail title="AI Workforce พร้อมเข้าทีม" hint={<a href="#workforce">ดูทั้งหมด</a>}>{workers.map(i => <Card key={i.id} item={i} />)}</Rail>}
      {rows.map(r => <Rail key={r.slug} title={r.name} hint={<a href={`#cat-${r.slug}`}>ดูทั้งหมด</a>}>{r.items.slice(0, 16).map(i => <Card key={i.id} item={i} />)}</Rail>)}
    </>
  );
}

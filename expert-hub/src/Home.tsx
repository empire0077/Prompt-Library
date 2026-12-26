import { ChevronDown, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CATEGORIES, JOBS } from '../shared/categories';
import { popularity, recommend } from '../shared/search';
import { useHub } from './hub';
import { List } from './List';
import { Scene, type SceneName } from './Scene';

/** Two columns of five. The rest are one click away, in the full list. */
const SHOWN = 10;
/** Skills and AI Workforce are a taste each. */
const FEW = 6;
const TASKS = ['ทำสไลด์นำเสนอ', 'สรุปการประชุม', 'วิเคราะห์ข้อมูล', 'ร่าง TOR', 'ประเมินความเสี่ยง'];

/** The stories at the top of the page. The first is the large one; a chosen job moves its own stories first. */
const STORIES: { scene: SceneName; title: string; text: string; go: string; href: string; category?: string; jobs: string[] }[] = [
  { scene: 'stage', title: 'เปลี่ยนข้อมูลกองโตเป็นสไลด์ที่เล่าเรื่องได้', text: 'วางข้อมูล บอกว่าใครเป็นผู้ฟัง แล้วได้โครงสไลด์ไปทำต่อ', go: 'ดูงานนำเสนอ', href: '#cat-presentation', category: 'presentation', jobs: ['executive', 'manager', 'academic'] },
  { scene: 'meeting', title: 'จบประชุมแล้ว สรุปส่งต่อได้เลย', text: 'แยกมติ งานที่ต้องทำ และผู้รับผิดชอบให้ครบ', go: 'ดูเอกสารและการประชุม', href: '#cat-document', category: 'document', jobs: ['manager', 'support'] },
  { scene: 'team', title: 'ให้ AI หลายบทบาทช่วยงานชิ้นใหญ่', text: 'แม่แบบ agent, workflow และทีมที่พร้อมใช้', go: 'ดู AI Workforce', href: '#workforce', jobs: ['executive', 'developer'] },
  { scene: 'data', title: 'ตรวจข้อมูลก่อนเชื่อตัวเลข', text: 'หาค่าผิดปกติ รูปแบบ และแนวโน้มที่ซ่อนอยู่ในตาราง', go: 'ดูวิเคราะห์ข้อมูล', href: '#cat-data-analytics', category: 'data-analytics', jobs: ['analyst', 'engineer', 'developer'] },
  { scene: 'contract', title: 'ร่าง TOR ให้ครบก่อนส่งตรวจ', text: 'ไล่ขอบเขต เงื่อนไข และเกณฑ์ตรวจรับทีละข้อ', go: 'ดูจัดซื้อจัดจ้าง', href: '#cat-procurement', category: 'procurement', jobs: ['engineer', 'support'] },
];

export default function Home({ search }: { search(q: string): void }) {
  const { catalog, recent, job, setJob, byId } = useHub();
  const { items } = catalog;
  const ranked = useMemo(() => [...items].sort((a, b) => popularity(b) - popularity(a)), [items]);
  const top = useMemo(() => items.filter(i => i.uses > 0).sort((a, b) => b.uses - a.uses).slice(0, SHOWN), [items]);
  const liked = useMemo(
    () => [...new Set([...catalog.favorites.map(id => byId.get(id)), ...recent])].filter(i => !!i),
    [catalog.favorites, recent, byId]);
  const picks = useMemo(() => recommend(items, job, liked, FEW).map(p => p.item), [items, job, liked]);
  const jobInfo = JOBS.find(j => j.id === job);
  const rows = useMemo(() => {
    const first = jobInfo?.categories ?? [];
    return [...first, ...CATEGORIES.map(c => c.slug).filter(s => !first.includes(s))]
      .map(slug => ({ slug, name: CATEGORIES.find(c => c.slug === slug)!.name, items: ranked.filter(i => i.category === slug) }))
      .filter(r => r.items.length);
  }, [ranked, jobInfo]);
  const [cat, setCat] = useState('');
  const open = rows.find(r => r.slug === cat) ?? rows[0];
  const skills = ranked.filter(i => i.type === 'skill').slice(0, FEW);
  const workers = ranked.filter(i => ['agent', 'workflow', 'team'].includes(i.type)).slice(0, FEW);
  const stories = STORIES
    .filter(s => !s.category || rows.some(r => r.slug === s.category))
    .sort((a, b) => Number(b.jobs.includes(job ?? '')) - Number(a.jobs.includes(job ?? '')))
    .slice(0, 3);

  return (
    <div className="home">
      <section className="hero">
        <h1>วันนี้ให้ AI ช่วยงานอะไร</h1>
        <form className="big-search" role="search" onSubmit={e => {
          e.preventDefault();
          const box = e.currentTarget.elements.namedItem('hero-search') as HTMLInputElement;
          if (box.value.trim()) search(box.value); else box.focus();
        }}>
          <input id="hero-search" type="search" enterKeyHint="search" placeholder="พิมพ์งานที่ต้องทำ เช่น สรุปประชุม" aria-label="ค้นหาจากงานที่ต้องทำ" autoComplete="off" />
          <button type="submit" aria-label="ค้นหา"><Search aria-hidden="true" /></button>
        </form>
        <div className="chips">
          {TASKS.map(t => <button key={t} className="chip" onClick={() => search(t)}>{t}</button>)}
        </div>
        <button className="more-below" onClick={() => document.getElementById('stories')?.scrollIntoView()}>ดูเรื่องเด่น<ChevronDown size={18} aria-hidden="true" /></button>
      </section>

      <div className="stories-band">
      <header className="stories-head" id="stories">
        <h2 id="stories-title">เรื่องเด่น</h2>
        <label className="job-pick">แนะนำให้ตรงกับงานของ
          <select id="job" value={job ?? ''} onChange={e => setJob(e.target.value || null)}>
            <option value="">ทุกตำแหน่ง</option>
            {JOBS.map(j => <option key={j.id} value={j.id}>{j.name}</option>)}
          </select>
        </label>
      </header>
      <section className="stories" aria-labelledby="stories-title">
        {stories.map((s, n) => (
          <a key={s.scene} className={`story ${n === 0 ? 'lead-story' : ''}`} href={s.href}>
            <span className="story-text"><b>{s.title}</b><span>{s.text}</span><span className="pill">{s.go}</span></span>
            <span className="story-art"><Scene name={s.scene} /></span>
          </a>
        ))}
      </section>
      </div>

      {picks.length > 0 && <List id="row-picks" title={jobInfo ? `แนะนำสำหรับ${jobInfo.name}` : 'จากที่คุณเคยใช้และเก็บไว้'} items={picks} />}
      {top.length > 0 && <List id="row-top" title="ถูกนำไปใช้บ่อย" hint={<span>ยอดสะสมจากการคัดลอกและดาวน์โหลด รวมเว็บเดิม</span>} items={top} ranked />}
      {skills.length > 0 && <List id="row-skills" title="Skills สำหรับติดตั้งใน AI" hint={<a href="#skills">ดูทั้งหมด<span className="sr"> Skills</span></a>} items={skills} />}
      {workers.length > 0 && <List id="row-workforce" title="AI Workforce พร้อมเข้าทีม" hint={<a href="#workforce">ดูทั้งหมด<span className="sr"> AI Workforce</span></a>} items={workers} />}
      {open && (
        <List id="row-cat" title="เลือกตามหมวดงาน" hint={<a href={`#cat-${open.slug}`}>ดูทั้งหมด {open.items.length}<span className="sr"> รายการใน{open.name}</span></a>} items={open.items.slice(0, SHOWN)}>
          <div className="chips cats-pick" role="group" aria-label="หมวดงาน">
            {rows.map(r => <button key={r.slug} className={`chip ${open.slug === r.slug ? 'on' : ''}`} aria-pressed={open.slug === r.slug} onClick={() => setCat(r.slug)}>{r.name}</button>)}
          </div>
        </List>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, PLATFORMS } from '../shared/categories';
import { popularity, search, TYPE_NAMES } from '../shared/search';
import { ITEM_TYPES, type ItemType } from '../shared/types';
import { call } from './client';
import { useHub } from './hub';
import { Grid } from './Rail';

export default function Browse({ query, setQuery, title, types = ITEM_TYPES, category: startCategory = '' }: {
  query: string; setQuery(q: string): void; title: string; types?: ItemType[]; category?: string;
}) {
  const { catalog } = useHub();
  const [type, setType] = useState<ItemType | ''>('');
  const [category, setCategory] = useState(startCategory);
  const [platform, setPlatform] = useState('');
  const [sort, setSort] = useState('best');
  const [tag, setTag] = useState('');
  useEffect(() => setCategory(startCategory), [startCategory]);

  const scoped = useMemo(() => catalog.items.filter(i => types.includes(i.type)), [catalog.items, types]);
  const matched = useMemo(() => search(scoped, query), [scoped, query]);
  const shown = useMemo(() => {
    const list = matched.filter(i =>
      (!type || i.type === type) && (!category || i.category === category) && (!platform || i.platforms.includes(platform)) && (!tag || i.tags.includes(tag)));
    if (sort === 'uses') list.sort((a, b) => b.uses - a.uses);
    else if (sort === 'rating') list.sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount);
    else if (sort === 'new') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else if (!query.trim()) list.sort((a, b) => popularity(b) - popularity(a));
    return list;
  }, [matched, type, category, platform, tag, sort, query]);
  const tags = useMemo(() => {
    const count = new Map<string, number>();
    for (const i of matched) for (const t of i.tags) count.set(t, (count.get(t) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t]) => t);
  }, [matched]);

  // Searches that find nothing show what is missing from the library.
  useEffect(() => {
    if (query.trim().length < 3 || matched.length || !scoped.length) return;
    const timer = setTimeout(() => { call('POST', 'events', { type: 'search_miss', query }).catch(() => {}); }, 1500);
    return () => clearTimeout(timer);
  }, [query, matched.length, scoped.length]);

  const clear = () => { setType(''); setCategory(''); setPlatform(''); setTag(''); setQuery(''); };
  return (
    <div className="page">
      <h1>{query.trim() ? `ผลการค้นหา ${query.trim()}` : title}</h1>
      <div className="filters">
        {types.length > 1 && (
          <select id="f-type" aria-label="ประเภท" value={type} onChange={e => setType(e.target.value as ItemType | '')}>
            <option value="">ทุกประเภท</option>
            {types.map(t => <option key={t} value={t}>{TYPE_NAMES[t]}</option>)}
          </select>
        )}
        <select id="f-category" aria-label="หมวดหมู่" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">ทุกหมวด</option>
          {CATEGORIES.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
        <select id="f-platform" aria-label="เครื่องมือ AI" value={platform} onChange={e => setPlatform(e.target.value)}>
          <option value="">ทุกเครื่องมือ AI</option>
          {PLATFORMS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select id="f-sort" aria-label="เรียงตาม" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="best">ตรงที่สุด</option>
          <option value="uses">ใช้มากที่สุด</option>
          <option value="rating">คะแนนสูงสุด</option>
          <option value="new">ใหม่ล่าสุด</option>
        </select>
        <span role="status">{shown.length} รายการ</span>
      </div>
      {tags.length > 1 && (
        <div className="chips tags" role="group" aria-label="แท็ก">
          {tags.map(t => <button key={t} className={`chip ${tag === t ? 'on' : ''}`} aria-pressed={tag === t} onClick={() => setTag(tag === t ? '' : t)}>{t}</button>)}
        </div>
      )}
      {shown.length ? <Grid items={shown} /> : (
        <div className="empty">
          <h2>ยังไม่มีรายการที่ตรงกับเงื่อนไขนี้</h2>
          <p>ลองใช้คำที่สั้นลง หรือล้างตัวกรอง ถ้ายังไม่เจอ สร้างขึ้นเองได้จากคำถาม 5 ข้อ</p>
          <button className="btn" onClick={clear}>ล้างทั้งหมด</button> <a className="btn main" href="#create">สร้างใหม่</a>
        </div>
      )}
    </div>
  );
}

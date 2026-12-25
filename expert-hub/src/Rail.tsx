import { BadgeCheck, ChevronLeft, ChevronRight, Heart, Star } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { categoryOf } from '../shared/categories';
import { benefit } from '../shared/search';
import type { Item } from '../shared/types';
import { Cover } from './Cover';
import { compact, useHub } from './hub';

export function Card({ item, note }: { item: Item; note?: string }) {
  const { catalog, toggleFavorite } = useHub();
  const faved = catalog.favorites.includes(item.id);
  return (
    <article className="card">
      <a href={`#item-${item.id}`} title={item.title}><Cover item={item} /></a>
      <button className={`fav ${faved ? 'on' : ''}`} aria-pressed={faved} aria-label={`รายการโปรด: ${item.title}`} onClick={() => toggleFavorite(item)}>
        <Heart size={18} fill={faved ? 'currentColor' : 'none'} />
      </button>
      <p className="card-text">{benefit(item.summary)}</p>
      <p className="card-meta">
        <span>{note ?? categoryOf(item.category).name}</span>
        {item.verified && <BadgeCheck size={15} aria-label="ผ่านการตรวจสอบ" className="verified" />}
        {item.ratingCount > 0 && <span className="num"><Star size={13} fill="currentColor" aria-hidden="true" />{item.ratingAvg.toFixed(1)}</span>}
        {item.uses > 0 && <span className="num">ใช้ {compact(item.uses)} ครั้ง</span>}
      </p>
    </article>
  );
}

export function Rail({ title, hint, children, className = '', id }: { title: string; hint?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ left: false, right: false });
  const measure = () => {
    const t = track.current;
    if (t) setEnds({ left: t.scrollLeft > 8, right: t.scrollLeft + t.clientWidth < t.scrollWidth - 8 });
  };
  useEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track.current!);
    return () => ro.disconnect();
  }, [children]);
  const move = (by: number) => track.current?.scrollBy({ left: by * track.current.clientWidth * 0.85, behavior: 'smooth' });
  return (
    <section className={`rail ${className}`} id={id}>
      <header><h2 tabIndex={id ? -1 : undefined}>{title}</h2>{hint}</header>
      <div className="rail-box">
        {ends.left && <button className="arrow left" onClick={() => move(-1)} aria-label={`${title}: ก่อนหน้า`}><ChevronLeft /></button>}
        <div className="track" ref={track} onScroll={measure}>{children}</div>
        {ends.right && <button className="arrow right" onClick={() => move(1)} aria-label={`${title}: ถัดไป`}><ChevronRight /></button>}
      </div>
    </section>
  );
}

export function Grid({ items }: { items: Item[] }) {
  return <div className="grid">{items.map(i => <Card key={i.id} item={i} />)}</div>;
}

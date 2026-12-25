import { BadgeCheck, Check, ChevronLeft, ChevronRight, Copy, Heart, Star } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { categoryOf } from '../shared/categories';
import { compile } from '../shared/content';
import { benefit, shortTitle, TYPE_NAMES } from '../shared/search';
import type { Item, ItemDetail } from '../shared/types';
import { call } from './client';
import { TYPE_ICONS } from './TypeIcons';
import { compact, useHub } from './hub';

/** The card of the original Prompt Library: what it is, what it helps with, then use it or copy it. */
export function Card({ item }: { item: Item }) {
  const { catalog, toggleFavorite, use, say } = useHub();
  const [copied, setCopied] = useState(false);
  const faved = catalog.favorites.includes(item.id);
  const Icon = TYPE_ICONS[item.type];
  const copy = async () => {
    try {
      const { content } = await call<ItemDetail>('GET', `items/${item.id}`);
      await use(item, compile(item.type, item.title, content));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (e) { say((e as Error).message); }
  };
  return (
    <article className="card">
      <p className="card-top">
        <span className="badge"><Icon size={15} aria-hidden="true" />{TYPE_NAMES[item.type]}</span>
        <span className="card-cat">{categoryOf(item.category).name}</span>
        <button className={`fav ${faved ? 'on' : ''}`} aria-pressed={faved} aria-label={`รายการโปรด: ${item.title}`} onClick={() => toggleFavorite(item)}>
          <Heart size={19} fill={faved ? 'currentColor' : 'none'} />
        </button>
      </p>
      <a className="card-title" href={`#item-${item.id}`} title={item.title}><span>{shortTitle(item.title).main}</span></a>
      <p className="card-text">{benefit(item.summary)}</p>
      <p className="card-meta">
        <span>โดย {item.ownerName}</span>
        {item.uses > 0 && <span>ใช้ {compact(item.uses)} ครั้ง</span>}
        {item.ratingCount > 0 && <span className="num"><Star size={14} fill="currentColor" aria-hidden="true" />{item.ratingAvg.toFixed(1)}</span>}
        {item.verified && <span className="num verified"><BadgeCheck size={15} aria-hidden="true" />ผ่านการตรวจสอบ</span>}
      </p>
      <div className="card-go">
        <span className="soft-btn" aria-hidden="true">นำไปใช้</span>
        <button className="copy" onClick={copy} aria-label={`คัดลอก: ${item.title}`} title="คัดลอก">{copied ? <Check size={19} /> : <Copy size={19} />}</button>
      </div>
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

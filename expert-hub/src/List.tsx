import { BadgeCheck, Banknote, BookOpen, ChartColumn, ClipboardList, Code, GraduationCap, Image, Lightbulb, Megaphone, MessagesSquare, Presentation, Sparkles, Target, UserRound, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { categoryOf } from '../shared/categories';
import { benefit, shortTitle, TYPE_NAMES } from '../shared/search';
import type { Item } from '../shared/types';
import { compact } from './hub';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  presentation: Presentation, management: Target, analysis: Lightbulb, 'data-analytics': ChartColumn, document: MessagesSquare,
  procurement: ClipboardList, finance: Banknote, hr: UserRound, 'knowledge-management': BookOpen, academic: GraduationCap,
  programming: Code, 'sales-and-marketing': Megaphone, 'image-and-video': Image,
};

/** One item on one line: what it is, what it helps with, and the way in. */
function Row({ item, rank, detail }: { item: Item; rank?: number; detail?: string }) {
  const Icon = CATEGORY_ICONS[item.category] ?? Sparkles;
  const { main } = shortTitle(item.title);
  return (
    <li>
      <a className="line" href={`#item-${item.id}`} title={item.title}>
        {rank && <span className="place">{rank}</span>}
        <span className="tile" style={{ '--c': categoryOf(item.category).color } as React.CSSProperties}><Icon size={26} strokeWidth={1.75} aria-hidden="true" /></span>
        <span className="line-text">
          <b><span>{main}</span>{item.verified && <BadgeCheck size={15} aria-label="ผ่านการตรวจสอบ" className="verified" />}</b>
          <span>{benefit(item.summary)}</span>
          {detail && <small>{detail}</small>}
        </span>
        <span className="pill" aria-hidden="true">เปิด</span>
      </a>
    </li>
  );
}

export function List({ id, title, hint, items, ranked, children }: { id?: string; title: string; hint?: ReactNode; items: Item[]; ranked?: boolean; children?: ReactNode }) {
  // The type is worth a line only where a list holds more than one.
  const mixed = items.some(i => i.type !== items[0].type);
  return (
    <section className="list" id={id}>
      <header><h2>{title}</h2>{hint}</header>
      {children}
      <ul className="lines">{items.map((i, n) => <Row key={i.id} item={i} rank={ranked ? n + 1 : undefined}
        detail={ranked ? `ใช้ ${compact(i.uses)} ครั้ง` : mixed ? TYPE_NAMES[i.type] : undefined} />)}</ul>
    </section>
  );
}

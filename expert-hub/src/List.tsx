import { BadgeCheck, Banknote, BookOpen, ChartColumn, ClipboardList, Code, GraduationCap, Image, Lightbulb, Megaphone, MessagesSquare, Presentation, Target, UserRound, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { benefit, shortTitle } from '../shared/search';
import type { Item } from '../shared/types';
import { compact } from './hub';
import { Grid } from './Rail';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  presentation: Presentation, management: Target, analysis: Lightbulb, 'data-analytics': ChartColumn, document: MessagesSquare,
  procurement: ClipboardList, finance: Banknote, hr: UserRound, 'knowledge-management': BookOpen, academic: GraduationCap,
  programming: Code, 'sales-and-marketing': Megaphone, 'image-and-video': Image,
};

/** The most used items, one line each: what it is, what it helps with, and the way in. */
export function List({ id, title, hint, items }: { id?: string; title: string; hint?: ReactNode; items: Item[] }) {
  return (
    <section className="list" id={id}>
      <header><h2>{title}</h2>{hint}</header>
      <ol className="lines">{items.map((item, n) => (
        <li key={item.id}>
          <a className="line" href={`#item-${item.id}`} title={item.title}>
            <span className="place">{n + 1}</span>
            <span className="line-text">
              <b><span>{shortTitle(item.title).main}</span>{item.verified && <BadgeCheck size={15} aria-label="ผ่านการตรวจสอบ" className="verified" />}</b>
              <span>{benefit(item.summary)}</span>
            </span>
            <span className="line-uses">ใช้ {compact(item.uses)} ครั้ง</span>
          </a>
        </li>
      ))}</ol>
    </section>
  );
}

export function Shelf({ id, title, hint, items, children }: { id?: string; title: string; hint?: ReactNode; items: Item[]; children?: ReactNode }) {
  return (
    <section className="list" id={id}>
      <header><h2>{title}</h2>{hint}</header>
      {children}
      <Grid items={items} />
    </section>
  );
}

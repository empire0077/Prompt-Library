import { Bot, Braces, FileText, Package, Sparkles, Users, Workflow } from 'lucide-react';
import { CATEGORY_ICONS } from './List';
import { held } from './Approval';
import { shortTitle, TYPE_NAMES } from '../shared/search';
import type { Item, ItemType } from '../shared/types';

export const TYPE_ICONS = { prompt: FileText, skill: Package, agent: Bot, workflow: Workflow, team: Users, json: Braces } satisfies Record<ItemType, unknown>;

const INK = 'var(--art-line)';
const SOLID = 'var(--art-solid)';
const PAPER = 'var(--art-paper)';
const SLOT = 'var(--brand)';

/** Bars follow the real text line by line; gold marks the blanks to fill in. */
function Lines({ shape, x, y, width, gap }: { shape: number[][]; x: number; y: number; width: number; gap: number }) {
  const unit = width / 40;
  return (
    <>
      {shape.map((row, r) => {
        let at = x;
        return row.map((n, i) => {
          const w = Math.abs(n) * unit;
          const bar = <rect key={`${r}-${i}`} x={at} y={y + r * gap} width={Math.max(1, w - 1.2)} height={gap * 0.48} rx=".8" fill={n < 0 ? SLOT : INK} />;
          at += w;
          return bar;
        });
      })}
    </>
  );
}

function Art({ item }: { item: Pick<Item, 'type' | 'shape'> }) {
  const { type, shape } = item;
  if (type === 'workflow') {
    const at = (i: number) => ({ x: 96 + (i % 2) * 34, y: 12 + i * (84 / Math.max(shape.length, 4)) });
    return (
      <g>
        {shape.slice(1).map((_, i) => {
          const a = at(i), b = at(i + 1);
          return <path key={i} d={`M${a.x} ${a.y} C${a.x} ${a.y + 12} ${b.x} ${b.y - 12} ${b.x} ${b.y}`} stroke={INK} strokeWidth="2.4" fill="none" />;
        })}
        {shape.map(([kind], i) => {
          const p = at(i);
          return kind < 0
            ? <rect key={i} x={p.x - 7} y={p.y - 7} width="14" height="14" rx="2.5" fill={SLOT} />
            : <circle key={i} cx={p.x} cy={p.y} r="7" fill={SOLID} />;
        })}
      </g>
    );
  }
  if (type === 'team') {
    const spots = shape.map((_, i) => {
      const a = (i / shape.length) * Math.PI * 2 - Math.PI / 4;
      return { x: 118 + Math.cos(a) * 28, y: 46 + Math.sin(a) * 28 };
    });
    return (
      <g>
        <circle cx="118" cy="46" r="28" fill="none" stroke={INK} strokeWidth="2.4" />
        {spots.map((p, i) => (
          <g key={i} fill={SOLID}><circle cx={p.x} cy={p.y - 4} r="5.5" /><path d={`M${p.x - 9} ${p.y + 11}a9 9 0 0 1 18 0z`} /></g>
        ))}
      </g>
    );
  }
  if (type === 'agent') {
    return (
      <g transform="rotate(7 120 50)">
        <path d="M112 -6 L118 14 M134 -6 L128 14" stroke={SLOT} strokeWidth="3" />
        <rect x="94" y="13" width="58" height="82" rx="6" fill={PAPER} stroke={INK} />
        <circle cx="123" cy="34" r="9" fill={SOLID} /><path d="M107 59a16 16 0 0 1 32 0z" fill={SOLID} />
        <Lines shape={shape.slice(0, 4)} x={102} y={66} width={42} gap={6.5} />
      </g>
    );
  }
  if (type === 'skill') {
    return (
      <g transform="rotate(-6 122 52)">
        <path d="M92 16h22l5 7h38v76H92z" fill={PAPER} stroke={INK} />
        <rect x="98" y="28" width="56" height="70" rx="2" fill={PAPER} stroke={INK} />
        <Lines shape={shape.slice(0, 9)} x={103} y={34} width={46} gap={5.6} />
      </g>
    );
  }
  return (
    <g transform="rotate(8 120 50)">
      <rect x="88" y="6" width="70" height="100" rx="4" fill={PAPER} stroke={INK} />
      <Lines shape={shape.slice(0, 7)} x={94} y={14} width={58} gap={7.6} />
    </g>
  );
}

export function CoverArt({ item }: { item: Pick<Item, 'type' | 'shape' | 'category'> }) {
  return (
    <svg className="art" viewBox="0 0 160 100" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <Art item={item} />
    </svg>
  );
}

export function Cover({ item }: { item: Item }) {
  const { main, sub } = shortTitle(item.title);
  const Icon = TYPE_ICONS[item.type];
  const Work = CATEGORY_ICONS[item.category] ?? Sparkles;
  return (
    <span className="cover">
      <span className="tile"><Work size={26} strokeWidth={1.75} aria-hidden="true" /></span>
      <span className="cover-text">
        <span className="cover-type"><Icon size={16} aria-hidden="true" />{TYPE_NAMES[item.type]}{held(item) && (item.approval === 'declined' ? ' ไม่ผ่านการอนุมัติ' : ' รออนุมัติ')}</span>
        <b>{main}</b>
        {sub && <small>{sub}</small>}
      </span>
    </span>
  );
}

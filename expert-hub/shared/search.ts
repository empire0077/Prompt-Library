import { categoryOf, JOBS } from './categories';
import { BLURBS } from './blurbs';
import type { Item, ItemType } from './types';

/** Words that mean the same thing at work, in Thai and English. */
const CONCEPTS: string[][] = [
  ['นำเสนอ', 'พรีเซนต์', 'พรีเซนท์', 'สไลด์', 'presentation', 'slide', 'powerpoint', 'ppt'],
  ['ประชุม', 'meeting', 'minutes'],
  ['สรุป', 'ย่อความ', 'ย่อ', 'summary', 'summarize'],
  ['วิเคราะห์', 'analysis', 'analyze', 'analyzer'],
  ['ข้อมูล', 'data', 'power bi', 'dax'],
  ['excel', 'เอ็กเซล', 'spreadsheet', 'csv'],
  ['โค้ด', 'โปรแกรม', 'พัฒนาระบบ', 'code', 'coding', 'programming', 'software', 'developer', 'full stack'],
  ['จัดซื้อ', 'จัดจ้าง', 'พัสดุ', 'ผู้ขาย', 'procurement', 'tor', 'ขอบเขตของงาน'],
  ['งบประมาณ', 'การเงิน', 'ลงทุน', 'ต้นทุน', 'budget', 'finance', 'investment', 'roi'],
  ['สรรหา', 'จ้างงาน', 'จ้างพนักงาน', 'พนักงานใหม่', 'ผู้สมัคร', 'สัมภาษณ์งาน', 'บุคลากร', 'hr', 'recruit'],
  ['ความเสี่ยง', 'risk'],
  ['การตลาด', 'แคมเปญ', 'แบรนด์', 'marketing', 'campaign', 'brand'],
  ['ขาย', 'sales'],
  ['วิจัย', 'วิทยานิพนธ์', 'วิชาการ', 'research', 'thesis', 'academic', 'paper'],
  ['โปสเตอร์', 'poster'],
  ['ภาพ', 'รูป', 'image', 'photo'],
  ['ร้องเรียน', 'คำร้อง', 'complaint', 'call center'],
  ['แปล', 'translate', 'translation'],
  ['มาตรฐาน', 'standard', 'iec'],
  ['กลยุทธ์', 'strategy', 'strategic', 'swot'],
  ['หนังสือราชการ', 'บันทึกข้อความ', 'จดหมาย', 'อีเมล', 'email', 'memo'],
  ['กระบวนการ', 'ขั้นตอนการทำงาน', 'process', 'workflow', 'lean'],
  ['ผู้บริหาร', 'executive'],
  ['ทีม ai', 'multi-agent', 'multi agent', 'ai team'],
  ['agent', 'เอเจนต์', 'เอเจนท์'],
  ['skill', 'สกิล'],
  ['รายงาน', 'report'],
  ['ไฟฟ้า', 'มิเตอร์', 'สถานีย่อย', 'smart grid', 'meter', 'substation'],
  ['ตรวจ', 'รีวิว', 'review', 'audit', 'checklist'],
];

const STOP = new Set(['ช่วย', 'ทำ', 'การ', 'ของ', 'ให้', 'ที่', 'และ', 'หรือ', 'เป็น', 'ใน', 'จาก', 'กับ', 'ด้วย', 'อยาก', 'ต้องการ', 'ผม', 'ฉัน', 'ดิฉัน', 'เรา', 'จะ', 'ได้', 'มี', 'หา', 'งาน', 'เพื่อ', 'สำหรับ', 'แบบ', 'หน่อย', 'ครับ', 'ค่ะ', 'ความ', 'ตัว', 'the', 'a', 'an', 'for', 'to', 'of', 'and', 'my', 'me', 'prompt', 'พรอมต์', 'help', 'สร้าง', 'ช่วยงาน', 'ai', 'เอไอ']);

const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const isLatin = (s: string) => /^[\x00-\x7f]+$/.test(s);

function contains(text: string, term: string): boolean {
  if (term === 'แปล') return /แปล(?!ง)/.test(text); // "translate", not "convert"
  if (!isLatin(term) || term.length > 4) return text.includes(term);
  // Short Latin terms must be whole words, or "hr" would match "through".
  return new RegExp(`(^|[^a-z0-9])${term.replace(/[^a-z0-9 ]/g, '\\$&')}($|[^a-z0-9])`).test(text);
}

const segmenter = new Intl.Segmenter('th', { granularity: 'word' });
const words = (s: string) =>
  [...segmenter.segment(s)].filter(w => w.isWordLike).map(w => w.segment).filter(w => w.length > 1 && !STOP.has(w));

/** Each entry is one idea in the query: the word typed first, then its equivalents. */
export function parseQuery(query: string): string[][] {
  let rest = norm(query);
  const ideas: string[][] = [];
  for (const concept of CONCEPTS) {
    const hits = concept.filter(t => contains(rest, t)).sort((a, b) => b.length - a.length);
    if (!hits.length) continue;
    ideas.push([...hits, ...concept.filter(t => !hits.includes(t))]);
    for (const h of hits) rest = rest.split(h).join(' ');
  }
  for (const w of new Set(words(rest))) ideas.push([w]);
  return ideas;
}

/** What people call each kind of item, so that "agent" or "ทีม AI" finds them. */
const TYPE_WORDS: Record<ItemType, string> = {
  prompt: '', skill: 'skill', agent: 'agent', workflow: 'workflow ลำดับงาน', team: 'ทีม ai multi-agent', json: 'json workflow automation อัตโนมัติ',
};

const FIELDS: [(i: Item) => string, number][] = [
  [i => i.title, 6],
  [i => i.tags.join(' '), 5],
  [i => TYPE_WORDS[i.type], 5],
  [i => categoryOf(i.category).name + ' ' + i.category, 3],
  [i => i.summary, 2],
];

export const popularity = (i: Item) =>
  Math.log10(1 + i.uses) + Math.log10(1 + i.favorites) + (i.ratingCount ? (i.ratingAvg - 3) * 0.5 : 0);

export function search(items: Item[], query: string): Item[] {
  const whole = norm(query);
  if (!whole) return items;
  const ideas = parseQuery(query);
  const scored: { item: Item; score: number; bonus: number }[] = [];
  for (const item of items) {
    const fields = FIELDS.map(([get, weight]) => [norm(get(item)), weight] as const);
    const bonus = whole.length > 1 && contains(fields[0][0], whole) ? 12 : 0;
    let score = 0;
    let found = 0;
    let known = false;
    for (const idea of ideas) {
      let best = 0;
      for (const [text, weight] of fields) {
        const at = idea.findIndex(t => contains(text, t));
        if (at >= 0) best = Math.max(best, weight * (at === 0 ? 1 : 0.7));
      }
      if (best) { score += best; found++; known ||= idea.length > 1; }
    }
    // One stray word in common is not a match, unless it is a known kind of work.
    if (found && !known && ideas.length > 1 && found <= ideas.length / 2 && !bonus) score = 0;
    // An item that covers every idea in the query should beat one that repeats a single idea.
    if (ideas.length) score *= 0.3 + 0.7 * (found / ideas.length);
    if (score + bonus > 0) scored.push({ item, score: score + popularity(item) * 0.4, bonus });
  }
  // The bonus for an exact title only orders results. Counting it here would hide the rest of the category.
  const top = Math.max(0, ...scored.map(s => s.score));
  return scored.filter(s => s.bonus || s.score >= top * 0.25)
    .sort((a, b) => b.score + b.bonus - a.score - a.bonus).map(s => s.item);
}

export interface Pick { item: Item; why: string }

/** Suggestions from the person's job, favorites and recent use. Runs on the page, with no AI call. */
export function recommend(items: Item[], jobId: string | null, liked: Item[], limit = 14): Pick[] {
  const job = JOBS.find(j => j.id === jobId);
  const seen = new Set(liked.map(i => i.id));
  const picks: (Pick & { score: number })[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    let score = 0;
    let why = '';
    const rank = job ? job.categories.indexOf(item.category) : -1;
    if (job && rank >= 0) { score += 4 - rank; why = `เหมาะกับ${job.name}`; }
    let near: Item | null = null;
    let nearScore = 0;
    for (const like of liked) {
      const s = likeness(item, like);
      if (s > nearScore) { near = like; nearScore = s; }
    }
    if (near && nearScore >= 3) { score += nearScore; why = `คล้ายกับ ${shortTitle(near.title).main}`; }
    if (score > 0) picks.push({ item, why, score: score + popularity(item) + item.quality / 50 });
  }
  return picks.sort((a, b) => b.score - a.score).slice(0, limit).map(({ item, why }) => ({ item, why }));
}

function likeness(a: Item, b: Item): number {
  const tags = b.tags.map(norm);
  const shared = a.tags.filter(t => tags.includes(norm(t))).length;
  const bWords = new Set(words(norm(b.title)));
  const common = new Set(words(norm(a.title)).filter(w => bWords.has(w) && w !== 'ผู้เชี่ยวชาญ' && w !== 'ผู้')).size;
  return (a.category === b.category ? 2 : 0) + shared * 2 + Math.min(common, 4) * 1.2 + (a.type === b.type ? 0.5 : 0);
}

export const similar = (items: Item[], to: Item, limit = 6): Item[] =>
  items
    .filter(i => i.id !== to.id)
    .map(i => [i, likeness(i, to) + popularity(i) * 0.2] as const)
    .filter(([, s]) => s >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([i]) => i);

/** Many titles open with the same words. The cover leads with the part that differs. */
export function shortTitle(title: string): { main: string; sub: string } {
  const subs: string[] = [];
  let main = title
    .replace(/^\[([^\]]+)\]\s*/, (_, s) => { subs.push(s); return ''; })
    .replace(/\s*\(([^)]+)\)\s*$/, (_, s) => { subs.push(s); return ''; });
  main = main.replace(/^ผู้เชี่ยวชาญ(ด้าน)?(การ)?\s*/, '');
  return { main: main.trim() || title, sub: subs.join(' ') };
}

export const TYPE_NAMES: Record<ItemType, string> = {
  prompt: 'Prompt', skill: 'Skill', agent: 'Agent', workflow: 'Workflow', team: 'ทีม AI', json: 'JSON',
};

export const TYPE_ABOUT: Record<ItemType, string> = {
  prompt: 'คำสั่งสำเร็จรูป คัดลอกไปวางใน AI ได้เลย',
  skill: 'ไฟล์ SKILL.md ที่สอนให้ AI ทำงานหนึ่งเป็น',
  agent: 'บทบาทถาวร ตั้งเป็น GPT, Gem หรือ Project ได้',
  workflow: 'ลำดับงานหลายขั้น มีจุดให้คนตรวจ',
  team: 'หลายบทบาท ทำงานส่งต่อกัน',
  json: 'ไฟล์งานอัตโนมัติที่ส่งออกจากโปรแกรม เช่น n8n',
};

/** The part of a summary that says what the item does. Many open with background or a job title first. */
export function benefit(summary: string): string {
  const s = summary.replace(/\s+/g, ' ').trim();
  const said = s.match(/^AI จะ(ช่วย.*)/)
    ?? s.match(/(?:Prompt|พรอมต์)\s*นี้\s*(?:ถูก)?((?:ช่วย|ทำหน้าที่|ออกแบบมา).*)/i)
    ?? s.match(/^(?:ผู้ช่วย|ผู้เชี่ยวชาญ).*?(?:ที่|\s)(ช่วย.*)/);
  return (said ? said[1] : s.replace(/^(?:Prompt|พรอมต์)\s*(?=สำหรับ)/i, '')).trim();
}

/** What a card says about an item: the short text written for it, or else the useful part of its own description. */
export function cardText({ title, summary }: { title: string; summary: string }): string {
  const [length, text] = BLURBS[title] ?? [];
  return text && length === summary.replace(/\s+/g, ' ').trim().length ? text : benefit(summary);
}

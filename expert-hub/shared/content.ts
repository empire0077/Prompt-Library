import type { Content, ItemType, Variable } from './types';

export const emptyContent = (): Content => ({ blocks: [], variables: [], steps: [], roles: [] });

const SLOT = /\{([A-Za-z_\u0e00-\u0e7f][\w\u0e00-\u0e7f ./-]{0,60})\}/g;

export function allText(content: Content): string {
  return [
    ...content.blocks.map(b => b.text),
    ...content.roles.map(r => r.prompt),
    ...content.steps.map(s => s.prompt),
  ].join('\n');
}

/** Braces in a skill file or in JSON are code, not blanks. */
export const isCode = (type: ItemType) => type === 'skill' || type === 'json';
const hasBlanks = (type: ItemType) => !isCode(type);
/** A text the way it stands in the file: JSON writes quotes and line breaks with a backslash. */
const inFile = (type: ItemType, text: string) => (type === 'json' ? JSON.stringify(text).slice(1, -1) : text);
/** How often a setting stands in the text of a skill or a workflow. */
export const timesIn = (type: ItemType, content: Content, name: string): number =>
  name ? allText(content).split(inFile(type, name)).length - 1 : 0;
/** Texts that authors leave for the next person to replace, such as YOUR_SHEET_ID. */
export const placeholdersIn = (content: Content): string[] =>
  [...new Set(allText(content).match(/\bYOUR_[A-Z0-9_]{2,40}\b|<YOUR[ _-][A-Za-z0-9 _-]{2,40}>/g) ?? [])];

/** Blanks to fill in, in reading order. The text decides which exist; saved variables add labels. */
export function fieldsOf(type: ItemType, content: Content): Variable[] {
  if (!hasBlanks(type)) return content.variables.filter(v => timesIn(type, content, v.name));
  const names = new Set([...allText(content).matchAll(SLOT)].map(m => m[1]));
  return [...names].map(name => content.variables.find(v => v.name === name) ?? { name });
}

/** A step or role that holds text but has no name. It would be lost on saving, so it has to be named first. */
export function unnamed({ roles, steps }: Pick<Content, 'roles' | 'steps'>): { field: string; text: string } | null {
  const role = roles.findIndex(r => !r.name.trim() && (r.duty.trim() || r.prompt.trim()));
  if (role >= 0) return { field: `role-${role}`, text: `ตั้งชื่อบทบาทที่ ${role + 1} ก่อนบันทึก` };
  const step = steps.findIndex(s => !s.title.trim() && (s.prompt.trim() || s.output.trim()));
  return step >= 0 ? { field: `step-${step}`, text: `ตั้งชื่อขั้นที่ ${step + 1} ก่อนบันทึก` } : null;
}

export const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 40;
/** What is wrong with a list of tags, or null. Nothing is cut off without a word. */
export function tagProblem(tags: string[]): string | null {
  const count = new Set(tags).size;
  if (count > MAX_TAGS) return `ใส่ได้ไม่เกิน ${MAX_TAGS} แท็ก ตอนนี้มี ${count} แท็ก`;
  const wordy = tags.find(t => t.length > MAX_TAG_LENGTH);
  return wordy ? `แท็ก "${wordy.slice(0, 20)}…" ยาวเกิน ${MAX_TAG_LENGTH} ตัวอักษร` : null;
}

export function fill(text: string, values: Record<string, string>): string {
  return text.replace(SLOT, (slot, name) => values[name]?.trim() || slot);
}

/** A name that works between braces. */
export const isSlotName = (name: string): boolean => new RegExp(`^${SLOT.source}$`).test(`{${name}}`);

/** Renames a blank everywhere, or with null turns it into ordinary words. */
export function renameField(content: Content, from: string, to: string | null): Content {
  const change = (text: string) => text.split(`{${from}}`).join(to === null ? from : `{${to}}`);
  return {
    ...content,
    blocks: content.blocks.map(b => ({ ...b, text: change(b.text) })),
    steps: content.steps.map(s => ({ ...s, prompt: change(s.prompt) })),
    roles: content.roles.map(r => ({ ...r, prompt: change(r.prompt) })),
    variables: to === null ? content.variables.filter(v => v.name !== from) : content.variables.map(v => (v.name === from ? { ...v, name: to } : v)),
  };
}

/** Puts a person's own values in the place of the settings, all at once so that no value is replaced again. */
function swap(type: ItemType, content: Content, values: Record<string, string>): string {
  const text = content.blocks.map(b => b.text.trim()).join('\n\n');
  const mine = new Map(content.variables.filter(v => v.name && values[v.name]?.trim()).map(v => [inFile(type, v.name), inFile(type, values[v.name].trim())]));
  if (!mine.size) return text;
  const names = [...mine.keys()].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return text.replace(new RegExp(names.join('|'), 'g'), n => mine.get(n)!);
}

/** "[หัวข้อ]" is the other common way to write a blank. */
export const bracketsToSlots = (text: string): string =>
  text.replace(/\[([A-Za-z_\u0e00-\u0e7f][\w\u0e00-\u0e7f ./-]{0,60})\](?!\()/g, '{$1}');

/** The text a person pastes into an AI tool. */
export function compile(type: ItemType, title: string, content: Content, values: Record<string, string> = {}): string {
  const f = (t: string) => fill(t, values).trim();
  if (!hasBlanks(type)) return swap(type, content, values);

  const parts: string[] = [];
  if (type === 'team') {
    parts.push(
      `ทำงานเป็นทีม "${title}" โดยสวมบทบาทต่อไปนี้ทีละบทบาท ขึ้นหัวข้อด้วยชื่อบทบาททุกครั้ง และส่งงานต่อกันตามลำดับ`,
      ...content.roles.map(r => `## บทบาท: ${r.name}\nหน้าที่: ${r.duty}\n${f(r.prompt)}`)
    );
  }
  for (const b of content.blocks) {
    parts.push(content.blocks.length > 1 && b.name ? `# ${b.name}\n${f(b.text)}` : f(b.text));
  }
  if (content.steps.length) {
    parts.push(
      '## ลำดับงาน',
      ...content.steps.map((s, i) =>
        `${i + 1}. ${s.title}${s.by === 'human' ? ' (หยุดรอให้คนตรวจและยืนยันก่อนไปต่อ)' : ''}\n${f(s.prompt)}\nผลลัพธ์: ${s.output}`)
    );
  }
  return parts.join('\n\n');
}

/** Outline for the cover: line lengths of the real text, with blanks as negative numbers. */
export function shapeOf(type: ItemType, content: Content): number[][] {
  if (type === 'workflow') return content.steps.slice(0, 7).map(s => [s.by === 'human' ? -1 : 1]);
  if (type === 'team') return content.roles.slice(0, 7).map(() => [1]);
  const lines = allText(content).split('\n').map(l => l.trim()).filter(l => l && l !== '---');
  return lines.slice(0, 11).map(line => {
    const row: number[] = [];
    let room = 40;
    let last = 0;
    const push = (n: number, slot: boolean) => {
      const size = Math.min(room, slot ? Math.max(6, Math.round(n / 2)) : Math.ceil(n / 3));
      if (size > 0) { row.push(slot ? -size : size); room -= size; }
    };
    if (hasBlanks(type)) {
      for (const m of line.matchAll(SLOT)) {
        push(m.index - last, false);
        push(m[1].length, true);
        last = m.index + m[0].length;
      }
    }
    push(line.length - last, false);
    return row;
  });
}

export function skillMeta(md: string): { name: string; description: string } {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md.trim())?.[1] ?? '';
  const get = (key: string) =>
    (new RegExp(`^${key}:[ \\t]*(.+)$`, 'm').exec(front)?.[1] ?? '').trim().replace(/^["']|["']$/g, '');
  return { name: get('name'), description: get('description') };
}

/** What a skill's own file says about itself beyond its name, in the words of the Agent Skills format. */
export function skillExtras(md: string): { requires: string; license: string; tools: string; version: string } {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md.trim())?.[1] ?? '';
  const get = (key: string) => (new RegExp(`^${key}:[ \\t]*([^\\s|>].*)$`, 'm').exec(front)?.[1] ?? '').trim().replace(/^["']|["']$/g, '');
  return { requires: get('compatibility'), license: get('license'), tools: get('allowed-tools'), version: get('(?:[ \\t]+)?version') };
}

/** Rules of the Agent Skills format. A file that breaks them may be refused by the tool that installs it. */
export function skillProblem(md: string): string | null {
  const { name, description } = skillMeta(md);
  if (!name) return 'ยังไม่มี name: ในส่วนหัวของไฟล์';
  if (name.length > 64 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) return 'name: ใช้ได้เฉพาะ a-z ตัวเล็ก ตัวเลข และขีดกลาง ไม่เกิน 64 ตัว เช่น csv-quick-check';
  if (!description) return 'ยังไม่มี description: ในส่วนหัวของไฟล์ AI ใช้ข้อความนี้ตัดสินใจว่าจะหยิบ skill มาใช้เมื่อไหร่';
  return description.length > 1024 ? `description: ยาวเกิน 1,024 ตัวอักษร ตอนนี้ ${description.length.toLocaleString()} ตัว` : null;
}

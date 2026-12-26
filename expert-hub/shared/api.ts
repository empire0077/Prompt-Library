import { CATEGORIES, PLATFORMS } from './categories';
import { isCode, tagProblem, unnamed } from './content';
import { fromBase64, hashOf, isScript, MAX_FILES, MAX_FILES_BYTES, MAX_JSON_TEXT, safePath, tooMuch } from './files';
import { readJson } from './flow';
import { risksIn, risksInFile } from './risks';
import type { Store } from './store';
import { ITEM_TYPES } from './types';
import type { Approval, Content, FileData, Item, ItemInput, PublicUser, Risk, SkillFile, Usage, User } from './types';
import { usageFields } from './usage';

export interface ApiRequest { method: string; path: string; body?: unknown }
export interface ApiResponse { status: number; body: unknown }

class Refusal extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
const notFound = () => new Refusal(404, 'ไม่พบรายการนี้ อาจถูกลบหรือเป็นรายการส่วนตัว');

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
/** Prompt text keeps its own line breaks and spacing. */
const long = (v: unknown, max = 100_000): string => {
  const s = typeof v === 'string' ? v.replace(/\r\n/g, '\n').replace(/\0/g, '') : '';
  if (s.length > max) throw new Refusal(400, `เนื้อหายาวเกิน ${max.toLocaleString()} ตัวอักษร`);
  return s;
};
const list = (v: unknown, max: number): any[] => (Array.isArray(v) ? v.slice(0, max).filter(x => x && typeof x === 'object') : []);
const strings = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? [...new Set(v.map(x => text(x, 40)).filter(Boolean))].slice(0, max) : [];

export function readInput(raw: any): ItemInput {
  const c = raw?.content ?? {};
  const usage: Usage = {};
  for (const { key } of usageFields(raw?.type)) { const said = long(c.usage?.[key], 2000).trim(); if (said) usage[key] = said; }
  const parted = raw?.type === 'prompt' || raw?.type === 'agent';
  const all: Content = {
    blocks: list(c.blocks, 20).map(b => ({ name: text(b.name, 80), text: long(b.text, raw?.type === 'json' ? MAX_JSON_TEXT : undefined), ...(parted && (b.kind === 'system' || b.kind === 'user') && { kind: b.kind }) })).filter(b => b.text.trim()),
    variables: list(c.variables, 60).map(v => ({
      name: text(v.name, isCode(raw?.type) ? 200 : 61), label: text(v.label, 120), help: text(v.help, 400),
      placeholder: text(v.placeholder, 600), value: text(v.value, 2000),
      ...(v.required === true && { required: true }),
    })).filter(v => v.name),
    steps: list(c.steps, 20).map(s => ({
      title: text(s.title, 160), by: s.by === 'human' ? 'human' as const : 'ai' as const,
      prompt: long(s.prompt, 20_000), output: text(s.output, 400),
    })),
    roles: list(c.roles, 10).map(r => ({ name: text(r.name, 80), duty: text(r.duty, 400), prompt: long(r.prompt, 20_000) })),
    ...(Object.keys(usage).length && { usage }),
  };
  const nameless = unnamed(all);
  if (nameless) throw new Refusal(400, nameless.text);
  const content: Content = { ...all, steps: all.steps.filter(s => s.title), roles: all.roles.filter(r => r.name) }; // the rest are empty
  const tags = Array.isArray(raw?.tags) ? raw.tags.map((t: unknown) => text(t, 1000)).filter(Boolean) : [];
  const tooMany = tagProblem(tags);
  if (tooMany) throw new Refusal(400, tooMany);
  const input: ItemInput = {
    type: raw?.type,
    title: text(raw?.title, 200),
    summary: text(raw?.summary, 1000),
    category: text(raw?.category, 60),
    platforms: strings(raw?.platforms, 12).filter(p => PLATFORMS.some(x => x.id === p)),
    tags: [...new Set<string>(tags)],
    visibility: raw?.visibility === 'public' ? 'public' : 'private',
    sample: long(raw?.sample, 20_000).trim(),
    note: text(raw?.note, 200),
    content,
  };
  if (!ITEM_TYPES.includes(input.type)) throw new Refusal(400, 'เลือกประเภทก่อนบันทึก');
  if (!input.title) throw new Refusal(400, 'ใส่ชื่อก่อนบันทึก');
  if (!CATEGORIES.some(x => x.slug === input.category)) throw new Refusal(400, 'เลือกหมวดหมู่ก่อนบันทึก');
  if (input.type === 'workflow' && !content.steps.length) throw new Refusal(400, 'เพิ่มขั้นตอนอย่างน้อย 1 ขั้น');
  if (input.type === 'team' && !content.roles.length) throw new Refusal(400, 'เพิ่มบทบาทอย่างน้อย 1 บทบาท');
  if (['prompt', 'skill', 'agent', 'json'].includes(input.type) && !content.blocks.length) throw new Refusal(400, 'ใส่เนื้อหาก่อนบันทึก');
  if (input.type === 'json') {
    const read = readJson(content.blocks.map(b => b.text).join('\n'));
    if ('problem' in read) throw new Refusal(400, read.problem);
  }
  return input;
}

/** The files of a skill: new ones arrive with their bytes, and saved ones are named by their hash. */
async function readFiles(raw: any, type: string, saved: SkillFile[] = []): Promise<{ files: SkillFile[]; added: FileData[] }> {
  const given: any[] = type === 'skill' && Array.isArray(raw?.content?.files) ? raw.content.files : [];
  if (given.length > MAX_FILES) throw new Refusal(400, `แนบได้ไม่เกิน ${MAX_FILES} ไฟล์`);
  const files: SkillFile[] = [];
  const added: FileData[] = [];
  for (const f of given) {
    const path = typeof f?.path === 'string' ? f.path.normalize('NFC') : '';
    if (!safePath(path) || files.some(x => x.path.toLowerCase() === path.toLowerCase())) throw new Refusal(400, `ใช้ชื่อไฟล์ "${path.slice(0, 60)}" ไม่ได้ หรือมีชื่อซ้ำกัน`);
    if (typeof f.data === 'string') {
      if (f.data.length > MAX_FILES_BYTES * 1.4) throw new Refusal(400, `ไฟล์ "${path.slice(0, 60)}" ใหญ่เกินไป`);
      let data: Uint8Array;
      try { data = fromBase64(f.data); } catch { throw new Refusal(400, `อ่านไฟล์ "${path.slice(0, 60)}" ไม่ได้`); }
      const hash = await hashOf(data);
      files.push({ path, size: data.length, hash, script: isScript(path, data), ...some(risksInFile(path, data)) });
      added.push({ hash, data: f.data });
    } else {
      const had = saved.find(x => x.hash === f.hash && x.path === path);
      if (!had) throw new Refusal(400, `ไม่พบไฟล์ "${path.slice(0, 60)}" แนบไฟล์ใหม่อีกครั้ง`);
      files.push({ path, size: had.size, hash: had.hash, script: had.script, ...some(had.risks ?? []) });
    }
  }
  const problem = tooMuch(files);
  if (problem) throw new Refusal(400, problem);
  return { files, added };
}
const some = (risks: Risk[]) => (risks.length ? { risks } : {});
/** Items without files keep the content they always had, so saving one unchanged adds no version. */
const withFiles = (input: ItemInput, files: SkillFile[]): ItemInput => (files.length ? { ...input, content: { ...input.content, files } } : input);

/** The same content, whatever order the database keeps its keys in. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = (o: object) => Object.keys(o).filter(k => (o as any)[k] !== undefined);
  const mine = keys(a);
  return mine.length === keys(b).length && mine.every(k => same((a as any)[k], (b as any)[k]));
}
/**
 * Whether an item may be seen by others once it is shared. Anything the check points out waits for an admin,
 * and so does every later change to the content: an approval is for the text that was read, not for the item.
 */
function approvalOf(me: User, next: ItemInput, was?: { item: Item; content: Content }): Approval {
  if (!risksIn(next.type, next.content).length) return 'ok';
  if (me.role === 'admin' && (!was || was.item.ownerId === me.id)) return 'ok'; // the admin's own work
  // Items from before there was an approval step count as approved only if they were already public.
  if (was && was.item.type === next.type && same(was.content, next.content) && (was.item.approval !== 'ok' || was.item.visibility === 'public')) return was.item.approval;
  return 'waiting';
}

const publicUser = ({ email: _email, ...rest }: User): PublicUser => rest;
const canRead = (item: Item, user: User | null) =>
  (item.visibility === 'public' && item.approval === 'ok') || (!!user && (user.role === 'admin' || user.id === item.ownerId));

/** Every request goes through here, on the server and in the demo page alike. */
export async function handleApi(store: Store, user: User | null, req: ApiRequest): Promise<ApiResponse> {
  try {
    return { status: 200, body: await route(store, user, req) };
  } catch (err) {
    if (err instanceof Refusal) return { status: err.status, body: { error: err.message } };
    console.error('API error', req.method, req.path, err);
    return { status: 500, body: { error: 'ระบบขัดข้อง ลองใหม่อีกครั้ง' } };
  }
}

async function route(store: Store, user: User | null, { method, path, body }: ApiRequest): Promise<unknown> {
  const data = (body ?? {}) as any;
  const parts = path.split('?')[0].split('/').filter(Boolean);
  const key = `${method} ${parts.map(p => (/^\d{1,15}$/.test(p) ? ':n' : p)).join('/')}`;
  const nums = parts.filter(p => /^\d{1,15}$/.test(p)).map(Number);

  const member = (): User => {
    if (!user) throw new Refusal(401, 'เข้าสู่ระบบก่อนใช้งานส่วนนี้');
    return user;
  };
  const readable = async (id: number) => {
    const detail = await store.getItem(id);
    if (!detail || !canRead(detail.item, user)) throw notFound();
    return detail;
  };
  const editable = async (id: number) => {
    const me = member();
    const detail = await readable(id);
    if (me.role !== 'admin' && detail.item.ownerId !== me.id) throw new Refusal(403, 'แก้ไขได้เฉพาะเจ้าของหรือผู้ดูแลระบบ');
    return detail;
  };
  const ownCollection = async (id: number) => {
    const found = (await store.collections(member().id)).find(c => c.id === id);
    if (!found) throw new Refusal(404, 'ไม่พบคอลเลกชันนี้');
    return found;
  };

  switch (key) {
    case 'GET catalog': {
      const [items, favorites, collections] = await Promise.all([
        store.listItems(user),
        user ? store.favorites(user.id) : [],
        user ? store.collections(user.id) : [],
      ]);
      return { me: user && publicUser(user), items, favorites, collections };
    }

    case 'GET items/:n': {
      const detail = await readable(nums[0]);
      return { ...detail, risks: risksIn(detail.item.type, detail.content) };
    }

    case 'POST items': {
      const me = member();
      const input = readInput(data);
      const { files, added } = await readFiles(data, input.type);
      const next = withFiles(input, files);
      const approval = approvalOf(me, next);
      return { id: await store.createItem(me, next, approval, added), approval };
    }

    case 'PUT items/:n': {
      const { item, content } = await editable(nums[0]);
      const input = readInput(data);
      if (input.type !== item.type) throw new Refusal(400, 'เปลี่ยนประเภทของรายการเดิมไม่ได้');
      const { files, added } = await readFiles(data, item.type, content.files);
      const next = withFiles(input, files);
      const approval = approvalOf(member(), next, { item, content });
      await store.updateItem(item.id, member(), next, approval, added);
      return { id: item.id, approval };
    }

    case 'DELETE items/:n':
      await editable(nums[0]);
      await store.archiveItem(nums[0]);
      return { ok: true };

    case 'GET items/:n/versions/:n': {
      const { item } = await readable(nums[0]);
      const content = await store.getVersion(nums[0], nums[1]);
      if (!content) throw new Refusal(404, 'ไม่พบเวอร์ชันนี้');
      // The approval is for the current version only, so an older one must not show what an admin has not read.
      const inside = !!user && (user.role === 'admin' || user.id === item.ownerId);
      if (!inside && nums[1] !== item.version && risksIn(item.type, content).length) throw new Refusal(403, 'เวอร์ชันนี้มีจุดที่ระบบเตือน เปิดดูได้เฉพาะเจ้าของและผู้ดูแลระบบ');
      return content;
    }

    case 'GET items/:n/files': {
      const { files = [] } = (await readable(nums[0])).content;
      const data = new Map((await store.getFiles(nums[0], files.map(f => f.hash))).map(f => [f.hash, f.data]));
      if (files.some(f => !data.has(f.hash))) throw new Refusal(404, 'ไฟล์ประกอบไม่ครบ แจ้งเจ้าของรายการให้แนบใหม่');
      return files.map(f => ({ path: f.path, data: data.get(f.hash)! }));
    }

    case 'POST items/:n/restore': {
      const { item, sample, content: now } = await editable(nums[0]);
      const version = Number(data.version);
      const content = await store.getVersion(item.id, version);
      if (!content) throw new Refusal(404, 'ไม่พบเวอร์ชันนี้');
      const next: ItemInput = { ...item, sample, content, note: `ย้อนกลับไปใช้เวอร์ชัน ${version}` };
      await store.updateItem(item.id, member(), next, approvalOf(member(), next, { item, content: now }));
      return { ok: true };
    }

    case 'GET approvals': {
      if (member().role !== 'admin') throw new Refusal(403, 'เฉพาะผู้ดูแลระบบ');
      const waiting = (await store.listItems(user)).filter(i => i.visibility === 'public' && i.approval === 'waiting');
      const found = await Promise.all(waiting.map(async ({ id }) => {
        const detail = await store.getItem(id);
        return detail && { item: detail.item, risks: risksIn(detail.item.type, detail.content) };
      }));
      return found.filter(f => !!f);
    }

    case 'POST items/:n/approval': {
      if (member().role !== 'admin') throw new Refusal(403, 'เฉพาะผู้ดูแลระบบ');
      const { item } = await readable(nums[0]);
      if (data.undo === true) {
        // Back to waiting, so others stop seeing it. Without a finding there would be nothing to decide about.
        const { content } = await readable(item.id);
        if (item.visibility !== 'public' || item.approval !== 'ok' || !risksIn(item.type, content).length) throw new Refusal(400, 'รายการนี้ไม่มีการอนุมัติให้ถอน');
        if (!await store.setApproval(item.id, Number(data.version), 'waiting', '')) throw new Refusal(409, 'รายการนี้ถูกแก้ไขหลังจากที่คุณเปิดดู ปิดแล้วเปิดใหม่เพื่ออ่านฉบับล่าสุด');
        return { ok: true };
      }
      const note = text(data.note, 500);
      if (data.approve !== true && !note) throw new Refusal(400, 'บอกเหตุผลให้เจ้าของรายการรู้ก่อน');
      const done = await store.setApproval(item.id, Number(data.version), data.approve === true ? 'ok' : 'declined', data.approve === true ? '' : note);
      if (!done) throw new Refusal(409, 'รายการนี้ถูกแก้ไขหลังจากที่คุณเปิดดู ปิดแล้วเปิดใหม่เพื่ออ่านฉบับล่าสุด');
      return { ok: true };
    }

    case 'POST items/:n/verify':
      if (member().role !== 'admin') throw new Refusal(403, 'เฉพาะผู้ดูแลระบบ');
      await readable(nums[0]);
      await store.setVerified(nums[0], data.on === true);
      return { ok: true };

    case 'POST items/:n/favorite': {
      const me = member();
      await readable(nums[0]);
      await store.setFavorite(me.id, nums[0], data.on === true);
      return { ok: true };
    }

    case 'POST items/:n/review': {
      const me = member();
      const { item } = await readable(nums[0]);
      if (item.ownerId === me.id) throw new Refusal(400, 'ให้คะแนนผลงานของตัวเองไม่ได้');
      const rating = Number(data.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Refusal(400, 'เลือกคะแนน 1 ถึง 5 ดาว');
      await store.setReview(me, item.id, rating, text(data.text, 1000));
      return { ok: true };
    }

    case 'POST items/:n/comments': {
      const me = member();
      await readable(nums[0]);
      const words = text(data.text, 2000);
      if (!words) throw new Refusal(400, 'พิมพ์ความคิดเห็นก่อนส่ง');
      await store.addComment(me, nums[0], words);
      return { ok: true };
    }

    case 'DELETE comments/:n': {
      const me = member();
      const comment = await store.getComment(nums[0]);
      if (!comment) throw new Refusal(404, 'ไม่พบความคิดเห็นนี้');
      if (me.role !== 'admin' && comment.userId !== me.id) throw new Refusal(403, 'ลบได้เฉพาะความคิดเห็นของตัวเอง');
      await store.deleteComment(comment.id);
      return { ok: true };
    }

    case 'POST collections': {
      const me = member();
      const name = text(data.name, 80);
      if (!name) throw new Refusal(400, 'ตั้งชื่อก่อนสร้าง');
      return store.createCollection(me.id, name, data.kind === 'workforce' ? 'workforce' : 'collection');
    }

    case 'DELETE collections/:n':
      await ownCollection(nums[0]);
      await store.deleteCollection(nums[0]);
      return { ok: true };

    case 'POST collections/:n/items': {
      const { id } = await ownCollection(nums[0]);
      const itemId = Number(data.itemId);
      if (!Number.isSafeInteger(itemId)) throw notFound();
      if (data.on === true) await readable(itemId);
      await store.setInCollection(id, itemId, data.on === true);
      return { ok: true };
    }

    case 'POST events': {
      if (data.type === 'search_miss') {
        const query = text(data.query, 80);
        if (query) await store.addEvent('search_miss', user?.id ?? null, null, query);
      } else if (data.type === 'view' || data.type === 'use') {
        const itemId = Number(data.itemId);
        if (!Number.isSafeInteger(itemId)) throw notFound();
        await readable(itemId);
        await store.addEvent(data.type, user?.id ?? null, itemId, null);
      }
      return { ok: true };
    }

    case 'GET insights':
      return store.insights(member());
  }
  throw new Refusal(404, 'ไม่พบคำสั่งนี้');
}

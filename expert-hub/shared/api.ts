import { CATEGORIES, PLATFORMS } from './categories';
import { tagProblem, unnamed } from './content';
import type { Store } from './store';
import { ITEM_TYPES } from './types';
import type { Content, Item, ItemInput, PublicUser, User } from './types';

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
  const all: Content = {
    blocks: list(c.blocks, 20).map(b => ({ name: text(b.name, 80), text: long(b.text) })).filter(b => b.text.trim()),
    variables: list(c.variables, 60).map(v => ({
      name: text(v.name, 61), label: text(v.label, 120), help: text(v.help, 400),
      placeholder: text(v.placeholder, 600), value: text(v.value, 2000),
    })).filter(v => v.name),
    steps: list(c.steps, 20).map(s => ({
      title: text(s.title, 160), by: s.by === 'human' ? 'human' as const : 'ai' as const,
      prompt: long(s.prompt, 20_000), output: text(s.output, 400),
    })),
    roles: list(c.roles, 10).map(r => ({ name: text(r.name, 80), duty: text(r.duty, 400), prompt: long(r.prompt, 20_000) })),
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
  if (['prompt', 'skill', 'agent'].includes(input.type) && !content.blocks.length) throw new Refusal(400, 'ใส่เนื้อหาก่อนบันทึก');
  return input;
}

const publicUser = ({ email: _email, ...rest }: User): PublicUser => rest;
const canRead = (item: Item, user: User | null) =>
  item.visibility === 'public' || (!!user && (user.role === 'admin' || user.id === item.ownerId));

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

    case 'GET items/:n':
      return readable(nums[0]);

    case 'POST items': {
      const id = await store.createItem(member(), readInput(data));
      return { id };
    }

    case 'PUT items/:n': {
      const { item } = await editable(nums[0]);
      const input = readInput(data);
      if (input.type !== item.type) throw new Refusal(400, 'เปลี่ยนประเภทของรายการเดิมไม่ได้');
      await store.updateItem(item.id, member(), input);
      return { id: item.id };
    }

    case 'DELETE items/:n':
      await editable(nums[0]);
      await store.archiveItem(nums[0]);
      return { ok: true };

    case 'GET items/:n/versions/:n': {
      await readable(nums[0]);
      const content = await store.getVersion(nums[0], nums[1]);
      if (!content) throw new Refusal(404, 'ไม่พบเวอร์ชันนี้');
      return content;
    }

    case 'POST items/:n/restore': {
      const { item, sample } = await editable(nums[0]);
      const version = Number(data.version);
      const content = await store.getVersion(item.id, version);
      if (!content) throw new Refusal(404, 'ไม่พบเวอร์ชันนี้');
      await store.updateItem(item.id, member(), { ...item, sample, content, note: `ย้อนกลับไปใช้เวอร์ชัน ${version}` });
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

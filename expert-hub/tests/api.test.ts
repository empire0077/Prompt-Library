import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, describe, test } from 'node:test';
import { handleApi } from '../shared/api';
import { MemoryStore } from '../shared/memoryStore';
import { STARTERS } from '../shared/starters';
import type { Store } from '../shared/store';
import type { ItemDetail, User } from '../shared/types';
import { connect, PgStore } from '../server/pgStore';

/** The same rules must hold on both stores. Set TEST_DATABASE_URL to a throwaway database to include Postgres. */
interface Setup { store: Store; users: Record<'ann' | 'bob' | 'admin', User> }
const url = process.env.TEST_DATABASE_URL;
const sql = url ? connect(url) : null;
after(() => sql?.end());

async function memory(): Promise<Setup> {
  const user = (id: number, name: string, role: User['role']): User => ({ id, name, role, email: `${name}@example.com`, avatar: null });
  return { store: MemoryStore.fromSeeds([]), users: { ann: user(1, 'ann', 'member'), bob: user(2, 'bob', 'member'), admin: user(3, 'admin', 'admin') } };
}
async function database(): Promise<Setup> {
  if (!/localhost|127\.0\.0\.1/.test(url!)) throw new Error('TEST_DATABASE_URL must be a local database: the tests erase it');
  await sql!.unsafe('drop schema if exists expert_hub cascade').simple();
  await sql!.begin(tx => tx.unsafe(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8')).simple());
  const store = new PgStore(sql!);
  const user = (name: string, role: User['role']) => store.signIn({ email: `${name}@Example.com`, name, avatar: null, role });
  return { store, users: { ann: await user('ann', 'member'), bob: await user('bob', 'member'), admin: await user('admin', 'admin') } };
}

const input = (over = {}, text = 'คุณคือ {บทบาท}') => ({
  type: 'prompt', title: 'ทดสอบ', summary: '', category: 'finance', platforms: ['claude', 'unknown'], tags: ['a', 'a'],
  visibility: 'public', sample: '', content: { blocks: [{ name: 'x', text }] }, ...over,
});

test('starter content is added once, even when two servers start together', { skip: !url }, async () => {
  const { store } = await database();
  const pg = store as PgStore;
  await Promise.all([pg.addStarters(STARTERS), pg.addStarters(STARTERS)]);
  await pg.addStarters(STARTERS);
  assert.equal((await pg.listItems(null)).length, STARTERS.length);
});

for (const [name, setup] of [['memory', memory], ...(url ? [['postgres', database] as const] : [])] as [string, () => Promise<Setup>][]) {
  describe(name, () => {
    const as = (s: Setup) => async (who: User | null, method: string, path: string, body?: unknown) => {
      const res = await handleApi(s.store, who, { method, path, body });
      return { status: res.status, body: res.body as any };
    };

    test('guests can read and use, but not write', async () => {
      const s = await setup(); const call = as(s);
      const { id } = (await call(s.users.ann, 'POST', 'items', input())).body;
      assert.equal((await call(null, 'GET', `items/${id}`)).status, 200);
      assert.equal((await call(null, 'POST', 'events', { type: 'use', itemId: id })).status, 200);
      assert.equal((await call(null, 'GET', 'catalog')).body.items[0].uses, 1);
      for (const [m, p] of [['POST', 'items'], ['PUT', `items/${id}`], ['DELETE', `items/${id}`], ['POST', `items/${id}/favorite`], ['POST', `items/${id}/review`], ['POST', `items/${id}/comments`], ['POST', 'collections'], ['GET', 'insights']]) {
        assert.equal((await call(null, m, p, input())).status, 401, `${m} ${p}`);
      }
    });

    test('a private item is hidden from everyone but its owner and admins', async () => {
      const s = await setup(); const call = as(s); const { ann, bob, admin } = s.users;
      const { id } = (await call(ann, 'POST', 'items', input({ visibility: 'private' }))).body;
      for (const who of [null, bob]) {
        assert.equal((await call(who, 'GET', 'catalog')).body.items.length, 0);
        for (const [m, p, b] of [['GET', `items/${id}`], ['GET', `items/${id}/versions/1`], ['POST', 'events', { type: 'use', itemId: id }]] as const) {
          assert.equal((await call(who, m, p, b)).status, 404, `${m} ${p}`);
        }
      }
      assert.equal((await call(bob, 'POST', `items/${id}/favorite`, { on: true })).status, 404);
      assert.equal((await call(bob, 'PUT', `items/${id}`, input())).status, 404);
      for (const who of [ann, admin]) assert.equal((await call(who, 'GET', `items/${id}`)).status, 200);
    });

    test('only the owner or an admin can edit, delete or verify', async () => {
      const s = await setup(); const call = as(s); const { ann, bob, admin } = s.users;
      const { id } = (await call(ann, 'POST', 'items', input())).body;
      assert.equal((await call(bob, 'PUT', `items/${id}`, input())).status, 403);
      assert.equal((await call(bob, 'POST', `items/${id}/restore`, { version: 1 })).status, 403);
      assert.equal((await call(bob, 'DELETE', `items/${id}`)).status, 403);
      assert.equal((await call(ann, 'POST', `items/${id}/verify`, { on: true })).status, 403);
      assert.equal((await call(admin, 'POST', `items/${id}/verify`, { on: true })).status, 200);
      assert.equal((await call(ann, 'DELETE', `items/${id}`)).status, 200);
      assert.equal((await call(ann, 'GET', `items/${id}`)).status, 404);
    });

    test('changing the content adds a version and drops the check mark; restore brings old text back', async () => {
      const s = await setup(); const call = as(s); const { ann, admin } = s.users;
      const { id } = (await call(ann, 'POST', 'items', input())).body;
      const get = async () => (await call(ann, 'GET', `items/${id}`)).body as ItemDetail;
      await call(admin, 'POST', `items/${id}/verify`, { on: true });

      await call(ann, 'PUT', `items/${id}`, input({ title: 'ชื่อใหม่' }));
      assert.deepEqual([(await get()).item.version, (await get()).item.verified, (await get()).item.title], [1, true, 'ชื่อใหม่']);

      await call(ann, 'PUT', `items/${id}`, input({ note: 'ปรับข้อความ' }, 'ข้อความใหม่'));
      const second = await get();
      assert.deepEqual([second.item.version, second.item.verified, second.versions[0].note], [2, false, 'ปรับข้อความ']);

      assert.equal((await call(ann, 'POST', `items/${id}/restore`, { version: 1 })).status, 200);
      const third = await get();
      assert.equal(third.item.version, 3);
      assert.equal(third.content.blocks[0].text, 'คุณคือ {บทบาท}');
      assert.equal(third.item.title, 'ทดสอบ');
      assert.equal((await call(ann, 'POST', `items/${id}/restore`, { version: 99 })).status, 404);
    });

    test('one rating per person, never on your own work', async () => {
      const s = await setup(); const call = as(s); const { ann, bob, admin } = s.users;
      const { id } = (await call(ann, 'POST', 'items', input())).body;
      assert.equal((await call(ann, 'POST', `items/${id}/review`, { rating: 5 })).status, 400);
      assert.equal((await call(bob, 'POST', `items/${id}/review`, { rating: 6 })).status, 400);
      await call(bob, 'POST', `items/${id}/review`, { rating: 1 });
      await call(bob, 'POST', `items/${id}/review`, { rating: 4, text: 'ดี' });
      await call(admin, 'POST', `items/${id}/review`, { rating: 5 });
      const { item, reviews } = (await call(null, 'GET', `items/${id}`)).body as ItemDetail;
      assert.deepEqual([item.ratingAvg, item.ratingCount, reviews.length], [4.5, 2, 2]);
    });

    test('favorites count once and can be undone', async () => {
      const s = await setup(); const call = as(s); const { ann, bob } = s.users;
      const { id } = (await call(ann, 'POST', 'items', input())).body;
      await call(bob, 'POST', `items/${id}/favorite`, { on: true });
      await call(bob, 'POST', `items/${id}/favorite`, { on: true });
      let cat = (await call(bob, 'GET', 'catalog')).body;
      assert.deepEqual([cat.favorites, cat.items[0].favorites], [[id], 1]);
      await call(bob, 'POST', `items/${id}/favorite`, { on: false });
      cat = (await call(bob, 'GET', 'catalog')).body;
      assert.deepEqual([cat.favorites, cat.items[0].favorites], [[], 0]);
    });

    test('comments can be removed by their author or an admin', async () => {
      const s = await setup(); const call = as(s); const { ann, bob, admin } = s.users;
      const { id } = (await call(ann, 'POST', 'items', input())).body;
      await call(bob, 'POST', `items/${id}/comments`, { text: 'หนึ่ง' });
      await call(bob, 'POST', `items/${id}/comments`, { text: 'สอง' });
      const { comments } = (await call(null, 'GET', `items/${id}`)).body as ItemDetail;
      assert.deepEqual(comments.map(c => c.text), ['หนึ่ง', 'สอง']);
      assert.equal((await call(ann, 'DELETE', `comments/${comments[0].id}`)).status, 403);
      assert.equal((await call(bob, 'DELETE', `comments/${comments[0].id}`)).status, 200);
      assert.equal((await call(admin, 'DELETE', `comments/${comments[1].id}`)).status, 200);
    });

    test('collections belong to one person', async () => {
      const s = await setup(); const call = as(s); const { ann, bob } = s.users;
      const { id } = (await call(ann, 'POST', 'items', input())).body;
      const col = (await call(ann, 'POST', 'collections', { name: 'ทีมฉัน', kind: 'workforce' })).body;
      assert.equal((await call(bob, 'POST', `collections/${col.id}/items`, { itemId: id, on: true })).status, 404);
      await call(ann, 'POST', `collections/${col.id}/items`, { itemId: id, on: true });
      assert.deepEqual((await call(ann, 'GET', 'catalog')).body.collections, [{ id: col.id, name: 'ทีมฉัน', kind: 'workforce', itemIds: [id] }]);
      assert.deepEqual((await call(bob, 'GET', 'catalog')).body.collections, []);
      assert.equal((await call(bob, 'DELETE', `collections/${col.id}`)).status, 404);
      assert.equal((await call(ann, 'DELETE', `collections/${col.id}`)).status, 200);
    });

    test('insights count uses, and show failed searches to admins only', async () => {
      const s = await setup(); const call = as(s); const { ann, admin } = s.users;
      const { id } = (await call(ann, 'POST', 'items', input())).body;
      await call(ann, 'POST', 'events', { type: 'view', itemId: id });
      await call(ann, 'POST', 'events', { type: 'use', itemId: id });
      await call(null, 'POST', 'events', { type: 'use', itemId: id });
      await call(null, 'POST', 'events', { type: 'search_miss', query: 'ลาพักร้อน' });
      const mine = (await call(ann, 'GET', 'insights')).body;
      assert.equal(mine.days.length, 30);
      assert.equal(mine.days[29].uses, 2);
      assert.deepEqual([mine.top, mine.mine, mine.myUses, mine.misses], [[{ id, uses: 2 }], [{ id, uses: 2, views: 1 }], 1, []]);
      assert.deepEqual((await call(admin, 'GET', 'insights')).body.misses, [{ query: 'ลาพักร้อน', count: 1 }]);
    });

    test('guests cannot create or change anything, whatever its type', async () => {
      const { store, users } = await setup();
      const send = (user: User | null, method: string, path: string, body?: unknown) => handleApi(store, user, { method, path, body });
      const made = await send(users.ann, 'POST', 'items', input());
      const id = (made.body as { id: number }).id;
      for (const type of ['prompt', 'skill', 'agent', 'workflow', 'team']) assert.equal((await send(null, 'POST', 'items', input({ type }))).status, 401);
      assert.equal((await send(null, 'PUT', `items/${id}`, input())).status, 401);
      assert.equal((await store.listItems(users.admin)).length, 1);
    });

    test('too many or too long tags are refused, not dropped', async () => {
      const { store, users } = await setup();
      const save = (tags: string[]) => handleApi(store, users.ann, { method: 'POST', path: 'items', body: input({ tags }) });
      const ten = Array.from({ length: 10 }, (_, i) => `t${i}`);
      assert.equal((await save([...ten, 't0'])).status, 200);
      assert.equal((await save([...ten, 'one more'])).status, 400);
      assert.equal((await save(['x'.repeat(41)])).status, 400);
    });

    test('a step or role with text but no name is refused, not dropped', async () => {
      const { store, users } = await setup();
      const save = (content: object, type = 'workflow') => handleApi(store, users.ann, { method: 'POST', path: 'items', body: input({ type, content }) });
      const step = { title: 'รวบรวม', by: 'ai', prompt: 'อ่านไฟล์', output: '' };
      const refused = await save({ steps: [step, { ...step, title: ' ' }] });
      assert.equal(refused.status, 400);
      assert.match((refused.body as { error: string }).error, /ขั้นที่ 2/);
      assert.match(((await save({ steps: [step], roles: [{ name: '', duty: 'ตรวจ', prompt: '' }] }, 'team')).body as { error: string }).error, /บทบาทที่ 1/);
      const saved = await save({ steps: [step, { title: '', by: 'human', prompt: '', output: '' }] });
      assert.equal(saved.status, 200);
      const { body } = await handleApi(store, users.ann, { method: 'GET', path: `items/${(saved.body as { id: number }).id}` });
      assert.equal((body as ItemDetail).content.steps.length, 1);
    });

    test('input is checked and emails never leave the server', async () => {
      const s = await setup(); const call = as(s); const { ann } = s.users;
      for (const bad of [{ title: ' ' }, { type: 'x' }, { category: 'x' }, { content: {} }, { type: 'workflow' }, { type: 'team' }]) {
        assert.equal((await call(ann, 'POST', 'items', input(bad))).status, 400, JSON.stringify(bad));
      }
      const { id } = (await call(ann, 'POST', 'items', input())).body;
      const cat = await call(ann, 'GET', 'catalog');
      assert.deepEqual([cat.body.items[0].platforms, cat.body.items[0].tags], [['claude'], ['a']]);
      const everything = JSON.stringify([cat.body, (await call(null, 'GET', `items/${id}`)).body]);
      assert.ok(!/example\.com/i.test(everything));
      assert.equal((await call(null, 'GET', 'nope')).status, 404);
    });
  });
}

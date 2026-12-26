import postgres from 'postgres';
import { qualityOf } from '../shared/quality';
import { shapeOf } from '../shared/content';
import { lastDays, type Seed } from '../shared/memoryStore';
import type { Store } from '../shared/store';
import samples from './samples.json';
import type { Approval, Collection, Content, EventType, FileData, Insights, Item, ItemInput, User } from '../shared/types';

type Sql = postgres.Sql;

export function connect(url: string): Sql {
  const local = /@?(localhost|127\.0\.0\.1)/.test(url);
  return postgres(url, {
    ssl: local ? false : { rejectUnauthorized: false }, // the pooler's certificate is not in Node's CA list
    prepare: false, // required by Supabase's transaction pooler
    max: 5,
    connect_timeout: 10,
  });
}

const iso = (d: Date | string) => new Date(d).toISOString();

const toItem = (r: any): Item => ({
  id: Number(r.id), type: r.type, title: r.title, summary: r.summary, category: r.category,
  platforms: r.platforms, tags: r.tags, visibility: r.visibility, verified: r.verified,
  ownerId: Number(r.owner_id), ownerName: r.owner_name, version: r.version, approval: r.approval, approvalNote: r.approval_note,
  quality: r.quality ?? 0, shape: r.shape ?? [], hasSample: r.has_sample,
  uses: r.uses, favorites: r.favorites, ratingAvg: Number(r.rating_avg), ratingCount: r.rating_count,
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});

export class PgStore implements Store {
  constructor(private sql: Sql) {}

  /** Signs a person in: creates the account on the first visit, and refreshes name and role after that. */
  async signIn(p: { email: string; name: string; avatar: string | null; role: User['role'] }): Promise<User> {
    const [row] = await this.sql`
      insert into expert_hub.users (email, name, avatar, role, last_login_at)
      values (${p.email.toLowerCase()}, ${p.name}, ${p.avatar}, ${p.role}, now())
      on conflict (email) do update
        set name = excluded.name, avatar = coalesce(excluded.avatar, users.avatar), role = excluded.role, last_login_at = now()
      returning *`;
    return this.toUser(row);
  }

  /** Adds the starter content once. Its owner is the marker: only the call that creates the owner adds the items. */
  async addStarters(seeds: Seed[]) {
    await this.sql.begin(async tx => {
      const [owner] = await tx`
        insert into expert_hub.users (email, name) values ('starter@ai-expert-hub.invalid', 'Prompt Hub')
        on conflict (email) do nothing returning id`;
      if (!owner) return;
      for (const s of seeds) {
        const [row] = await tx`
          insert into expert_hub.items (type, title, summary, category, platforms, tags, visibility, sample, owner_id, quality, shape)
          values (${s.type}, ${s.title}, ${s.summary}, ${s.category}, ${s.platforms}, ${s.tags}, ${s.visibility}, ${s.sample},
            ${owner.id}, ${qualityOf(s.type, s.content, s.sample)}, ${tx.json(shapeOf(s.type, s.content))})
          returning id`;
        await tx`
          insert into expert_hub.item_versions (item_id, version, content, note, created_by)
          values (${row.id}, 1, ${tx.json(s.content as any)}, ${s.note}, ${owner.id})`;
      }
    });
  }

  async userById(id: number): Promise<User | null> {
    const [row] = await this.sql`select * from expert_hub.users where id = ${id}`;
    return row ? this.toUser(row) : null;
  }

  private toUser = (r: any): User => ({ id: Number(r.id), email: r.email, name: r.name, avatar: r.avatar, role: r.role });

  private columns = () => this.sql`
    i.id, i.type, i.title, i.summary, i.category, i.platforms, i.tags, i.visibility, i.verified, i.owner_id, i.version, i.approval, i.approval_note,
    i.quality, i.shape, i.uses, i.favorites, i.rating_avg, i.rating_count, i.created_at, i.updated_at,
    i.sample <> '' as has_sample, u.name as owner_name`;

  async listItems(viewer: User | null): Promise<Item[]> {
    const read = () => this.sql`
      select ${this.columns()} from expert_hub.items i join expert_hub.users u on u.id = i.owner_id
      where i.archived_at is null
        and ((i.visibility = 'public' and i.approval = 'ok') or ${viewer?.role === 'admin'} or i.owner_id = ${viewer?.id ?? null})
      order by i.id`;
    let rows = await read();
    if (rows.some(r => r.quality === null)) {
      await this.fillDerived();
      rows = await read();
    }
    return rows.map(toItem);
  }

  /**
   * Imported rows arrive without a score or cover outline, and without a sample. Setting quality to null on a row
   * makes this run once more for it, which is how samples written later reach the items (texts in samples.json).
   */
  private async fillDerived() {
    const rows = await this.sql`
      select i.id, i.type, i.title, i.sample, v.content from expert_hub.items i
      join expert_hub.item_versions v on v.item_id = i.id and v.version = i.version
      where i.quality is null`;
    if (!rows.length) return;
    const done = rows.map(r => {
      const sample: string = r.sample || (samples as Record<string, string>)[r.title] || '';
      return { id: Number(r.id), sample, quality: qualityOf(r.type, r.content, sample), shape: shapeOf(r.type, r.content) };
    });
    await this.sql`
      update expert_hub.items i set quality = d.quality, shape = d.shape, sample = d.sample
      from jsonb_to_recordset(${this.sql.json(done)}) as d(id bigint, quality int, shape jsonb, sample text)
      where i.id = d.id and i.quality is null`;
  }

  async getItem(id: number) {
    const [row] = await this.sql`
      select ${this.columns()}, i.sample, v.content
      from expert_hub.items i
      join expert_hub.users u on u.id = i.owner_id
      join expert_hub.item_versions v on v.item_id = i.id and v.version = i.version
      where i.id = ${id} and i.archived_at is null`;
    if (!row) return null;
    const [reviews, comments, versions] = await Promise.all([
      this.sql`select r.*, u.name from expert_hub.reviews r join expert_hub.users u on u.id = r.user_id
        where r.item_id = ${id} order by r.created_at desc limit 100`,
      this.sql`select c.*, u.name from expert_hub.comments c join expert_hub.users u on u.id = c.user_id
        where c.item_id = ${id} order by c.id limit 200`,
      this.sql`select v.version, v.note, v.created_at, u.name from expert_hub.item_versions v
        left join expert_hub.users u on u.id = v.created_by where v.item_id = ${id} order by v.version desc`,
    ]);
    return {
      item: toItem(row), sample: row.sample as string, content: row.content as Content,
      reviews: reviews.map(r => ({ userId: Number(r.user_id), userName: r.name, rating: r.rating, text: r.text, at: iso(r.created_at) })),
      comments: comments.map(c => ({ id: Number(c.id), userId: Number(c.user_id), userName: c.name, text: c.text, at: iso(c.created_at) })),
      versions: versions.map(v => ({ version: v.version, note: v.note, byName: v.name ?? '', at: iso(v.created_at) })),
    };
  }

  async getVersion(id: number, version: number) {
    const [row] = await this.sql`select content from expert_hub.item_versions where item_id = ${id} and version = ${version}`;
    return (row?.content as Content) ?? null;
  }

  private async keepFiles(tx: postgres.TransactionSql, itemId: number, files: FileData[]) {
    for (const f of files) {
      await tx`insert into expert_hub.files (item_id, hash, data) values (${itemId}, ${f.hash}, ${Buffer.from(f.data, 'base64')}) on conflict do nothing`;
    }
  }
  async getFiles(id: number, hashes: string[]) {
    if (!hashes.length) return []; // the table is not needed for items without files
    const rows = await this.sql`select hash, data from expert_hub.files where item_id = ${id} and hash = any(${hashes})`;
    return rows.map(r => ({ hash: r.hash as string, data: (r.data as Buffer).toString('base64') }));
  }

  async createItem(by: User, input: ItemInput, approval: Approval, files: FileData[] = []) {
    return this.sql.begin(async tx => {
      const [row] = await tx`
        insert into expert_hub.items (type, title, summary, category, platforms, tags, visibility, sample, owner_id, approval, quality, shape)
        values (${input.type}, ${input.title}, ${input.summary}, ${input.category}, ${input.platforms}, ${input.tags},
          ${input.visibility}, ${input.sample}, ${by.id}, ${approval}, ${qualityOf(input.type, input.content, input.sample)},
          ${tx.json(shapeOf(input.type, input.content))})
        returning id`;
      await tx`
        insert into expert_hub.item_versions (item_id, version, content, note, created_by)
        values (${row.id}, 1, ${tx.json(input.content as any)}, ${input.note || 'เวอร์ชันแรก'}, ${by.id})`;
      await this.keepFiles(tx, Number(row.id), files);
      return Number(row.id);
    });
  }

  async updateItem(id: number, by: User, input: ItemInput, approval: Approval, files: FileData[] = []) {
    await this.sql.begin(async tx => {
      await this.keepFiles(tx, id, files);
      // The lock keeps two people saving at once from claiming the same version number.
      const [row] = await tx`select version, type from expert_hub.items where id = ${id} for update`;
      const added = await tx`
        insert into expert_hub.item_versions (item_id, version, content, note, created_by)
        select ${id}, ${row.version + 1}, n.content, ${input.note || 'แก้ไขเนื้อหา'}, ${by.id}
        from (select ${tx.json(input.content as any)}::jsonb as content) n
        where n.content <> (select content from expert_hub.item_versions where item_id = ${id} and version = ${row.version})
        returning version`;
      const changed = added.length > 0;
      await tx`
        update expert_hub.items set
          title = ${input.title}, summary = ${input.summary}, category = ${input.category},
          platforms = ${input.platforms}, tags = ${input.tags}, visibility = ${input.visibility}, sample = ${input.sample},
          quality = ${qualityOf(row.type, input.content, input.sample)}, shape = ${tx.json(shapeOf(row.type, input.content))},
          version = ${changed ? row.version + 1 : row.version},
          verified = verified and ${!changed || by.role === 'admin'},
          approval = ${approval}, approval_note = case when ${approval === 'declined'} then approval_note else '' end,
          updated_at = now()
        where id = ${id}`;
    });
  }

  async setApproval(id: number, version: number, approval: Approval, note: string) {
    const done = await this.sql`
      update expert_hub.items set approval = ${approval}, approval_note = ${note} where id = ${id} and version = ${version} returning id`;
    return done.length > 0;
  }

  async archiveItem(id: number) { await this.sql`update expert_hub.items set archived_at = now() where id = ${id}`; }
  async setVerified(id: number, on: boolean) { await this.sql`update expert_hub.items set verified = ${on} where id = ${id}`; }

  async favorites(userId: number) {
    const rows = await this.sql`select item_id from expert_hub.favorites where user_id = ${userId} order by created_at desc`;
    return rows.map(r => Number(r.item_id));
  }

  async setFavorite(userId: number, itemId: number, on: boolean) {
    await this.sql.begin(async tx => {
      const changed = on
        ? await tx`insert into expert_hub.favorites (user_id, item_id) values (${userId}, ${itemId}) on conflict do nothing returning 1`
        : await tx`delete from expert_hub.favorites where user_id = ${userId} and item_id = ${itemId} returning 1`;
      if (changed.length) {
        await tx`update expert_hub.items set favorites = greatest(0, favorites + ${on ? 1 : -1}) where id = ${itemId}`;
      }
    });
  }

  async setReview(by: User, itemId: number, rating: number, text: string) {
    await this.sql.begin(async tx => {
      await tx`select 1 from expert_hub.items where id = ${itemId} for update`;
      await tx`
        insert into expert_hub.reviews (item_id, user_id, rating, text) values (${itemId}, ${by.id}, ${rating}, ${text})
        on conflict (item_id, user_id) do update set rating = excluded.rating, text = excluded.text, created_at = now()`;
      await tx`
        update expert_hub.items set (rating_avg, rating_count) =
          (select coalesce(avg(rating), 0), count(*) from expert_hub.reviews where item_id = ${itemId})
        where id = ${itemId}`;
    });
  }

  async addComment(by: User, itemId: number, text: string) {
    await this.sql`insert into expert_hub.comments (item_id, user_id, text) values (${itemId}, ${by.id}, ${text})`;
  }
  async getComment(id: number) {
    const [c] = await this.sql`
      select c.*, u.name from expert_hub.comments c join expert_hub.users u on u.id = c.user_id where c.id = ${id}`;
    return c ? { id: Number(c.id), itemId: Number(c.item_id), userId: Number(c.user_id), userName: c.name, text: c.text, at: iso(c.created_at) } : null;
  }
  async deleteComment(id: number) { await this.sql`delete from expert_hub.comments where id = ${id}`; }

  async collections(userId: number): Promise<Collection[]> {
    const rows = await this.sql`
      select c.id, c.name, c.kind,
        coalesce(array_agg(ci.item_id order by ci.added_at) filter (where ci.item_id is not null), '{}') as item_ids
      from expert_hub.collections c left join expert_hub.collection_items ci on ci.collection_id = c.id
      where c.user_id = ${userId} group by c.id order by c.id`;
    return rows.map(r => ({ id: Number(r.id), name: r.name, kind: r.kind, itemIds: r.item_ids.map(Number) }));
  }
  async createCollection(userId: number, name: string, kind: Collection['kind']): Promise<Collection> {
    const [row] = await this.sql`
      insert into expert_hub.collections (user_id, name, kind) values (${userId}, ${name}, ${kind}) returning id`;
    return { id: Number(row.id), name, kind, itemIds: [] };
  }
  async deleteCollection(id: number) { await this.sql`delete from expert_hub.collections where id = ${id}`; }
  async setInCollection(id: number, itemId: number, on: boolean) {
    if (on) await this.sql`insert into expert_hub.collection_items (collection_id, item_id) values (${id}, ${itemId}) on conflict do nothing`;
    else await this.sql`delete from expert_hub.collection_items where collection_id = ${id} and item_id = ${itemId}`;
  }

  async addEvent(type: EventType, userId: number | null, itemId: number | null, query: string | null) {
    await this.sql.begin(async tx => {
      await tx`insert into expert_hub.events (type, user_id, item_id, query) values (${type}, ${userId}, ${itemId}, ${query})`;
      if (type === 'use') await tx`update expert_hub.items set uses = uses + 1 where id = ${itemId}`;
    });
  }

  async insights(viewer: User): Promise<Insights> {
    const [days, top, mine, [my], misses] = await Promise.all([
      this.sql`select to_char(created_at at time zone 'Asia/Bangkok', 'YYYY-MM-DD') as day, count(*)::int as uses
        from expert_hub.events where type = 'use' and created_at > now() - interval '31 days' group by 1`,
      this.sql`select id, uses from expert_hub.items
        where archived_at is null and visibility = 'public' and approval = 'ok' and uses > 0 order by uses desc, id limit 10`,
      this.sql`select i.id, i.uses,
          (select count(*)::int from expert_hub.events e where e.item_id = i.id and e.type = 'view') as views
        from expert_hub.items i where i.owner_id = ${viewer.id} and i.archived_at is null order by i.id`,
      this.sql`select count(*)::int as n from expert_hub.events where type = 'use' and user_id = ${viewer.id}`,
      viewer.role === 'admin'
        ? this.sql`select query, count(*)::int as count from expert_hub.events where type = 'search_miss'
            group by query order by count desc, query limit 20`
        : [],
    ]);
    const byDay = new Map(days.map(d => [d.day, d.uses]));
    return {
      days: lastDays(30).map(day => ({ day, uses: byDay.get(day) ?? 0 })),
      top: top.map(r => ({ id: Number(r.id), uses: r.uses })),
      mine: mine.map(r => ({ id: Number(r.id), uses: r.uses, views: r.views })),
      myUses: my.n,
      misses: misses.map((m: any) => ({ query: m.query, count: m.count })),
    };
  }
}

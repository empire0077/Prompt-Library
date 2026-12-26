import { shapeOf } from './content';
import { qualityOf } from './quality';
import type { Store } from './store';
import type { Approval, Collection, Comment, Content, EventType, FileData, Insights, Item, ItemDetail, ItemInput, Review, User, VersionInfo } from './types';

interface Row {
  item: Item;
  sample: string;
  archived: boolean;
  versions: (VersionInfo & { content: Content })[];
}
export interface MemoryState {
  nextId: number;
  rows: Row[];
  favorites: [number, number][];
  reviews: (Review & { itemId: number })[];
  comments: (Comment & { itemId: number })[];
  collections: (Collection & { userId: number })[];
  /** Missing in what a browser kept before items could have files. */
  files?: (FileData & { itemId: number })[];
  events: { type: EventType; userId: number | null; itemId: number | null; query: string | null; at: string }[];
}
export type Seed = ItemInput & { id: number; uses?: number; favorites?: number; verified?: boolean; ownerName?: string; approval?: Approval; createdAt?: string };

const today = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
export const lastDays = (n: number, now = new Date()) =>
  Array.from({ length: n }, (_, i) => today(new Date(now.getTime() - (n - 1 - i) * 86_400_000)));

/** Keeps everything in memory. For the demo page, local development and tests. */
export class MemoryStore implements Store {
  constructor(readonly state: MemoryState, private onChange: () => void = () => {}) {
    for (const { item } of state.rows) { item.approval ??= 'ok'; item.approvalNote ??= ''; } // kept in a browser before approval existed
  }

  static fromSeeds(seeds: Seed[], onChange?: () => void): MemoryStore {
    const state: MemoryState = { nextId: 1_000_000, rows: [], favorites: [], reviews: [], comments: [], collections: [], events: [] };
    const store = new MemoryStore(state, onChange);
    for (const s of seeds) {
      store.insert(s.id, { id: 0, name: s.ownerName ?? 'Prompt Hub' }, s, s.createdAt);
      const { item } = store.row(s.id)!;
      item.uses = s.uses ?? 0;
      item.favorites = s.favorites ?? 0;
      item.verified = s.verified ?? false;
    }
    return store;
  }

  private row = (id: number) => this.state.rows.find(r => r.item.id === id && !r.archived);
  private id = () => this.state.nextId++;

  private insert(id: number, by: { id: number; name: string }, input: ItemInput, at = new Date().toISOString()) {
    const { content, sample, note, ...details } = input;
    this.state.rows.push({
      sample, archived: false,
      versions: [{ version: 1, note: note || 'เวอร์ชันแรก', byName: by.name, at, content }],
      item: {
        id, type: details.type, title: details.title, summary: details.summary, category: details.category,
        platforms: details.platforms, tags: details.tags, visibility: details.visibility,
        verified: false, ownerId: by.id, ownerName: by.name, version: 1, approval: 'ok', approvalNote: '',
        quality: qualityOf(input.type, content, sample), shape: shapeOf(input.type, content), hasSample: !!sample,
        uses: 0, favorites: 0, ratingAvg: 0, ratingCount: 0, createdAt: at, updatedAt: at,
      },
    });
  }

  async listItems(viewer: User | null) {
    return this.state.rows
      .filter(r => !r.archived && ((r.item.visibility === 'public' && r.item.approval === 'ok') || viewer?.role === 'admin' || viewer?.id === r.item.ownerId))
      .map(r => ({ ...r.item }));
  }

  async getItem(id: number): Promise<Omit<ItemDetail, 'risks'> | null> {
    const r = this.row(id);
    if (!r) return null;
    const newest = <T extends { at: string }>(xs: T[]) => [...xs].sort((a, b) => b.at.localeCompare(a.at));
    return structuredClone({
      item: r.item, sample: r.sample, content: r.versions[r.versions.length - 1].content,
      reviews: newest(this.state.reviews.filter(x => x.itemId === id)).map(({ itemId: _, ...x }) => x),
      comments: this.state.comments.filter(x => x.itemId === id).map(({ itemId: _, ...x }) => x),
      versions: [...r.versions].reverse().map(({ content: _, ...v }) => v),
    });
  }

  async getVersion(id: number, version: number) {
    return structuredClone(this.row(id)?.versions.find(v => v.version === version)?.content ?? null);
  }

  /** Adds an item with a number of its own, unless it was there before. */
  addOnce(seed: Seed, files: FileData[] = []) {
    if (this.state.rows.some(r => r.item.id === seed.id)) return;
    this.insert(seed.id, { id: 0, name: seed.ownerName ?? 'Prompt Hub' }, seed, seed.createdAt);
    if (seed.approval) this.row(seed.id)!.item.approval = seed.approval;
    this.keepFiles(seed.id, files);
  }

  private keepFiles(itemId: number, files: FileData[]) {
    const kept = (this.state.files ??= []);
    for (const { hash, data } of files) if (!kept.some(f => f.itemId === itemId && f.hash === hash)) kept.push({ itemId, hash, data });
  }
  async getFiles(id: number, hashes: string[]) {
    return (this.state.files ?? []).filter(f => f.itemId === id && hashes.includes(f.hash)).map(({ hash, data }) => ({ hash, data }));
  }

  async createItem(by: User, input: ItemInput, approval: Approval, files: FileData[] = []) {
    const id = this.id();
    this.keepFiles(id, files);
    this.insert(id, by, structuredClone(input));
    this.row(id)!.item.approval = approval;
    this.onChange();
    return id;
  }

  async updateItem(id: number, by: User, input: ItemInput, approval: Approval, files: FileData[] = []) {
    const r = this.row(id);
    if (!r) return;
    this.keepFiles(id, files);
    const { content, sample, note, title, summary, category, platforms, tags, visibility } = structuredClone(input);
    const at = new Date().toISOString();
    if (JSON.stringify(content) !== JSON.stringify(r.versions[r.versions.length - 1].content)) {
      r.item.version++;
      r.versions.push({ version: r.item.version, note: note || 'แก้ไขเนื้อหา', byName: by.name, at, content });
      if (by.role !== 'admin') r.item.verified = false;
    }
    r.sample = sample;
    if (approval !== 'declined') r.item.approvalNote = '';
    r.item.approval = approval;
    Object.assign(r.item, {
      title, summary, category, platforms, tags, visibility, updatedAt: at, hasSample: !!sample,
      quality: qualityOf(r.item.type, content, sample), shape: shapeOf(r.item.type, content),
    });
    this.onChange();
  }

  async setApproval(id: number, version: number, approval: Approval, note: string) {
    const r = this.row(id);
    if (r?.item.version !== version) return false;
    Object.assign(r.item, { approval, approvalNote: note });
    this.onChange();
    return true;
  }

  async archiveItem(id: number) {
    const r = this.row(id);
    if (r) r.archived = true;
    this.onChange();
  }

  async setVerified(id: number, on: boolean) {
    const r = this.row(id);
    if (r) r.item.verified = on;
    this.onChange();
  }

  async favorites(userId: number) {
    return this.state.favorites.filter(f => f[0] === userId).map(f => f[1]).reverse();
  }

  async setFavorite(userId: number, itemId: number, on: boolean) {
    const had = this.state.favorites.some(f => f[0] === userId && f[1] === itemId);
    if (had === on) return;
    this.state.favorites = on
      ? [...this.state.favorites, [userId, itemId]]
      : this.state.favorites.filter(f => !(f[0] === userId && f[1] === itemId));
    const r = this.row(itemId);
    if (r) r.item.favorites = Math.max(0, r.item.favorites + (on ? 1 : -1));
    this.onChange();
  }

  async setReview(by: User, itemId: number, rating: number, text: string) {
    this.state.reviews = this.state.reviews.filter(x => !(x.itemId === itemId && x.userId === by.id));
    this.state.reviews.push({ itemId, userId: by.id, userName: by.name, rating, text, at: new Date().toISOString() });
    const all = this.state.reviews.filter(x => x.itemId === itemId);
    const r = this.row(itemId);
    if (r) {
      r.item.ratingCount = all.length;
      r.item.ratingAvg = Math.round((all.reduce((s, x) => s + x.rating, 0) / all.length) * 100) / 100;
    }
    this.onChange();
  }

  async addComment(by: User, itemId: number, text: string) {
    this.state.comments.push({ id: this.id(), itemId, userId: by.id, userName: by.name, text, at: new Date().toISOString() });
    this.onChange();
  }
  async getComment(id: number) { return this.state.comments.find(c => c.id === id) ?? null; }
  async deleteComment(id: number) {
    this.state.comments = this.state.comments.filter(c => c.id !== id);
    this.onChange();
  }

  async collections(userId: number) {
    return this.state.collections.filter(c => c.userId === userId).map(({ userId: _, ...c }) => structuredClone(c));
  }
  async createCollection(userId: number, name: string, kind: Collection['kind']) {
    const c: Collection = { id: this.id(), name, kind, itemIds: [] };
    this.state.collections.push({ ...c, itemIds: [], userId });
    this.onChange();
    return c;
  }
  async deleteCollection(id: number) {
    this.state.collections = this.state.collections.filter(c => c.id !== id);
    this.onChange();
  }
  async setInCollection(id: number, itemId: number, on: boolean) {
    const c = this.state.collections.find(x => x.id === id);
    if (!c) return;
    c.itemIds = c.itemIds.filter(i => i !== itemId);
    if (on) c.itemIds.push(itemId);
    this.onChange();
  }

  async addEvent(type: EventType, userId: number | null, itemId: number | null, query: string | null) {
    this.state.events.push({ type, userId, itemId, query, at: new Date().toISOString() });
    const r = itemId === null ? undefined : this.row(itemId);
    if (r && type === 'use') r.item.uses++;
    this.onChange();
  }

  async insights(viewer: User): Promise<Insights> {
    const { events, rows } = this.state;
    const uses = events.filter(e => e.type === 'use');
    const live = rows.filter(r => !r.archived);
    const misses = new Map<string, number>();
    if (viewer.role === 'admin') {
      for (const e of events) if (e.type === 'search_miss' && e.query) misses.set(e.query, (misses.get(e.query) ?? 0) + 1);
    }
    return {
      days: lastDays(30).map(day => ({ day, uses: uses.filter(e => today(new Date(e.at)) === day).length })),
      top: live.filter(r => r.item.visibility === 'public' && r.item.approval === 'ok' && r.item.uses > 0)
        .sort((a, b) => b.item.uses - a.item.uses).slice(0, 10).map(r => ({ id: r.item.id, uses: r.item.uses })),
      mine: live.filter(r => r.item.ownerId === viewer.id).map(r => ({
        id: r.item.id, uses: r.item.uses, views: events.filter(e => e.type === 'view' && e.itemId === r.item.id).length,
      })),
      myUses: uses.filter(e => e.userId === viewer.id).length,
      misses: [...misses].map(([query, count]) => ({ query, count })).sort((a, b) => b.count - a.count).slice(0, 20),
    };
  }
}

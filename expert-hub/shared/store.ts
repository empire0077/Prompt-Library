import type { Collection, Comment, Content, EventType, Insights, Item, ItemDetail, ItemInput, User } from './types';

/** Storage only. Who may do what is decided in api.ts, once, for every store. */
export interface Store {
  /** Public items, plus the viewer's own private ones. Admins see everything. */
  listItems(viewer: User | null): Promise<Item[]>;
  getItem(id: number): Promise<ItemDetail | null>;
  getVersion(id: number, version: number): Promise<Content | null>;
  createItem(by: User, input: ItemInput): Promise<number>;
  /** Adds a version when the content changed; otherwise only the details are updated. */
  updateItem(id: number, by: User, input: ItemInput): Promise<void>;
  archiveItem(id: number): Promise<void>;
  setVerified(id: number, on: boolean): Promise<void>;

  favorites(userId: number): Promise<number[]>;
  setFavorite(userId: number, itemId: number, on: boolean): Promise<void>;
  setReview(by: User, itemId: number, rating: number, text: string): Promise<void>;
  addComment(by: User, itemId: number, text: string): Promise<void>;
  getComment(id: number): Promise<(Comment & { itemId: number }) | null>;
  deleteComment(id: number): Promise<void>;

  collections(userId: number): Promise<Collection[]>;
  createCollection(userId: number, name: string, kind: Collection['kind']): Promise<Collection>;
  deleteCollection(id: number): Promise<void>;
  setInCollection(id: number, itemId: number, on: boolean): Promise<void>;

  addEvent(type: EventType, userId: number | null, itemId: number | null, query: string | null): Promise<void>;
  insights(viewer: User): Promise<Insights>;
}

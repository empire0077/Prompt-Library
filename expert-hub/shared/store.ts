import type { Approval, Collection, Comment, Content, EventType, FileData, Insights, Item, ItemDetail, ItemInput, User } from './types';

/** Storage only. Who may do what is decided in api.ts, once, for every store. */
export interface Store {
  /** Public items that need no approval or have it, plus all of the viewer's own. Admins see everything. */
  listItems(viewer: User | null): Promise<Item[]>;
  getItem(id: number): Promise<Omit<ItemDetail, 'risks'> | null>;
  getVersion(id: number, version: number): Promise<Content | null>;
  /** Files are the ones the item does not hold yet. They stay as long as the item, for its older versions. */
  createItem(by: User, input: ItemInput, approval: Approval, files?: FileData[]): Promise<number>;
  /** Adds a version when the content changed; otherwise only the details are updated. */
  updateItem(id: number, by: User, input: ItemInput, approval: Approval, files?: FileData[]): Promise<void>;
  /** Decides about one version. False when the item has changed since. */
  setApproval(id: number, version: number, approval: Approval, note: string): Promise<boolean>;
  getFiles(id: number, hashes: string[]): Promise<FileData[]>;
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

export type ItemType = 'prompt' | 'skill' | 'agent' | 'workflow' | 'team';
export const ITEM_TYPES: ItemType[] = ['prompt', 'skill', 'agent', 'workflow', 'team'];

export interface Block { name: string; text: string }
export interface Variable {
  name: string;
  label?: string;
  help?: string;
  placeholder?: string;
  value?: string;
}
/** One step of a workflow, or one hand-off in a multi-agent team. */
export interface Step { title: string; by: 'ai' | 'human'; prompt: string; output: string }
export interface Role { name: string; duty: string; prompt: string }

export interface Content {
  blocks: Block[];
  variables: Variable[];
  steps: Step[];
  roles: Role[];
}

export interface User {
  id: number;
  email: string;
  name: string;
  avatar: string | null;
  role: 'admin' | 'member';
}
/** What other people may see of a user. The email stays on the server. */
export type PublicUser = Omit<User, 'email'>;

export interface Category { slug: string; name: string; color: string }

export interface Item {
  id: number;
  type: ItemType;
  title: string;
  summary: string;
  category: string;
  platforms: string[];
  tags: string[];
  visibility: 'public' | 'private';
  verified: boolean;
  ownerId: number;
  ownerName: string;
  version: number;
  quality: number;
  /** Outline of the content, used to draw the cover: >0 is text, <0 is a blank to fill in. */
  shape: number[][];
  hasSample: boolean;
  uses: number;
  favorites: number;
  ratingAvg: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ItemInput {
  type: ItemType;
  title: string;
  summary: string;
  category: string;
  platforms: string[];
  tags: string[];
  visibility: 'public' | 'private';
  sample: string;
  content: Content;
  note: string;
}

export interface Review { userId: number; userName: string; rating: number; text: string; at: string }
export interface Comment { id: number; userId: number; userName: string; text: string; at: string }
export interface VersionInfo { version: number; note: string; byName: string; at: string }

export interface ItemDetail {
  item: Item;
  content: Content;
  sample: string;
  reviews: Review[];
  comments: Comment[];
  versions: VersionInfo[];
}

export interface Collection {
  id: number;
  name: string;
  kind: 'collection' | 'workforce';
  itemIds: number[];
}

export type EventType = 'view' | 'use' | 'search_miss';

export interface Insights {
  days: { day: string; uses: number }[];
  top: { id: number; uses: number }[];
  mine: { id: number; views: number; uses: number }[];
  myUses: number;
  /** Searches that found nothing. Admins only; empty for everyone else. */
  misses: { query: string; count: number }[];
}

export interface Catalog {
  me: PublicUser | null;
  items: Item[];
  favorites: number[];
  collections: Collection[];
}

export type ItemType = 'prompt' | 'skill' | 'agent' | 'workflow' | 'team' | 'json';
export const ITEM_TYPES: ItemType[] = ['prompt', 'skill', 'agent', 'workflow', 'team', 'json'];

/** Where a part of a prompt goes in tools that keep the two apart: standing rules, or the task itself. */
export type BlockKind = 'system' | 'user';
export interface Block { name: string; text: string; kind?: BlockKind }
/** In a prompt, a {name} to fill in. In a skill or JSON, a text in the file that each user swaps for their own. */
export interface Variable {
  name: string;
  label?: string;
  help?: string;
  placeholder?: string;
  value?: string;
  required?: boolean;
}
/** What to know before using a skill or an automation. Everything is optional. */
export interface Usage { input?: string; output?: string; requires?: string; setup?: string; tested?: string; limits?: string; license?: string }
/** One step of a workflow, or one hand-off in a multi-agent team. */
export interface Step { title: string; by: 'ai' | 'human'; prompt: string; output: string }
export interface Role { name: string; duty: string; prompt: string }

/** Something worth a look before a skill or a workflow is used. Strong ones are rarely innocent. */
export interface Risk { what: string; strong: boolean; where: string; text: string }

/** A file that comes with a skill, next to its SKILL.md. The bytes are kept apart, under their hash. */
export interface SkillFile {
  path: string;
  size: number;
  hash: string;
  script: boolean;
  /** Found by the server when the file was saved. */
  risks?: Risk[];
  /** Base64, only on the way in: a file that is not saved yet. */
  data?: string;
}
export interface FileData { hash: string; data: string }

export interface Content {
  blocks: Block[];
  variables: Variable[];
  steps: Step[];
  roles: Role[];
  /** Skills only, and left out when there are none. */
  files?: SkillFile[];
  /** Skills and JSON only, and left out when nothing was written. */
  usage?: Usage;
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

export interface Category { slug: string; name: string }

export type Approval = 'ok' | 'waiting' | 'declined';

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
  /** Skills and JSON with something in them that the check points out wait for an admin before others can see them. */
  approval: Approval;
  /** What the admin wrote when declining. */
  approvalNote: string;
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
  /** Worked out by the server, whatever page or program the item was saved from. */
  risks: Risk[];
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

/** An item that waits for an admin, with what the check found in it. */
export interface Waiting { item: Item; risks: Risk[] }

export interface Catalog {
  me: PublicUser | null;
  items: Item[];
  favorites: number[];
  collections: Collection[];
}

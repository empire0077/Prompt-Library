import { createContext, useContext } from 'react';
import type { Catalog, Item } from '../shared/types';

export interface Question { title: string; note?: string; yes: string; no?: string; /** Nothing is lost by saying yes. */ mild?: boolean }

export interface Hub {
  catalog: Catalog;
  byId: Map<number, Item>;
  recent: Item[];
  job: string | null;
  setJob(id: string | null): void;
  reload(): Promise<void>;
  say(text: string): void;
  /** Runs a change, refreshes the catalog, and shows the error if it fails. */
  act(change: () => Promise<unknown>, done?: string): Promise<boolean>;
  /** Copies text and counts one use of the item. False when the browser refuses to copy. */
  use(item: Item, text: string, blanks?: number): Promise<boolean>;
  /** Counts one use of the item. */
  count(item: Item): void;
  /** Asks before something is lost. True when the person goes ahead. */
  confirm(question: Question): Promise<boolean>;
  askSignIn(why: string): void;
  signOut(): Promise<void>;
  toggleFavorite(item: Item): void;
}

export const HubContext = createContext<Hub | null>(null);
export const useHub = () => useContext(HubContext)!;

export const go = (hash: string) => { location.hash = hash; };
export const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
export const dateTh = (iso: string) =>
  new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });

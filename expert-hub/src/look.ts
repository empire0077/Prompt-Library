import { useEffect, useState } from 'react';
import { keep, remember } from './client';

/** Two open design choices. Only the demo shows the switch; everywhere else the first option of each applies. */
export interface Look { home: 'rows' | 'short'; cards: 'full' | 'clean' }
const FIRST: Look = { home: 'rows', cards: 'full' };

export function useLook(demo: boolean) {
  const [look, setLookNow] = useState<Look>(() => (demo ? { ...FIRST, ...remember<Partial<Look>>('look2', {}) } : FIRST));
  useEffect(() => { document.documentElement.dataset.cards = look.cards; }, [look.cards]);
  const setLook = (change: Partial<Look>) => { const next = { ...look, ...change }; setLookNow(next); keep('look2', next); };
  return { look, setLook };
}

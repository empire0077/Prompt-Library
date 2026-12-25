import { useEffect, useState } from 'react';
import { keep, remember } from './client';

/** Premium colour themes to choose from. Only the demo shows the switch; everywhere else the first one applies. */
export const TONES = [['navy', '1 น้ำเงินทอง'], ['emerald', '2 เขียวมรกต'], ['graphite', '3 ดำแกรไฟต์']] as const;
export type Tone = (typeof TONES)[number][0];

export function useTone(demo: boolean) {
  const [tone, setToneNow] = useState<Tone>(() => (demo ? remember<Tone>('tone', 'navy') : 'navy'));
  useEffect(() => { document.documentElement.dataset.tone = tone; }, [tone]);
  const setTone = (next: Tone) => { setToneNow(next); keep('tone', next); };
  return { tone, setTone };
}

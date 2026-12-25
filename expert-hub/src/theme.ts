import { useEffect, useState } from 'react';
import { keep, remember } from './client';

export type Theme = 'light' | 'dark';
const DEVICE = matchMedia('(prefers-color-scheme: dark)');

/** The person's own choice wins; until they make one, the page follows their device. */
const chosen = () => remember<Theme | null>('theme', null);
const paint = (theme: Theme | null) => {
  if (theme) document.documentElement.dataset.mode = theme;
  else delete document.documentElement.dataset.mode;
};
paint(chosen());

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => chosen() ?? (DEVICE.matches ? 'dark' : 'light'));
  useEffect(() => {
    const follow = () => { if (!chosen()) setTheme(DEVICE.matches ? 'dark' : 'light'); };
    DEVICE.addEventListener('change', follow);
    return () => DEVICE.removeEventListener('change', follow);
  }, []);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    keep('theme', next); paint(next); setTheme(next);
  };
  return { theme, toggle };
}

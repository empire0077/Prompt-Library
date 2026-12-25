import { useEffect, useState } from 'react';
import { keep, remember } from './client';

export type Theme = 'light' | 'dark';
const DEVICE = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

/** The person's own choice wins; until they make one, the page follows whatever it is shown in. */
const chosen = () => remember<Theme | null>('theme', null);
const surrounding = (): Theme => {
  const scheme = getComputedStyle(root).colorScheme;
  return scheme === 'light' || scheme === 'dark' ? scheme : DEVICE.matches ? 'dark' : 'light';
};
// "important", because a page that hosts this one may set a colour scheme of its own.
const paint = (theme: Theme) => root.style.setProperty('color-scheme', theme, 'important');

const first = chosen();
if (first) paint(first);

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => chosen() ?? surrounding());
  useEffect(() => {
    const follow = () => { if (!chosen()) setTheme(surrounding()); };
    DEVICE.addEventListener('change', follow);
    return () => DEVICE.removeEventListener('change', follow);
  }, []);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    keep('theme', next); paint(next); setTheme(next);
  };
  return { theme, toggle };
}

import { ChevronDown, ChevronUp } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { CATEGORIES } from '../shared/categories';
import { CATEGORY_ICONS } from './List';

/** The categories in the side menu: as many whole links as the window has room for, and a button for the rest. */
export default function CategoryNav({ cats, current }: { cats: typeof CATEGORIES; current: string }) {
  const box = useRef<HTMLElement>(null);
  const [room, setRoom] = useState(cats.length);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const nav = box.current!, menu = nav.parentElement!;
    const measure = () => {
      const row = nav.querySelector('a')?.offsetHeight;
      if (!row) return; // narrow screens have no side menu
      // The height the menu leaves for the list is known only while the list is closed.
      const wasOpen = nav.classList.contains('open');
      nav.classList.remove('open');
      const { paddingTop, rowGap } = getComputedStyle(nav);
      const gap = parseFloat(rowGap);
      const heading = nav.querySelector('h2')!;
      const free = nav.clientHeight - parseFloat(paddingTop) - parseFloat(getComputedStyle(heading).marginTop) - heading.offsetHeight;
      nav.classList.toggle('open', wasOpen);
      setRoom(Math.floor(free / (row + gap)));
    };
    measure();
    const watch = new ResizeObserver(measure);
    for (const part of [menu, ...menu.children]) if (part !== nav) watch.observe(part);
    return () => watch.disconnect();
  }, [cats.length]);

  const fits = room >= cats.length;
  const places = fits || open ? cats.length : Math.max(1, room - 1); // the button takes one place
  // The category of the page is always among the links.
  const at = cats.findIndex(c => c.slug === current);
  const shown = cats.filter((_, i) => at < places ? i < places : i < places - 1 || i === at);

  function toggle() {
    const next = !open, menu = box.current!.parentElement!;
    setOpen(next);
    requestAnimationFrame(() => {
      const nav = box.current;
      if (!nav) return;
      // Opened, the list starts at the top of the menu, so that as much of it as possible is in view.
      menu.scrollTop = next ? nav.offsetTop : 0;
      if (next) nav.querySelectorAll('a')[places]?.focus({ preventScroll: true });
    });
  }

  return (
    <nav ref={box} className={`cat-nav ${open && !fits ? 'open' : ''}`} aria-labelledby="cat-nav-title"><h2 id="cat-nav-title">หมวดงาน</h2>
      {shown.map(c => { const Icon = CATEGORY_ICONS[c.slug]; return <a key={c.slug} href={`#cat-${c.slug}`} aria-current={current === c.slug ? 'page' : undefined}><Icon size={19} aria-hidden="true" />{c.name}</a>; })}
      {!fits && <button aria-expanded={open} onClick={toggle}>{open ? <><ChevronUp size={19} aria-hidden="true" />ย่อหมวดงาน</> : <><ChevronDown size={19} aria-hidden="true" />ดูอีก {cats.length - shown.length} หมวด</>}</button>}
    </nav>
  );
}

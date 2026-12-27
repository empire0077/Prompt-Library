import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { keep, remember } from '../src/client';
import './looks.css';

/** The look of the live site and a calmer one, to compare in the demo. The one that is not chosen goes away. */
const LOOKS = [['now', 'แบบเดิม'], ['calm', 'แบบใหม่']] as const;
const paint = (look: string) => { document.documentElement.dataset.look = look; };
paint(remember('look-calm', 'calm')); // before the first drawing, so that the side menu measures the right rows

function Looks() {
  const [look, setLook] = useState(() => remember('look-calm', 'calm'));
  useEffect(() => { paint(look); keep('look-calm', look); }, [look]);
  return (
    <div className="looks" role="group" aria-label="เทียบดีไซน์">
      {LOOKS.map(([id, name]) => <button key={id} aria-pressed={look === id} onClick={() => {
        // Heights differ between the looks, so the part in view is brought back to where it was.
        const seen = [...document.querySelectorAll('.home > *, .page > *, .page form > *, .grid > *')].find(e => e.getBoundingClientRect().top > 60);
        const at = seen?.getBoundingClientRect().top ?? 0;
        paint(id); setLook(id);
        if (seen && scrollY > 0) window.scrollBy({ top: seen.getBoundingClientRect().top - at, behavior: 'instant' });
      }}>{name}</button>)}
    </div>
  );
}

export function showLooks() {
  const box = document.createElement('div');
  document.body.append(box);
  createRoot(box).render(<Looks />);
}

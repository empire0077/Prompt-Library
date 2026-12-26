import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { keep, remember } from '../src/client';
import './looks.css';

/** Two ways to set the sections of the home page apart, to compare in the demo. The one that is not chosen goes away. */
const LOOKS = [['a', 'แบบ A'], ['b', 'แบบ B'], ['old', 'แบบเดิม']] as const;
const paint = (look: string) => { document.documentElement.dataset.look = look; };

function Looks() {
  const [look, setLook] = useState(() => remember('look', 'b'));
  useEffect(() => { paint(look); keep('look', look); }, [look]);
  return (
    <div className="looks" role="group" aria-label="แบบหน้าแรก">
      {LOOKS.map(([id, name]) => <button key={id} aria-pressed={look === id} onClick={() => {
        // Heights differ between the looks, so the section in view is brought back to where it was.
        const seen = [...document.querySelectorAll('.home > *')].find(e => e.getBoundingClientRect().bottom > 120);
        const at = seen?.getBoundingClientRect().top ?? 0;
        paint(id); setLook(id);
        if (seen) window.scrollBy({ top: seen.getBoundingClientRect().top - at, behavior: 'instant' });
      }}>{name}</button>)}
    </div>
  );
}

export function showLooks() {
  const box = document.createElement('div');
  document.body.append(box);
  createRoot(box).render(<Looks />);
}

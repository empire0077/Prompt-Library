import { User } from 'lucide-react';
import { useState } from 'react';

/** The picture of a Google account, or a plain figure when there is none or it does not load. The name always stands beside it. */
export function Avatar({ src }: { src: string | null }) {
  const [broken, setBroken] = useState('');
  return (
    <span className="avatar" aria-hidden="true">
      {src && src !== broken ? <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(src)} /> : <User size={20} />}
    </span>
  );
}

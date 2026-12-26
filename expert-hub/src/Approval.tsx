import { Check, Hourglass, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TYPE_NAMES } from '../shared/search';
import type { Item, Waiting } from '../shared/types';
import { call } from './client';
import { Risks } from './FileView';
import { dateTh, useHub } from './hub';

/** Shared, but not seen by others yet. */
export const held = (item: Item) => item.visibility === 'public' && item.approval !== 'ok';

/** For admins: decide about the version that is on the screen. */
export function Decide({ item, onDone }: { item: Item; onDone(): void }) {
  const hub = useHub();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState('');
  const no = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
  // The form had the keyboard, so give it back to the button that opened the form.
  useEffect(() => { if (!declining && cancelled.current) { cancelled.current = false; no.current?.focus(); } }, [declining]);
  const decide = async (approve: boolean) => {
    if (approve && !await hub.confirm({ title: `อนุมัติ "${item.title}"?`, note: 'ทุกคนจะเห็นรายการนี้ทันที ถอนการอนุมัติได้ภายหลังในหน้ารายการ', yes: 'อนุมัติ', no: 'ยกเลิก', mild: true })) return;
    if (await hub.act(() => call('POST', `items/${item.id}/approval`, { approve, note, version: item.version }), approve ? 'อนุมัติแล้ว ทุกคนเห็นรายการนี้แล้ว' : 'ไม่อนุมัติแล้ว เจ้าของจะเห็นเหตุผลของคุณ')) { setDeclining(false); setNote(''); onDone(); }
  };
  if (declining) {
    return (
      <form className="decline" onSubmit={e => { e.preventDefault(); decide(false); }}>
        <label htmlFor={`why-${item.id}`}>เหตุผลที่ไม่อนุมัติ เจ้าของรายการจะเห็นข้อความนี้</label>
        <textarea id={`why-${item.id}`} rows={2} maxLength={500} autoFocus value={note} onChange={e => setNote(e.target.value)} />
        <div className="row"><button className="btn main" disabled={!note.trim()}>ส่งผลไม่อนุมัติ</button><button type="button" className="btn" onClick={() => { cancelled.current = true; setDeclining(false); }}>ยกเลิก</button></div>
      </form>
    );
  }
  return (
    <div className="row">
      <button className="btn main" onClick={() => decide(true)}><Check size={18} aria-hidden="true" />อนุมัติ</button>
      {item.approval !== 'declined' && <button ref={no} className="btn" onClick={() => setDeclining(true)}><X size={18} aria-hidden="true" />ไม่อนุมัติ</button>}
    </div>
  );
}

/** Takes back an approval. The item goes to the waiting list again. */
export function Withdraw({ item, onDone }: { item: Item; onDone(): Promise<void> }) {
  const hub = useHub();
  const withdraw = async () => {
    if (!await hub.confirm({ title: `ถอนการอนุมัติ "${item.title}"?`, note: 'คนอื่นจะไม่เห็นรายการนี้ จนกว่าคุณจะอนุมัติอีกครั้ง', yes: 'ถอนการอนุมัติ', no: 'ยกเลิก' })) return;
    if (await hub.act(() => call('POST', `items/${item.id}/approval`, { undo: true, version: item.version }), 'ถอนการอนุมัติแล้ว รายการกลับไปรออนุมัติ')) { await onDone(); toTitle(); }
  };
  return <button className="btn" onClick={withdraw}><Undo2 size={18} aria-hidden="true" />ถอนการอนุมัติ</button>;
}
/** After a decision the button that was pressed is gone, so the keyboard goes on from the item's name. */
const toTitle = () => document.getElementById('item-title')?.focus();

/** At the top of an item that others cannot see yet. */
export function Held({ item, onDone }: { item: Item; onDone(): Promise<void> }) {
  const { me } = useHub().catalog;
  return (
    <section className="held" aria-label="สถานะการอนุมัติ">
      <p><Hourglass size={18} aria-hidden="true" /><b>{item.approval === 'declined' ? 'ไม่ผ่านการอนุมัติ' : 'รอผู้ดูแลอนุมัติ'}</b></p>
      <p>{item.approval === 'declined' ? `เหตุผล: ${item.approvalNote}` : 'ระบบเตือนบางจุดในรายการนี้ ดูได้ที่ "ผลตรวจโค้ดและคำสั่ง" ด้านล่าง ตอนนี้มีแค่เจ้าของกับผู้ดูแลที่เห็น'}</p>
      {item.approval === 'declined' && me?.id === item.ownerId && <p>แก้เนื้อหาแล้วบันทึก ระบบจะตรวจใหม่และส่งให้ผู้ดูแลอีกครั้งถ้ายังมีจุดที่เตือน</p>}
      {me?.role === 'admin' && <Decide item={item} onDone={async () => { await onDone(); toTitle(); }} />}
    </section>
  );
}

export function Approvals() {
  const { catalog } = useHub();
  const [list, setList] = useState<Waiting[] | null>(null);
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const next = useRef<number | 'top' | null>(null); // where the keyboard goes once the decided item has left the list
  useEffect(() => {
    if (next.current === null) return;
    (document.getElementById(`waiting-${next.current}`) ?? heading.current)?.focus();
    next.current = null;
  }, [list]);
  const decided = (id: number) => {
    const at = list?.findIndex(w => w.item.id === id) ?? -1;
    next.current = (list?.[at + 1] ?? list?.[at - 1])?.item.id ?? 'top';
    setList(now => now?.filter(w => w.item.id !== id) ?? null);
  };
  const admin = catalog.me?.role === 'admin';
  // Read again whenever the library changes, so a decision made elsewhere shows here too.
  useEffect(() => { if (admin) call<Waiting[]>('GET', 'approvals').then(setList, e => setError(e.message)); }, [admin, catalog]);
  if (!admin) return <div className="page empty"><h1>รออนุมัติ</h1><p>หน้านี้สำหรับผู้ดูแลระบบ</p></div>;
  return (
    <div className="page approvals">
      <h1 ref={heading} tabIndex={-1}>รออนุมัติ</h1>
      <p className="note">รายการที่ระบบเตือน คนอื่นจะยังไม่เห็นจนกว่าคุณจะอนุมัติ ถ้าเจ้าของแก้เนื้อหาหลังอนุมัติ ระบบจะตรวจใหม่</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!list ? !error && <p role="status">กำลังโหลด</p> : !list.length ? <p>ไม่มีรายการรออนุมัติ</p>
        : list.map(({ item, risks }) => (
          <article key={item.id}>
            <h2><a id={`waiting-${item.id}`} href={`#item-${item.id}`}>{item.title}</a></h2>
            <p className="note">{TYPE_NAMES[item.type]} โดย {item.ownerName} เวอร์ชัน {item.version} อัปเดต {dateTh(item.updatedAt)}</p>
            <Risks risks={risks} of={item.type} />
            <div className="row"><a className="btn" href={`#item-${item.id}`}>เปิดอ่านทั้งหมด</a><Decide key={item.version} item={item} onDone={() => decided(item.id)} /></div>
          </article>
        ))}
    </div>
  );
}

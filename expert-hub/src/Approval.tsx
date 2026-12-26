import { Check, Hourglass, X } from 'lucide-react';
import { useEffect, useState } from 'react';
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
  const decide = async (approve: boolean) => {
    if (await hub.act(() => call('POST', `items/${item.id}/approval`, { approve, note, version: item.version }), approve ? 'อนุมัติแล้ว ทุกคนเห็นรายการนี้แล้ว' : 'ไม่อนุมัติแล้ว เจ้าของจะเห็นเหตุผลของคุณ')) onDone();
  };
  if (declining) {
    return (
      <form className="decline" onSubmit={e => { e.preventDefault(); decide(false); }}>
        <label htmlFor={`why-${item.id}`}>เหตุผลที่ไม่อนุมัติ เจ้าของรายการจะเห็นข้อความนี้</label>
        <textarea id={`why-${item.id}`} rows={2} maxLength={500} autoFocus value={note} onChange={e => setNote(e.target.value)} />
        <div className="row"><button className="btn main" disabled={!note.trim()}>ส่งผลไม่อนุมัติ</button><button type="button" className="btn" onClick={() => setDeclining(false)}>ยกเลิก</button></div>
      </form>
    );
  }
  return (
    <div className="row">
      <button className="btn main" onClick={() => decide(true)}><Check size={18} aria-hidden="true" />อนุมัติ</button>
      {item.approval !== 'declined' && <button className="btn" onClick={() => setDeclining(true)}><X size={18} aria-hidden="true" />ไม่อนุมัติ</button>}
    </div>
  );
}

/** At the top of an item that others cannot see yet. */
export function Held({ item, onDone }: { item: Item; onDone(): void }) {
  const { me } = useHub().catalog;
  return (
    <section className="held" aria-label="สถานะการอนุมัติ">
      <p><Hourglass size={18} aria-hidden="true" /><b>{item.approval === 'declined' ? 'ไม่ผ่านการอนุมัติ' : 'รอผู้ดูแลอนุมัติ'}</b></p>
      <p>{item.approval === 'declined' ? `เหตุผล: ${item.approvalNote}` : 'ระบบเตือนบางจุดในรายการนี้ ดูได้ที่ "ผลตรวจโค้ดและคำสั่ง" ด้านล่าง ตอนนี้มีแค่เจ้าของกับผู้ดูแลที่เห็น'}</p>
      {item.approval === 'declined' && me?.id === item.ownerId && <p>แก้เนื้อหาแล้วบันทึก ระบบจะตรวจใหม่และส่งให้ผู้ดูแลอีกครั้งถ้ายังมีจุดที่เตือน</p>}
      {me?.role === 'admin' && <Decide item={item} onDone={onDone} />}
    </section>
  );
}

export function Approvals() {
  const { catalog } = useHub();
  const [list, setList] = useState<Waiting[] | null>(null);
  const [error, setError] = useState('');
  const admin = catalog.me?.role === 'admin';
  // Read again whenever the library changes, so a decision made elsewhere shows here too.
  useEffect(() => { if (admin) call<Waiting[]>('GET', 'approvals').then(setList, e => setError(e.message)); }, [admin, catalog]);
  if (!admin) return <div className="page empty"><h1>รออนุมัติ</h1><p>หน้านี้สำหรับผู้ดูแลระบบ</p></div>;
  return (
    <div className="page approvals">
      <h1>รออนุมัติ</h1>
      <p className="note">รายการที่ระบบเตือน คนอื่นจะยังไม่เห็นจนกว่าคุณจะอนุมัติ ถ้าเจ้าของแก้เนื้อหาหลังอนุมัติ ระบบจะตรวจใหม่</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!list ? !error && <p role="status">กำลังโหลด</p> : !list.length ? <p>ไม่มีรายการรออนุมัติ</p>
        : list.map(({ item, risks }) => (
          <article key={item.id}>
            <h2><a href={`#item-${item.id}`}>{item.title}</a></h2>
            <p className="note">{TYPE_NAMES[item.type]} โดย {item.ownerName} เวอร์ชัน {item.version} อัปเดต {dateTh(item.updatedAt)}</p>
            <Risks risks={risks} />
            <div className="row"><a className="btn" href={`#item-${item.id}`}>เปิดอ่านทั้งหมด</a><Decide key={item.version} item={item} onDone={() => {}} /></div>
          </article>
        ))}
    </div>
  );
}

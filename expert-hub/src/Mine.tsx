import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Insights as Data } from '../shared/types';
import { call } from './client';
import { useHub } from './hub';
import { held } from './Approval';
import { Avatar } from './Avatar';
import { Card, Grid, Rail } from './Rail';

function NeedMember({ title }: { title: string }) {
  const { askSignIn } = useHub();
  return <div className="page empty"><h1>{title}</h1><p>เข้าสู่ระบบเพื่อเก็บรายการโปรด สร้างคอลเลกชัน และดูสถิติของคุณ</p><button className="btn main" onClick={() => askSignIn('เข้าสู่ระบบเพื่อเปิดพื้นที่ของคุณ')}>เข้าสู่ระบบ</button></div>;
}

export function Mine() {
  const { catalog, byId, act, confirm, signOut } = useHub();
  const [name, setName] = useState('');
  if (!catalog.me) return <NeedMember title="พื้นที่ของฉัน" />;
  const me = catalog.me;
  const mine = catalog.items.filter(i => i.ownerId === me.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const favorites = catalog.favorites.map(id => byId.get(id)).filter(i => !!i);
  const waiting = catalog.items.filter(i => held(i) && i.approval === 'waiting').length;
  return (
    <div className="page">
      <h1>พื้นที่ของฉัน</h1>
      <div className="whoami"><Avatar src={me.avatar} /><p><b>{me.name}</b><small>เข้าสู่ระบบอยู่</small></p><button className="btn small" onClick={signOut}>ออกจากระบบ</button></div>
      {me.role === 'admin' && <p className="to-approve"><a className={`btn ${waiting ? 'main' : ''}`} href="#approvals">รายการรออนุมัติ ({waiting})</a></p>}
      {favorites.length > 0 ? <Rail title={`รายการโปรด (${favorites.length})`}>{favorites.map(i => <Card key={i.id} item={i} />)}</Rail>
        : <p className="note">ยังไม่มีรายการโปรด กดรูปหัวใจบนรายการที่ใช้บ่อย</p>}
      {catalog.collections.map(c => {
        const items = c.itemIds.map(id => byId.get(id)).filter(i => !!i);
        return (
          <Rail key={c.id} title={`${c.name} (${items.length})`} hint={
            <button className="icon" aria-label={`ลบ ${c.name}`} onClick={async () => {
              if (await confirm({ title: `ลบ "${c.name}"?`, note: 'รายการที่อยู่ข้างในจะไม่ถูกลบ', yes: 'ลบคอลเลกชัน' })) act(() => call('DELETE', `collections/${c.id}`), 'ลบคอลเลกชันแล้ว');
            }}><Trash2 size={17} /></button>}>
            {items.length ? items.map(i => <Card key={i.id} item={i} />) : <p className="note">ยังว่างอยู่ เปิดรายการที่ต้องการแล้วกด "เก็บเข้าคอลเลกชัน"</p>}
          </Rail>
        );
      })}
      <form className="row new" onSubmit={async e => { e.preventDefault(); if (await act(() => call('POST', 'collections', { name }), 'สร้างคอลเลกชันแล้ว')) setName(''); }}>
        <input id="collection-name" aria-label="ชื่อคอลเลกชัน" placeholder="ชื่อคอลเลกชันใหม่" value={name} onChange={e => setName(e.target.value)} />
        <button className="btn" disabled={!name.trim()}>สร้างคอลเลกชัน</button>
      </form>
      <h2 className="section">ผลงานของฉัน ({mine.length})</h2>
      {mine.length ? <Grid items={mine} /> : <div className="empty"><p>ยังไม่มีผลงาน แชร์ prompt หรือ skill ที่คุณใช้บ่อยให้คนอื่นใช้ต่อได้</p><a className="btn main" href="#create">สร้างชิ้นแรก</a></div>}
    </div>
  );
}

export function Insights() {
  const { catalog, byId } = useHub();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const signedIn = !!catalog.me;
  useEffect(() => { if (signedIn) call<Data>('GET', 'insights').then(setData, e => setError(e.message)); }, [signedIn]);
  if (!catalog.me) return <NeedMember title="สถิติการใช้งาน" />;
  if (!data) return <div className="page"><p role="status">{error || 'กำลังโหลดสถิติ'}</p></div>;

  const total = data.days.reduce((s, d) => s + d.uses, 0);
  const peak = Math.max(1, ...data.days.map(d => d.uses));
  const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
  const max = Math.max(1, ...data.top.map(t => t.uses));
  const mine = data.mine.filter(m => m.uses || m.views).sort((a, b) => b.uses - a.uses).slice(0, 10);
  return (
    <div className="page insights">
      <h1>สถิติการใช้งาน</h1>
      <section>
        <h2>ทุกคนใช้รวม {total.toLocaleString()} ครั้งใน 30 วัน</h2>
        {total > 0 ? <>
        <div className="bars" role="img" aria-label={`จำนวนครั้งที่ใช้ต่อวัน สูงสุด ${peak} ครั้ง`}>
          {data.days.map(d => <span key={d.day} title={`${day(d.day)}: ${d.uses} ครั้ง`}>{d.uses > 0 && <i style={{ height: `${(d.uses / peak) * 100}%` }} />}</span>)}
        </div>
        <p className="axis"><span>{day(data.days[0].day)}</span><span>สูงสุดวันละ {peak} ครั้ง</span><span>{day(data.days[29].day)}</span></p>
        </> : <p className="note">ยังไม่มีการใช้งานในช่วงนี้ กราฟจะขึ้นเมื่อมีคนกดคัดลอก</p>}
      </section>
      <section>
        <h2>ถูกนำไปใช้บ่อย (ยอดสะสม)</h2>
        {data.top.length ? <ol className="hbars">{data.top.map(t => <li key={t.id}><a href={`#item-${t.id}`}>{byId.get(t.id)?.title}</a><span><i style={{ width: `${(t.uses / max) * 100}%` }} /></span><b>{t.uses.toLocaleString()}</b></li>)}</ol> : <p className="note">ยังไม่มีการใช้งาน</p>}
      </section>
      <section>
        <h2>ของฉัน</h2>
        <p>ฉันใช้ Prompt Hub ไปแล้ว {data.myUses.toLocaleString()} ครั้ง</p>
        {mine.length > 0 && <table><thead><tr><th>ผลงานของฉัน</th><th>เปิดดู</th><th>นำไปใช้</th></tr></thead><tbody>{mine.map(m => <tr key={m.id}><td><a href={`#item-${m.id}`}>{byId.get(m.id)?.title}</a></td><td>{m.views}</td><td>{m.uses}</td></tr>)}</tbody></table>}
      </section>
      {catalog.me.role === 'admin' && (
        <section>
          <h2>ค้นหาแล้วไม่เจอ</h2>
          {data.misses.length ? <table><thead><tr><th>คำที่ค้นหา</th><th>ครั้ง</th></tr></thead><tbody>{data.misses.map(m => <tr key={m.query}><td>{m.query}</td><td>{m.count}</td></tr>)}</tbody></table>
            : <p className="note">ยังไม่มีคำค้นที่ไม่พบผลลัพธ์ เมื่อมีแล้วจะช่วยบอกว่าควรสร้างอะไรเพิ่ม</p>}
        </section>
      )}
    </div>
  );
}

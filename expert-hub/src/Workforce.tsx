import { useState } from 'react';
import { CATEGORIES } from '../shared/categories';
import type { ItemType } from '../shared/types';
import { useHub } from './hub';
import { Card, Grid, Rail } from './Rail';

const KINDS: { type: ItemType; name: string; about: string }[] = [
  { type: 'agent', name: 'Agent', about: 'ผู้ช่วยหนึ่งคน หนึ่งหน้าที่' },
  { type: 'workflow', name: 'Workflow', about: 'ลำดับงาน พร้อมจุดให้คนตรวจ' },
  { type: 'team', name: 'ทีม AI', about: 'หลายบทบาท ส่งงานต่อกัน' },
];

export default function Workforce() {
  const { catalog, byId } = useHub();
  const [kind, setKind] = useState<ItemType | ''>('');
  const [dept, setDept] = useState('');
  const all = catalog.items.filter(i => KINDS.some(k => k.type === i.type));
  const shown = all.filter(i => (!kind || i.type === kind) && (!dept || i.category === dept));
  const teams = catalog.collections.filter(c => c.kind === 'workforce');
  const depts = CATEGORIES.filter(c => all.some(i => i.category === c.slug));
  return (
    <div className="page">
      <h1>AI Workforce</h1>
      <p className="lead">เลือกผู้ช่วย ลำดับงาน หรือทีม AI ตามฝ่าย แล้วเพิ่มเข้าทีมของคุณ</p>
      {teams.map(t => {
        const members = t.itemIds.map(id => byId.get(id)).filter(i => !!i);
        return members.length > 0 && <Rail key={t.id} title={`${t.name} (${members.length})`}>{members.map(i => <Card key={i.id} item={i} />)}</Rail>;
      })}
      <div className="kinds" role="group" aria-label="รูปแบบ">
        {KINDS.map(k => (
          <button key={k.type} aria-pressed={kind === k.type} className={kind === k.type ? 'on' : ''} onClick={() => setKind(kind === k.type ? '' : k.type)}>
            <b>{k.name}</b><span>{k.about}</span><i>{all.filter(i => i.type === k.type).length}</i>
          </button>
        ))}
      </div>
      <div className="chips tags" role="group" aria-label="ฝ่าย">
        {depts.map(d => <button key={d.slug} className={`chip ${dept === d.slug ? 'on' : ''}`} aria-pressed={dept === d.slug} onClick={() => setDept(dept === d.slug ? '' : d.slug)}>{d.name}</button>)}
      </div>
      {shown.length ? <Grid items={shown} /> : <div className="empty"><h2>ฝ่ายนี้ยังไม่มีรูปแบบที่เลือก</h2><a className="btn main" href="#create">สร้างใหม่</a></div>}
    </div>
  );
}

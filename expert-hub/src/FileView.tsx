import { FileCode, FileText, Info, Play, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { sizeOf, sizeText } from '../shared/files';
import type { Flow } from '../shared/flow';
import type { ItemType, Risk, SkillFile } from '../shared/types';

const FEW = 8;
/** The first few of a long list, and a button for the rest. */
function useFew<T>(all: T[], what: string) {
  const [open, setOpen] = useState(false);
  return {
    shown: open ? all : all.slice(0, FEW),
    more: all.length > FEW && <button type="button" className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'แสดงน้อยลง' : `ดูทั้งหมด ${all.length} ${what}`}</button>,
  };
}

/** What an automation does, read from its file. */
export function FlowView({ flow }: { flow: Flow }) {
  const { shown, more } = useFew(flow.steps, 'ขั้นตอน');
  if (!flow.app) return <p className="note">อ่านขั้นตอนจากไฟล์นี้ไม่ได้ เพราะไม่ใช่ไฟล์จาก n8n หรือ Make แต่ยังคัดลอกและดาวน์โหลดได้ตามปกติ</p>;
  return (
    <div className="flow">
      <dl>
        <div><dt>โปรแกรม</dt><dd>{flow.app}</dd></div>
        <div><dt>ต้องเชื่อมเอง</dt><dd>{flow.services.length ? flow.services.join(', ') : 'ไม่พบบริการที่ต้องเชื่อมในไฟล์'}</dd></div>
      </dl>
      <ol>{shown.map((s, i) => (
        <li key={i}><b>{s.name}</b>
          <span>{[s.kind !== s.name && s.kind, s.off && 'ปิดอยู่'].filter(Boolean).join(', ')}</span>
          {s.start && <em><Play size={14} aria-hidden="true" />จุดเริ่ม</em>}{s.code && <em><FileCode size={14} aria-hidden="true" />รันโค้ด</em>}</li>
      ))}</ol>
      {more}
    </div>
  );
}

export function Files({ files, onRemove }: { files: SkillFile[]; onRemove?(path: string): void }) {
  const { shown, more } = useFew(files, 'ไฟล์');
  const scripts = files.filter(f => f.script).length;
  return (
    <div className="files">
      {scripts > 0 && <p className="warn"><TriangleAlert size={18} aria-hidden="true" />มีสคริปต์ {scripts} ไฟล์ ซึ่ง AI อาจสั่งรันในเครื่องของคุณ เปิดอ่านก่อนติดตั้ง</p>}
      <ul>{shown.map(f => (
        <li key={f.path}>{f.script ? <FileCode size={18} aria-hidden="true" /> : <FileText size={18} aria-hidden="true" />}<b>{f.path}</b>{f.script && <em>สคริปต์</em>}<span>{sizeText(f.size)}</span>
          {onRemove && <button type="button" className="link" aria-label={`เอา ${f.path} ออก`} onClick={() => onRemove(f.path)}>เอาออก</button>}</li>
      ))}</ul>
      <p className="note">รวม {files.length} ไฟล์ {sizeText(sizeOf(files))}</p>
      {more}
    </div>
  );
}

/** What the automatic check found. It must never read as a promise that a file is safe. */
export function Risks({ risks, of }: { risks: Risk[]; of: ItemType }) {
  const it = of === 'skill' || of === 'json' ? 'ไฟล์' : 'รายการ';
  const { shown, more } = useFew(risks, 'จุด');
  const strong = risks.filter(r => r.strong).length;
  return (
    <section className="risks" aria-label="ผลตรวจโค้ดและคำสั่ง">
      <h2>ผลตรวจโค้ดและคำสั่ง</h2>
      {strong > 0 ? <p className="warn strong"><TriangleAlert size={18} aria-hidden="true" />พบ {strong} จุดที่ควรอ่านให้แน่ใจก่อนใช้ อาจมีเหตุผลที่ดี แต่ก็เป็นวิธีที่คนใช้ซ่อนสิ่งอันตราย</p>
        : risks.length > 0 ? <p className="warn"><Info size={18} aria-hidden="true" />{it}นี้ทำสิ่งต่อไปนี้ได้ ซึ่งพบได้ในงานทั่วไป ดูว่าตรงกับที่คุณคาดไว้หรือไม่</p>
        : <p>ไม่พบรูปแบบอันตรายที่ระบบรู้จัก</p>}
      {risks.length > 0 && <ul>{shown.map((r, i) => <li key={i} className={r.strong ? 'strong' : ''}><b>{r.what}</b><span>{r.where}</span>{r.text && <code>{r.text}</code>}</li>)}</ul>}
      {more}
      <p className="note">ระบบตรวจจากรูปแบบที่รู้จักเท่านั้น จึงรับรองไม่ได้ว่า{it}นี้ปลอดภัย ใช้เฉพาะ{it}จากคนที่คุณเชื่อถือ</p>
    </section>
  );
}

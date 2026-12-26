import { Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fieldsOf, isCode, isSlotName, MAX_TAGS, placeholdersIn, timesIn } from '../shared/content';
import type { Content, ItemType, Usage, Variable } from '../shared/types';
import { MAIN_USAGE, usageFields } from '../shared/usage';
import { useHub } from './hub';

/** Tags as chips, with the ones that others in the same category use most. */
export function Tags({ tags, category, problem, onChange }: { tags: string[]; category: string; problem: string | null; onChange(tags: string[]): void }) {
  const { catalog } = useHub();
  const [typing, setTyping] = useState('');
  const add = (text: string) => { onChange([...new Set([...tags, ...text.split(',').map(t => t.trim()).filter(Boolean)])]); setTyping(''); };
  const common = useMemo(() => {
    const count = new Map<string, number>();
    for (const i of catalog.items) if (i.category === category) for (const t of i.tags) count.set(t, (count.get(t) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [catalog.items, category]);
  const offered = common.filter(t => !tags.some(x => x.toLowerCase() === t.toLowerCase())).slice(0, 5);
  return (
    <div>
      <label htmlFor="tags">แท็กย่อย</label>
      <div className="row add-tag">
        <input id="tags" value={typing} placeholder="พิมพ์แล้วกด Enter" maxLength={200} aria-invalid={!!problem || undefined} aria-describedby={problem ? 'tags-problem' : undefined}
          onChange={e => (e.target.value.includes(',') ? add(e.target.value) : setTyping(e.target.value))} onBlur={() => typing.trim() && add(typing)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (typing.trim()) add(typing); } }} />
        <button type="button" className="btn" disabled={!typing.trim()} onClick={() => add(typing)}>เพิ่มแท็ก</button>
      </div>
      {problem && <p className="error" id="tags-problem" role="alert">{problem}</p>}
      {tags.length > 0 && <ul className="chips chosen" aria-label="แท็กที่ใส่แล้ว">{tags.map(t => <li key={t}><button type="button" className="chip" aria-label={`เอาแท็ก ${t} ออก`} onClick={() => onChange(tags.filter(x => x !== t))}>{t}<X size={15} aria-hidden="true" /></button></li>)}</ul>}
      {offered.length > 0 && tags.length < MAX_TAGS && (
        <div className="offered"><small>แท็กที่ใช้บ่อยในหมวดนี้</small>
          <div className="chips">{offered.map(t => <button type="button" key={t} className="chip" aria-label={`เพิ่มแท็ก ${t}`} onClick={() => add(t)}><Plus size={15} aria-hidden="true" />{t}</button>)}</div></div>
      )}
    </div>
  );
}

interface CardProps {
  n: number;
  type: ItemType;
  variable: Variable;
  /** How often it stands in the text. */
  times: number;
  taken(name: string): boolean;
  /** New names in the text that this one may have been changed to there. */
  moved: string[];
  onMove(to: string): void;
  onRename(name: string): void;
  onChange(patch: Partial<Variable>): void;
  onInsert(): void;
  onRemove(): void;
}
function VariableCard({ n, type, variable: v, times, taken, moved, onMove, onRename, onChange, onInsert, onRemove }: CardProps) {
  const code = isCode(type);
  const [name, setName] = useState(v.name);
  const [problem, setProblem] = useState('');
  useEffect(() => { setName(v.name); setProblem(''); }, [v.name]);
  // The name changes in the text too, so it is only taken over once it is complete.
  const rename = () => {
    const next = code ? name : name.trim().replace(/^\{|\}$/g, '').trim();
    if (next === v.name) { setName(v.name); return setProblem(''); }
    if (!next.trim()) { setName(v.name); return setProblem(''); }
    if (taken(next)) return setProblem('มีชื่อนี้แล้ว ใช้ชื่ออื่น');
    if (!code && !isSlotName(next)) return setProblem('ใช้ตัวอักษรไทย อังกฤษ ตัวเลข หรือ _ โดยไม่ขึ้นต้นด้วยตัวเลข');
    setProblem(''); onRename(next);
  };
  const [wide] = useState(() => matchMedia('(min-width: 701px)').matches); // on phones a card shows the two things it cannot do without
  const field = (key: 'label' | 'placeholder', label: string, hint: string, max: number) => (
    <label htmlFor={`v${key}-${n}`}>{label}<input id={`v${key}-${n}`} maxLength={max} placeholder={hint} value={v[key] ?? ''} onChange={e => onChange({ [key]: e.target.value })} /></label>
  );
  const label = field('label', 'ป้ายที่ผู้ใช้เห็น', code ? 'เช่น รหัสตารางของคุณ' : 'เช่น เนื้อหาที่ต้องวิเคราะห์', 120);
  const more = field('placeholder', 'คำใบ้', code ? 'เช่น ดูได้จากลิงก์ของตาราง' : 'เช่น บันทึกสรุปงาน...', 600);
  const value = !code && <label htmlFor={`vvalue-${n}`}>ค่าเริ่มต้น<textarea id={`vvalue-${n}`} rows={1} maxLength={2000} placeholder="ใส่ถ้ามีค่าที่ใช้บ่อย ใส่ได้หลายบรรทัด" value={v.value ?? ''} onChange={e => onChange({ value: e.target.value })} /></label>;
  const must = <label className="check"><input type="checkbox" checked={!!v.required} onChange={e => onChange({ required: e.target.checked })} />จำเป็นต้องกรอก</label>;
  return (
    <li className="variable">
      <div className="row">
        <label htmlFor={`vname-${n}`}>{code ? 'ข้อความในไฟล์ที่ต้องเปลี่ยน' : 'ชื่อตัวแปร'}
          <input id={`vname-${n}`} className="code" maxLength={code ? 200 : 61} value={name} aria-invalid={!!problem || undefined} aria-describedby={`vstate-${n}`} placeholder={code ? 'เช่น YOUR_SHEET_ID' : undefined}
            onChange={e => setName(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); rename(); } }} /></label>
        <button type="button" className="icon" aria-label={`ลบตัวแปร ${v.name || n}`} onClick={onRemove}><Trash2 size={18} /></button>
      </div>
      <div id={`vstate-${n}`} className="state">
        {problem ? <p className="error" role="alert">{problem}</p>
          : code ? v.name && <p className={times ? 'note' : 'note missing'}>{times ? `พบ ${times} แห่งในไฟล์` : 'ไม่พบข้อความนี้ในไฟล์ คัดลอกจากไฟล์มาวางให้ตรงทุกตัวอักษร'}</p>
          : times ? wide && <p className="note">ในคำสั่งเขียนว่า <mark>{`{${v.name}}`}</mark></p>
          : moved.length ? <p className="note missing">เปลี่ยนชื่อจาก {v.name} เป็น {moved.length > 1 ? 'ชื่อไหน' : moved[0]} ใช่ไหม {moved.map(to => <button type="button" key={to} className="btn small" onClick={() => onMove(to)}>{moved.length > 1 ? `เป็น ${to}` : 'ใช่ ย้ายค่าที่ตั้งไว้มาด้วย'}</button>)}</p>
          : <p className="note missing">ยังไม่มีในคำสั่ง <button type="button" className="btn small" onClick={onInsert}>แทรก {`{${v.name}}`}</button></p>}
      </div>
      {wide ? <><div className="pair">{label}{more}</div>{value}{must}</>
        : <>{label}<details><summary>คำใบ้ {!code && 'ค่าเริ่มต้น '}และการบังคับกรอก</summary><div className="extra">{more}{value}{must}</div></details></>}
    </li>
  );
}

interface VariablesProps {
  type: ItemType;
  content: Content;
  /** Those the author has set up or added, without the ones that only stand in the text. */
  saved: Variable[];
  onSet(name: string, patch: Partial<Variable>): void;
  onRename(from: string, to: string): void;
  onAdd(name: string): void;
  onInsert(name: string): void;
  onRemove(name: string, times: number): void;
}
export function Variables({ type, content, saved, onSet, onRename, onAdd, onInsert, onRemove }: VariablesProps) {
  const code = isCode(type);
  const used = code ? [] : fieldsOf(type, content);
  const cards = [...used, ...content.variables.filter(v => !used.some(u => u.name === v.name))];
  const has = (name: string) => cards.some(c => c.name === name);
  const found = code ? placeholdersIn(content).filter(p => !has(p)).slice(0, 8) : [];
  const [fresh, setFresh] = useState(-1);
  useEffect(() => { if (fresh >= 0) { const box = document.getElementById(`vname-${fresh}`) as HTMLInputElement | null; box?.focus(); box?.select(); setFresh(-1); } }, [fresh]);
  // Which names stood next to each variable while it was last in the text: a name that came after it left may be its new one.
  const beside = useRef(new Map<string, string[]>());
  const names = used.map(u => u.name);
  useEffect(() => { for (const name of names) beside.current.set(name, names); }, [names.join('\n')]);
  const movedTo = (v: Variable) => {
    const around = beside.current.get(v.name);
    if (code || !around || names.includes(v.name) || !(v.label || v.help || v.placeholder || v.value || !v.required)) return [];
    return names.filter(name => !around.includes(name) && !saved.some(s => s.name === name)).slice(0, 3);
  };
  const move = (v: Variable, to: string) => { onSet(v.name, { name: to }); setFresh(names.indexOf(to)); };
  const add = () => {
    let n = 1;
    while (has(`ตัวแปร_${n}`)) n++;
    if (code && has('')) return setFresh(cards.findIndex(c => !c.name));
    onAdd(code ? '' : `ตัวแปร_${n}`);
    setFresh(cards.length);
  };
  return (
    <section className="variables" aria-labelledby="variables-title">
      <h2 id="variables-title">{code ? 'ค่าที่ผู้ใช้ต้องเปลี่ยน' : 'ตัวแปร'}</h2>
      <p className="note">{code
        ? 'ระบุข้อความในไฟล์ที่แต่ละคนใช้ไม่เหมือนกัน เช่น รหัสตารางหรืออีเมลผู้รับ ผู้ใช้กรอกค่าของตัวเองแล้วระบบแทนในไฟล์ให้ ไม่ต้องแก้โค้ด รหัสผ่านและ API key ให้ใส่ในโปรแกรมปลายทาง'
        : 'ใช้คำสั่งเดิมกับงานใหม่ได้โดยเปลี่ยนแค่ค่าเหล่านี้ พิมพ์ {ชื่อตัวแปร} ในคำสั่งแล้วจะขึ้นที่นี่เอง'}</p>
      {found.length > 0 && <div className="offered"><small>ข้อความในไฟล์ที่น่าจะต้องเปลี่ยน</small><div className="chips">{found.map(p => <button type="button" key={p} className="chip" onClick={() => { onAdd(p); setFresh(cards.length); }}><Plus size={15} aria-hidden="true" />{p}</button>)}</div></div>}
      {cards.length > 0 && <ol>{cards.map((v, i) => {
        const times = code ? timesIn(type, content, v.name) : Number(used.includes(v));
        return <VariableCard key={i} n={i} type={type} variable={v} times={times} taken={has} moved={movedTo(v)} onMove={to => move(v, to)} onRename={to => onRename(v.name, to)} onChange={patch => onSet(v.name, patch)} onInsert={() => onInsert(v.name)} onRemove={() => onRemove(v.name, times)} />;
      })}</ol>}
      {content.variables.length < 60 && <button type="button" id="add-variable" className="btn small" onClick={add}><Plus size={16} />{code ? 'เพิ่มค่าที่ต้องเปลี่ยน' : 'เพิ่มตัวแปร'}</button>}
    </section>
  );
}

/** What the next person needs to know. All of it is optional. */
export function UsageForm({ type, usage = {}, onChange }: { type: ItemType; usage?: Usage; onChange(usage: Usage): void }) {
  const all = usageFields(type);
  const box = ({ key, label, hint }: (typeof all)[number]) => (
    <label key={key} htmlFor={`u-${key}`}>{label}<textarea id={`u-${key}`} maxLength={2000} placeholder={hint} value={usage[key] ?? ''} onChange={e => onChange({ ...usage, [key]: e.target.value })} /></label>
  );
  const rest = all.slice(MAIN_USAGE);
  return (
    <section className="usage" aria-labelledby="usage-title">
      <h2 id="usage-title">ข้อมูลก่อนใช้งาน</h2>
      <p className="note">ช่วยให้คนอื่น หรือคุณในอนาคต ใช้ต่อได้โดยไม่ต้องอ่านโค้ด ใส่เท่าที่รู้</p>
      <div className="pair">{all.slice(0, MAIN_USAGE).map(box)}</div>
      <details open={rest.some(f => usage[f.key]) || undefined}><summary>เพิ่มเติม: รุ่นที่ทดสอบ ข้อจำกัด และสิทธิ์ใช้งาน</summary><div className="pair">{rest.map(box)}</div></details>
    </section>
  );
}

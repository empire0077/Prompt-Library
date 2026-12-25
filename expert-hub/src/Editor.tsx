import { Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { CATEGORIES, PLATFORMS } from '../shared/categories';
import { bracketsToSlots, emptyContent, fieldsOf, skillMeta } from '../shared/content';
import { generate, LIMITS, OUTPUTS, type Brief } from '../shared/generate';
import { TYPE_NAMES } from '../shared/search';
import { ITEM_TYPES, type Content, type ItemDetail, type ItemInput, type ItemType, type Role, type Step } from '../shared/types';
import { call } from './client';
import { TYPE_ICONS } from './Cover';
import { Quality } from './Detail';
import { go, useHub } from './hub';

const ABOUT: Record<ItemType, string> = {
  prompt: 'คำสั่งพร้อมช่องให้เติม ใช้ครั้งละงาน',
  skill: 'ไฟล์ SKILL.md ที่สอนให้ AI ทำงานหนึ่งเป็น',
  agent: 'บทบาทถาวร ตั้งเป็น GPT, Gem หรือ Project ได้',
  workflow: 'ลำดับงานหลายขั้น มีจุดให้คนตรวจ',
  team: 'หลายบทบาท ทำงานส่งต่อกัน',
};
const SKILL_TEMPLATE = '---\nname: ชื่อ-skill-ภาษาอังกฤษ\ndescription: ทำอะไร และ AI ควรใช้เมื่อไหร่\n---\n\n# ชื่องาน\n\n## ขั้นตอน\n1. \n2. \n\n## รูปแบบผลลัพธ์\n\n## ข้อห้าม\n- ';
const blankStep = (): Step => ({ title: '', by: 'ai', prompt: '', output: '' });
const blankRole = (): Role => ({ name: '', duty: '', prompt: '' });

const starter = (type: ItemType): ItemInput => ({
  type, title: '', summary: '', category: '', platforms: [], tags: [], visibility: 'private', sample: '', note: '',
  content: {
    ...emptyContent(),
    blocks: type === 'skill' ? [{ name: 'SKILL.md', text: SKILL_TEMPLATE }]
      : type === 'agent' ? [{ name: 'บทบาท', text: '' }, { name: 'วิธีทำงาน', text: '' }, { name: 'ข้อจำกัด', text: '' }]
      : type === 'prompt' ? [{ name: '', text: '' }] : [],
    steps: type === 'workflow' || type === 'team' ? [blankStep(), blankStep(), { ...blankStep(), by: 'human' }] : [],
    roles: type === 'team' ? [blankRole(), blankRole()] : [],
  },
});

export default function Editor({ id }: { id: number | null }) {
  const hub = useHub();
  const [draft, setDraft] = useState<ItemInput | null>(null);
  const [asking, setAsking] = useState(false);
  const [tags, setTags] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft(null); setError(''); setTags('');
    if (id === null) return;
    call<ItemDetail>('GET', `items/${id}`)
      .then(({ item, content, sample }) => { setDraft({ ...item, content, sample, note: '' }); setTags(item.tags.join(', ')); })
      .catch(e => setError(e.message));
  }, [id]);

  if (!hub.catalog.me) {
    return <div className="page empty"><h1>เข้าสู่ระบบเพื่อสร้างและแชร์</h1><p>ค้นหา ดู และคัดลอกได้โดยไม่ต้องเข้าสู่ระบบ ส่วนการสร้างต้องรู้ว่าใครเป็นเจ้าของผลงาน</p><button className="btn main" onClick={() => hub.askSignIn('เข้าสู่ระบบเพื่อสร้างผลงาน')}>เข้าสู่ระบบ</button></div>;
  }
  if (id !== null && !draft) return <div className="page"><p role="status">{error || 'กำลังเปิด'}</p></div>;

  if (!draft) {
    return (
      <div className="page">
        <h1>อยากแชร์อะไร</h1>
        <div className="choices">
          {ITEM_TYPES.map(t => {
            const Icon = TYPE_ICONS[t];
            return <button key={t} onClick={() => { setDraft(starter(t)); setAsking(t === 'prompt'); }}><Icon size={30} /><b>{TYPE_NAMES[t]}</b><span>{ABOUT[t]}</span></button>;
          })}
        </div>
      </div>
    );
  }

  const set = (patch: Partial<ItemInput>) => setDraft({ ...draft, ...patch });
  const setContent = (patch: Partial<Content>) => set({ content: { ...draft.content, ...patch } });
  const { blocks, steps, roles } = draft.content;
  const slots = fieldsOf(draft.type, draft.content);
  const setLabel = (name: string, label: string) =>
    setContent({ variables: [...draft.content.variables.filter(v => v.name !== name), { ...draft.content.variables.find(v => v.name === name), name, label }] });

  const save = async () => {
    setBusy(true); setError('');
    try {
      const body = { ...draft, tags: tags.split(',').map(t => t.trim()).filter(Boolean) };
      const saved = await call<{ id: number }>(id === null ? 'POST' : 'PUT', id === null ? 'items' : `items/${id}`, body);
      await hub.reload();
      hub.say('บันทึกแล้ว');
      go('mine'); // closing the details then leads here, not back to a form that is already saved
      go(`item-${saved.id}`);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const upload = async (file?: File) => {
    if (!file) return;
    const text = await file.text();
    const meta = skillMeta(text);
    set({ title: draft.title || meta.name, summary: draft.summary || meta.description, content: { ...draft.content, blocks: [{ name: 'SKILL.md', text }] } });
  };

  return (
    <div className="page editor">
      <h1>{id === null ? `สร้าง ${TYPE_NAMES[draft.type]}` : `แก้ไข ${draft.title}`}</h1>
      {asking ? (
        <Interview onSkip={() => setAsking(false)} onDone={b => { set({ title: draft.title || b.task, content: { ...emptyContent(), blocks: generate(b) } }); setAsking(false); }} />
      ) : (
        <form onSubmit={e => { e.preventDefault(); save(); }}>
          <div className="main-col">
            {draft.type === 'prompt' && id === null && <button type="button" className="btn small" onClick={() => setAsking(true)}>ให้ช่วยสร้างจากคำถาม 5 ข้อ</button>}
            {draft.type === 'skill' && (
              <label className="btn small file"><Upload size={16} />เปิดไฟล์ SKILL.md<input type="file" accept=".md,.txt" onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
            )}

            {roles.length > 0 && <h2>บทบาท</h2>}
            {roles.map((r, i) => {
              const edit = (p: Partial<Role>) => setContent({ roles: roles.map((x, n) => (n === i ? { ...x, ...p } : x)) });
              return (
                <fieldset key={i}><legend>บทบาทที่ {i + 1}</legend>
                  <div className="row"><input id={`role-${i}`} aria-label="ชื่อบทบาท" placeholder="ชื่อบทบาท" value={r.name} onChange={e => edit({ name: e.target.value })} />
                    <input id={`duty-${i}`} aria-label="หน้าที่" placeholder="หน้าที่" value={r.duty} onChange={e => edit({ duty: e.target.value })} />
                    <Remove onClick={() => setContent({ roles: roles.filter((_, n) => n !== i) })} disabled={roles.length < 2} /></div>
                  <textarea id={`rprompt-${i}`} rows={3} aria-label="คำสั่งของบทบาทนี้" placeholder="คำสั่งของบทบาทนี้" value={r.prompt} onChange={e => edit({ prompt: e.target.value })} />
                </fieldset>
              );
            })}
            {draft.type === 'team' && <Add onClick={() => setContent({ roles: [...roles, blankRole()] })}>เพิ่มบทบาท</Add>}

            {steps.length > 0 && <h2>ลำดับงาน</h2>}
            {steps.map((s, i) => {
              const edit = (p: Partial<Step>) => setContent({ steps: steps.map((x, n) => (n === i ? { ...x, ...p } : x)) });
              return (
                <fieldset key={i}><legend>ขั้นที่ {i + 1}</legend>
                  <div className="row"><input id={`step-${i}`} aria-label="ชื่อขั้นตอน" placeholder="ชื่อขั้นตอน" value={s.title} onChange={e => edit({ title: e.target.value })} />
                    <select id={`by-${i}`} aria-label="ใครทำ" value={s.by} onChange={e => edit({ by: e.target.value as Step['by'] })}><option value="ai">AI ทำ</option><option value="human">คนตรวจ</option></select>
                    <Remove onClick={() => setContent({ steps: steps.filter((_, n) => n !== i) })} disabled={steps.length < 2} /></div>
                  <textarea id={`sprompt-${i}`} rows={2} aria-label="คำสั่งหรือสิ่งที่ต้องทำ" placeholder="คำสั่งหรือสิ่งที่ต้องทำ" value={s.prompt} onChange={e => edit({ prompt: e.target.value })} />
                  <input id={`out-${i}`} aria-label="ผลลัพธ์ของขั้นนี้" placeholder="ผลลัพธ์ของขั้นนี้" value={s.output} onChange={e => edit({ output: e.target.value })} />
                </fieldset>
              );
            })}
            {(draft.type === 'workflow' || draft.type === 'team') && <Add onClick={() => setContent({ steps: [...steps, blankStep()] })}>เพิ่มขั้นตอน</Add>}

            {blocks.map((b, i) => {
              const edit = (p: { name?: string; text?: string }) => setContent({ blocks: blocks.map((x, n) => (n === i ? { ...x, ...p } : x)) });
              return (
                <fieldset key={i}><legend>{draft.type === 'skill' ? 'ไฟล์ SKILL.md' : blocks.length > 1 ? `ส่วนที่ ${i + 1}` : 'เนื้อหา'}</legend>
                  {blocks.length > 1 && <div className="row"><input id={`bname-${i}`} aria-label="ชื่อส่วน" placeholder="ชื่อส่วน" value={b.name} onChange={e => edit({ name: e.target.value })} />
                    <Remove onClick={() => setContent({ blocks: blocks.filter((_, n) => n !== i) })} /></div>}
                  <textarea id={`btext-${i}`} className={draft.type === 'skill' ? 'code' : ''} rows={draft.type === 'skill' ? 20 : blocks.length > 1 ? 4 : 12} aria-label="เนื้อหา"
                    placeholder="ใส่ {ชื่อข้อมูล} ตรงที่อยากให้ผู้ใช้เติมเอง" value={b.text} onChange={e => edit({ text: e.target.value })} />
                </fieldset>
              );
            })}
            {(draft.type === 'prompt' || draft.type === 'agent') && (
              <div className="row">
                <Add onClick={() => setContent({ blocks: [...blocks, { name: '', text: '' }] })}>เพิ่มส่วน</Add>
                {blocks.some(b => bracketsToSlots(b.text) !== b.text) && <button type="button" className="btn small" onClick={() => setContent({ blocks: blocks.map(b => ({ ...b, text: bracketsToSlots(b.text) })) })}>เปลี่ยน [วงเล็บ] เป็นช่องให้เติม</button>}
              </div>
            )}
            {slots.length > 0 && (
              <fieldset><legend>ช่องที่ผู้ใช้ต้องเติม</legend>
                {slots.map((v, i) => <label key={v.name} htmlFor={`label-${i}`} className="slot"><mark>{v.name}</mark><input id={`label-${i}`} placeholder="ชื่อที่ผู้ใช้เห็น (ไม่บังคับ)" value={v.label ?? ''} onChange={e => setLabel(v.name, e.target.value)} /></label>)}
              </fieldset>
            )}
            <label htmlFor="sample">ตัวอย่างผลลัพธ์<small>ให้คนอื่นเห็นก่อนใช้งาน ลบข้อมูลจริงหรือความลับออกก่อน</small>
              <textarea id="sample" rows={5} value={draft.sample} onChange={e => set({ sample: e.target.value })} /></label>
          </div>

          <aside>
            <label htmlFor="title">ชื่อ<input id="title" required maxLength={200} value={draft.title} onChange={e => set({ title: e.target.value })} /></label>
            <label htmlFor="summary">ช่วยทำอะไร<textarea id="summary" rows={3} maxLength={1000} value={draft.summary} onChange={e => set({ summary: e.target.value })} /></label>
            <label htmlFor="category">หมวดหมู่<select id="category" required value={draft.category} onChange={e => set({ category: e.target.value })}>
              <option value="">เลือกหมวดหมู่</option>{CATEGORIES.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
            <label htmlFor="tags">แท็ก<small>คั่นด้วยจุลภาค</small><input id="tags" value={tags} onChange={e => setTags(e.target.value)} /></label>
            <div role="group" aria-label="ใช้กับ AI">
              <span className="label">ใช้กับ AI</span>
              <div className="chips">{PLATFORMS.map(p => {
                const on = draft.platforms.includes(p.id);
                return <button type="button" key={p.id} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set({ platforms: on ? draft.platforms.filter(x => x !== p.id) : [...draft.platforms, p.id] })}>{p.name}</button>;
              })}</div>
            </div>
            <div role="radiogroup" aria-label="ใครเห็นได้">
              <span className="label">ใครเห็นได้</span>
              <label className="check"><input type="radio" name="vis" checked={draft.visibility === 'private'} onChange={() => set({ visibility: 'private' })} />เฉพาะฉัน</label>
              <label className="check"><input type="radio" name="vis" checked={draft.visibility === 'public'} onChange={() => set({ visibility: 'public' })} />แชร์ให้ทุกคน รวมถึงคนที่ไม่ได้เข้าสู่ระบบ</label>
            </div>
            {id !== null && <label htmlFor="note">แก้อะไรในครั้งนี้<input id="note" maxLength={200} value={draft.note} onChange={e => set({ note: e.target.value })} /></label>}
            <Quality type={draft.type} content={draft.content} sample={draft.sample} />
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn main" disabled={busy}>{busy ? 'กำลังบันทึก' : 'บันทึก'}</button>
          </aside>
        </form>
      )}
    </div>
  );
}

const Add = ({ onClick, children }: { onClick(): void; children: ReactNode }) => <button type="button" className="btn small" onClick={onClick}><Plus size={16} />{children}</button>;
const Remove = ({ onClick, disabled }: { onClick(): void; disabled?: boolean }) => <button type="button" className="icon" aria-label="ลบส่วนนี้" disabled={disabled} onClick={onClick}><Trash2 size={18} /></button>;

function Interview({ onDone, onSkip }: { onDone(b: Brief): void; onSkip(): void }) {
  const [b, setB] = useState<Brief>({ task: '', role: '', audience: '', source: '', output: '', limits: [LIMITS[0]] });
  const field = (key: 'task' | 'role' | 'audience' | 'source', label: string, hint: string) => (
    <label htmlFor={`q-${key}`}>{label}<input id={`q-${key}`} placeholder={hint} value={b[key]} onChange={e => setB({ ...b, [key]: e.target.value })} /></label>
  );
  return (
    <form className="interview" onSubmit={e => { e.preventDefault(); onDone(b); }}>
      <p className="lead">ตอบเท่าที่รู้ ข้อที่เว้นไว้จะกลายเป็นช่องให้เติมตอนใช้งาน</p>
      {field('task', 'อยากให้ AI ทำอะไร', 'เช่น สรุปยอดขายรายเดือนและหาสาเหตุที่ยอดตก')}
      {field('role', 'อยากให้ AI เป็นใคร', 'เช่น นักวิเคราะห์การขาย')}
      {field('audience', 'ใครจะอ่านผลงานนี้', 'เช่น ผู้จัดการฝ่ายขาย')}
      {field('source', 'ใช้ข้อมูลอะไร', 'เช่น ตารางยอดขายจาก Excel')}
      <div><span className="label">อยากได้ผลลัพธ์แบบไหน</span>
        <div className="chips">{OUTPUTS.map(o => <button type="button" key={o} className={`chip ${b.output === o ? 'on' : ''}`} aria-pressed={b.output === o} onClick={() => setB({ ...b, output: b.output === o ? '' : o })}>{o}</button>)}</div></div>
      <div><span className="label">เงื่อนไขเพิ่มเติม</span>
        <div className="chips">{LIMITS.map(l => {
          const on = b.limits.includes(l);
          return <button type="button" key={l} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setB({ ...b, limits: on ? b.limits.filter(x => x !== l) : [...b.limits, l] })}>{l}</button>;
        })}</div></div>
      <div className="row"><button className="btn main" disabled={!b.task.trim()}>สร้าง prompt</button><button type="button" className="btn" onClick={onSkip}>เขียนหรือวางเอง</button></div>
    </form>
  );
}

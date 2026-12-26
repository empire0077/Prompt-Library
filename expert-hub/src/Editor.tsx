import { Plus, Trash2, Upload } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CATEGORIES, PLATFORMS } from '../shared/categories';
import { bracketsToSlots, declared, emptyContent, fieldsOf, isCode, joined, oddSlots, renameField, SAMPLE, skillExtras, skillMeta, skillProblem, tagProblem, unnamed } from '../shared/content';
import { MAX_FILES, MAX_FILES_BYTES, MAX_JSON_TEXT, MAX_SKILL_TEXT, sizeText } from '../shared/files';
import { readFlow, readJson } from '../shared/flow';
import { generate, LIMITS, OUTPUTS, type Brief } from '../shared/generate';
import { risksIn } from '../shared/risks';
import { BLANK, secretsInJson, secretsInText, withoutSecrets, type Finding } from '../shared/secrets';
import { TYPE_ABOUT, TYPE_NAMES } from '../shared/search';
import { ITEM_TYPES, type Approval, type Block, type Content, type ItemDetail, type ItemInput, type ItemType, type Role, type Step, type Variable } from '../shared/types';
import { call, forget, getClient, keep, remember } from './client';
import { TYPE_ICONS } from './Cover';
import { Quality } from './Detail';
import { Tags, UsageForm, Variables } from './EditorParts';
import { Files, FlowView, Risks } from './FileView';
import { go, useHub } from './hub';
import { openSkill } from './zip';

const SKILL_TEMPLATE = '---\nname: ชื่อ-skill-ภาษาอังกฤษ\ndescription: ทำอะไร และ AI ควรใช้เมื่อไหร่\n---\n\n# ชื่องาน\n\n## ขั้นตอน\n1. \n2. \n\n## รูปแบบผลลัพธ์\n\n## ข้อห้าม\n- ';
/** Keys, passwords and personal data that the text of a skill or a workflow still holds. */
function secretsOf(type: ItemType, text: string): Finding[] {
  if (type === 'skill') return secretsInText(text);
  if (type !== 'json') return [];
  const read = readJson(text);
  return 'value' in read ? secretsInJson(read.value) : [];
}
const blankStep = (): Step => ({ title: '', by: 'ai', prompt: '', output: '' });
const blankRole = (): Role => ({ name: '', duty: '', prompt: '' });

const starter = (type: ItemType): ItemInput => ({
  type, title: '', summary: '', category: '', platforms: [], tags: [], visibility: 'private', sample: '', note: '',
  content: {
    ...emptyContent(),
    blocks: type === 'skill' ? [{ name: 'SKILL.md', text: SKILL_TEMPLATE }]
      : type === 'agent' ? [{ name: 'บทบาท', text: '' }, { name: 'วิธีทำงาน', text: '' }, { name: 'ข้อจำกัด', text: '' }]
      : type === 'json' ? [{ name: 'JSON', text: '' }]
      : type === 'prompt' ? [{ name: '', text: `กรุณาวิเคราะห์ข้อความ: {${SAMPLE.name}}` }] : [],
    variables: type === 'prompt' ? [SAMPLE] : [],
    steps: type === 'workflow' || type === 'team' ? [blankStep(), blankStep(), { ...blankStep(), by: 'human' }] : [],
    roles: type === 'team' ? [blankRole(), blankRole()] : [],
  },
});

/** A prompt is written in one box. Older ones were saved in parts. */
const inOneBox = <T extends { draft: ItemInput }>(work: T): T => (work.draft.type !== 'prompt' ? work
  : { ...work, draft: { ...work.draft, content: { ...work.draft.content, blocks: joined(work.draft.content.blocks) } } });
/** Moves the keyboard on once the page has changed, for when the button that was pressed is gone. */
const focusOn = (id: string, at?: number) => setTimeout(() => {
  const box = document.getElementById(id);
  box?.focus();
  if (at !== undefined && box instanceof HTMLTextAreaElement) box.setSelectionRange(at, at);
});

const blankBrief = (): Brief => ({ task: '', role: '', audience: '', source: '', output: '', limits: [LIMITS[0]] });
/** Unsaved work, kept in this browser until it is saved or thrown away. */
interface Work { draft: ItemInput; tags: string; brief: Brief; asking: boolean; version: number }
const textOf = ({ draft, tags, brief }: Pick<Work, 'draft' | 'tags' | 'brief'>) => JSON.stringify([draft, tags, brief]);

export default function Editor({ id }: { id: number | null }) {
  const hub = useHub();
  const [draft, setDraft] = useState<ItemInput | null>(null);
  const [asking, setAsking] = useState(false);
  const [tags, setTags] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [brief, setBrief] = useState(blankBrief);
  const [problem, setProblem] = useState<ReturnType<typeof unnamed>>(null);
  const [resumed, setResumed] = useState(false);
  const [older, setOlder] = useState<Work | null>(null); // work that began from a version that has since been replaced
  const [badFile, setBadFile] = useState('');
  const [opened, setOpened] = useState('');
  const [kept, setKept] = useState(true);
  const spot = useRef<{ id: string; at: number } | null>(null); // where the person was last writing
  const start = useRef<Work | null>(null); // the form before anything was typed
  const me = hub.catalog.me?.id;
  const key = `draft-${me}-${id ?? 'new'}`;
  const open = (work: Work) => { setDraft(work.draft); setTags(work.tags); setBrief(work.brief); setAsking(work.asking); };

  useEffect(() => {
    setDraft(null); setError(''); setTags(''); setBrief(blankBrief()); setAsking(false); setResumed(false); setOlder(null); setBadFile(''); setOpened('');
    if (!me) return;
    const draftKept = remember<Work | null>(key, null);
    const work = draftKept && inOneBox(draftKept);
    if (id === null) {
      if (work) { start.current = { ...work, draft: starter(work.draft.type), tags: '', brief: blankBrief() }; open(work); setResumed(true); }
      return;
    }
    call<ItemDetail>('GET', `items/${id}`)
      .then(({ item, content, sample }) => {
        start.current = inOneBox({ draft: { ...item, content, sample, note: '' }, tags: item.tags.join(', '), brief: blankBrief(), asking: false, version: item.version });
        const current = work?.version === item.version;
        open(work && current ? work : start.current);
        setResumed(!!work && current);
        setOlder(work && !current ? work : null);
      })
      .catch(e => setError(e.message));
  }, [id, me]);
  useEffect(() => {
    if (!draft || !start.current) return;
    if (textOf({ draft, tags, brief }) !== textOf(start.current)) setKept(keep(key, { draft, tags, brief, asking, version: start.current.version }));
    else if (!older) forget(key);
  }, [draft, tags, brief, asking]);

  if (!hub.catalog.me) {
    return <div className="page empty"><h1>เข้าสู่ระบบก่อนสร้างผลงาน</h1><p>การสร้างต้องรู้ว่าใครเป็นเจ้าของผลงาน เข้าสู่ระบบแล้วจะกลับมาที่หน้านี้ ส่วนการค้นหา ดู และคัดลอกใช้ได้โดยไม่ต้องเข้าสู่ระบบ</p><button className="btn main" onClick={() => getClient().signIn()}>{getClient().demo ? 'ทดลองเป็นสมาชิก' : 'เข้าสู่ระบบด้วย Google'}</button></div>;
  }
  if (id !== null && !draft) return <div className="page"><p role="status">{error || 'กำลังเปิด'}</p></div>;

  if (!draft) {
    return (
      <div className="page">
        <h1>อยากแชร์อะไร</h1>
        <div className="choices">
          {ITEM_TYPES.map(t => {
            const Icon = TYPE_ICONS[t];
            return <button key={t} onClick={() => { start.current = { draft: starter(t), tags: '', brief: blankBrief(), asking: false, version: 0 }; open(start.current); }}><Icon size={30} /><b>{TYPE_NAMES[t]}</b><span>{TYPE_ABOUT[t]}</span></button>;
          })}
        </div>
      </div>
    );
  }

  const set = (patch: Partial<ItemInput>) => { setDraft({ ...draft, ...patch }); setProblem(null); setError(''); setBadFile(''); };
  const startOver = async () => {
    if (!await hub.confirm({ title: 'ทิ้งร่างนี้?', note: 'สิ่งที่พิมพ์ไว้และยังไม่ได้บันทึกจะหายไป', yes: 'ทิ้งร่าง' })) return;
    forget(key); setResumed(false); setProblem(null); setError(''); setBadFile(''); setOpened('');
    if (id === null) { start.current = null; setDraft(null); } else open(start.current!);
  };
  /** Before new content takes the place of what the person wrote. */
  const mayReplace = async () => {
    const written = draft.content.blocks.some((b, i) => b.text.trim() && b.text !== starter(draft.type).content.blocks[i]?.text);
    return !written || hub.confirm({ title: 'เขียนทับเนื้อหาเดิม?', note: 'เนื้อหาที่เขียนไว้ในฟอร์มจะถูกแทนที่', yes: 'เขียนทับ' });
  };
  const setContent = (patch: Partial<Content>) => set({ content: { ...draft.content, ...patch } });
  const { blocks, steps, roles } = draft.content;
  const before = start.current?.draft.content;
  const loose = id !== null && before ? fieldsOf(draft.type, before).filter(f => !before.variables.includes(f)).map(f => f.name) : [];
  const whole = declared(draft.type, draft.content, loose);
  const setVariable = (name: string, patch: Partial<Variable>) => {
    const all = draft.content.variables;
    setContent({ variables: all.some(v => v.name === name) ? all.map(v => (v.name === name ? { ...v, ...patch } : v)) : [...all, { ...whole.variables.find(v => v.name === name), name, ...patch }] });
  };
  const removeVariable = async (name: string, times: number) => {
    const code = isCode(draft.type);
    if (times && !code && !await hub.confirm({ title: `ลบตัวแปร ${name}?`, note: `{${name}} ในคำสั่งจะกลายเป็นคำธรรมดา`, yes: 'ลบตัวแปร', mild: true })) return;
    set({ content: code ? { ...draft.content, variables: draft.content.variables.filter(v => v.name !== name) } : renameField(draft.content, name, null) });
    focusOn('add-variable');
  };
  /** What has text in it is not thrown away at a touch. */
  const drop = async (what: string, texts: string[], next: string, remove: () => void) => {
    if (texts.some(t => t.trim()) && !await hub.confirm({ title: `ลบ${what}?`, note: 'ข้อความในส่วนนี้จะหายไป', yes: 'ลบ' })) return;
    remove();
    focusOn(next);
  };
  /** Puts a blank where the person was last writing, or at the end of the last part. */
  const insert = (name: string) => {
    const [, list, n] = /^(btext|sprompt|rprompt)-(\d+)$/.exec(spot.current?.id ?? '') ?? [];
    const put = (text: string, at = text.length) => `${text.slice(0, at)}{${name}}${text.slice(at)}`;
    const on = <T,>(all: T[], key: keyof T, i: number, at?: number) => all.map((x, k) => (k === i ? { ...x, [key]: put(String(x[key] ?? ''), at) } : x));
    const at = spot.current?.at;
    const goBack = (box: string, text: string, from = text.length) => focusOn(box, from + name.length + 2);
    if (list === 'btext' && blocks[+n]) goBack(`btext-${n}`, blocks[+n].text, at);
    else if (list === 'sprompt' && steps[+n]) goBack(`sprompt-${n}`, steps[+n].prompt, at);
    else if (list === 'rprompt' && roles[+n]) goBack(`rprompt-${n}`, roles[+n].prompt, at);
    else if (blocks.length) goBack(`btext-${blocks.length - 1}`, blocks.at(-1)!.text);
    else goBack('sprompt-0', steps[0]?.prompt ?? '');
    if (list === 'btext' && blocks[+n]) return setContent({ blocks: on(blocks, 'text', +n, at) });
    if (list === 'sprompt' && steps[+n]) return setContent({ steps: on(steps, 'prompt', +n, at) });
    if (list === 'rprompt' && roles[+n]) return setContent({ roles: on(roles, 'prompt', +n, at) });
    setContent(blocks.length ? { blocks: on(blocks, 'text', blocks.length - 1) } : { steps: on(steps, 'prompt', 0) });
  };

  const tagList = tags.split(',').map(t => t.trim()).filter(Boolean);
  const badTags = tagProblem(tagList);
  const save = async () => {
    const found = unnamed(draft.content);
    setProblem(found);
    if (found) return document.getElementById(found.field)?.focus();
    if (badTags) return document.getElementById('tags')?.focus();
    const badName = document.querySelector<HTMLInputElement>('.variable input[aria-invalid]');
    if (badName) { setError('ยังมีชื่อตัวแปรที่ใช้ไม่ได้ แก้ก่อนบันทึก'); return badName.focus(); }
    const text = blocks[0]?.text ?? '';
    if (draft.type === 'json') {
      const read = readJson(text);
      if ('problem' in read) { setError(read.problem); return document.getElementById('btext-0')?.focus(); }
    }
    const lost = isCode(draft.type) && draft.content.variables.some(v => !v.name.trim() && (v.label || v.placeholder));
    if (lost) { setError('มีค่าที่ต้องเปลี่ยนที่ยังไม่ได้ระบุข้อความในไฟล์'); return document.getElementById(`vname-${draft.content.variables.findIndex(v => !v.name.trim())}`)?.focus(); }
    const secrets = secretsOf(draft.type, text);
    if (secrets.length && !await hub.confirm({
      title: `ยังมีข้อมูลที่อาจเป็นความลับ ${secrets.length} จุด`,
      note: draft.visibility === 'public' ? 'ทุกคนที่เปิดรายการนี้จะเห็นข้อมูลเหล่านี้' : 'ตอนนี้มีแค่คุณกับผู้ดูแลระบบที่เห็น แต่ถ้าแชร์ภายหลัง ทุกคนจะเห็นด้วย',
      yes: 'บันทึกทั้งที่ยังมี', no: 'กลับไปแก้',
    })) return document.getElementById('secrets')?.focus();
    setBusy(true); setError('');
    try {
      const body = { ...draft, content: whole, tags: tagList };
      const saved = await call<{ id: number; approval: Approval }>(id === null ? 'POST' : 'PUT', id === null ? 'items' : `items/${id}`, body);
      forget(key);
      await hub.reload();
      hub.say(saved.approval !== 'ok' && draft.visibility === 'public' ? 'บันทึกแล้ว รอผู้ดูแลอนุมัติก่อน คนอื่นถึงจะเห็น' : 'บันทึกแล้ว');
      go('mine'); // closing the details then leads here, not back to a form that is already saved
      go(`item-${saved.id}`);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const upload = async (file?: File) => {
    if (!file) return;
    setBadFile(''); setOpened('');
    const isJson = draft.type === 'json';
    const isZip = !isJson && /\.(zip|skill)$/i.test(file.name);
    if (!isJson && !isZip && !/\.(md|markdown|txt)$/i.test(file.name)) return setBadFile('เปิดไฟล์นี้ไม่ได้ ใช้ได้เฉพาะ .md, .txt, .zip และ .skill');
    // A packed file holds more than its own size, and what is inside is measured before it is unpacked.
    const most = isJson ? MAX_JSON_TEXT * 3 : isZip ? MAX_FILES_BYTES * 2 : MAX_SKILL_TEXT * 3;
    try {
      if (file.size > most) throw new Error(`ไฟล์นี้ใหญ่เกินไป (${sizeText(file.size)})`);
      const { text, files, left } = isZip ? openSkill(new Uint8Array(await file.arrayBuffer())) : { text: await file.text(), files: [], left: 0 };
      if (text.length > (isJson ? MAX_JSON_TEXT : MAX_SKILL_TEXT)) throw new Error(`เนื้อหายาวเกิน ${(isJson ? MAX_JSON_TEXT : MAX_SKILL_TEXT).toLocaleString()} ตัวอักษร`);
      if (/[\0\ufffd]/.test(text)) throw new Error('อ่านข้อความในไฟล์นี้ไม่ได้ เปิดไฟล์แล้วบันทึกใหม่เป็นข้อความธรรมดาแบบ UTF-8');
      const read = isJson ? readJson(text) : null;
      if (read && 'problem' in read) throw new Error(read.problem);
      if (!await mayReplace()) return;
      const { files: _, ...content } = draft.content;
      if (read) {
        const flow = readFlow(read.value);
        set({ title: draft.title || flow.name || file.name.replace(/\.json$/i, ''), content: { ...content, blocks: [{ name: 'JSON', text }] } });
        if (!tags.trim() && flow.app) setTags(flow.app);
      } else {
        const meta = skillMeta(text);
        const { requires, license } = skillExtras(text);
        const usage = { ...(requires && { requires }), ...(license && { license }), ...content.usage };
        set({ title: draft.title || meta.name, summary: draft.summary || meta.description, content: { ...content, ...(Object.keys(usage).length && { usage }), blocks: [{ name: 'SKILL.md', text }], ...(files.length && { files }) } });
      }
      setOpened(`เปิด ${file.name} แล้ว ยังไม่ได้บันทึก${left ? ` ข้าม ${left} ไฟล์ที่อยู่นอกโฟลเดอร์ของ skill หรือใช้ชื่อไม่ได้` : ''}`);
    } catch (e) { setBadFile((e as Error).message); }
  };

  const nameProps = (field: string) => ({ id: field, 'aria-invalid': problem?.field === field || undefined, 'aria-describedby': problem?.field === field ? 'name-problem' : undefined });
  const nameProblem = (field: string) => problem?.field === field && <p className="error" id="name-problem" role="alert">{problem.text}</p>;

  const leave = () => {
    if (remember<Work | null>(key, null)) hub.say('ยังไม่ได้บันทึก เก็บร่างไว้ให้แล้ว กลับมาเขียนต่อได้');
    go(id === null ? 'home' : `item-${id}`);
  };

  const about = (
    <>
      <label htmlFor="title"><span>ชื่อหัวข้อ <small>(จำเป็น)</small></span><input id="title" required maxLength={200} placeholder={isCode(draft.type) ? undefined : 'เช่น [ฝ่ายจัดหา] สรุปหลักเกณฑ์การยื่นซองสอบ TOR'} value={draft.title} onChange={e => set({ title: e.target.value })} /></label>
      <label htmlFor="summary">รายละเอียดคำอธิบาย<textarea id="summary" maxLength={1000} placeholder="ช่วยทำอะไร เหมาะกับใคร" value={draft.summary} onChange={e => set({ summary: e.target.value })} /></label>
      <div className="pair sorting">
        <div>
          <label htmlFor="category"><span>หมวดหมู่หลัก <small>(จำเป็น)</small></span><select id="category" required value={draft.category} onChange={e => set({ category: e.target.value })}>
            <option value="">เลือกหมวดหมู่</option>{CATEGORIES.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
          <Tags tags={tagList} category={draft.category} problem={badTags} onChange={all => { setTags(all.join(', ')); setError(''); }} />
        </div>
        <div>
          {draft.type !== 'json' && <div role="group" aria-label="AI ที่แนะนำ">
            <span className="label">AI ที่แนะนำ</span>
            <div className="chips">{PLATFORMS.map(p => {
              const on = draft.platforms.includes(p.id);
              return <button type="button" key={p.id} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set({ platforms: on ? draft.platforms.filter(x => x !== p.id) : [...draft.platforms, p.id] })}>{p.name}</button>;
            })}</div>
          </div>}
          <div role="radiogroup" aria-label="ขอบเขตการแชร์">
            <span className="label">ขอบเขตการแชร์</span>
            <label className="check"><input type="radio" name="vis" checked={draft.visibility === 'private'} onChange={() => set({ visibility: 'private' })} />เฉพาะฉันคนเดียว</label>
            <label className="check"><input type="radio" name="vis" checked={draft.visibility === 'public'} onChange={() => set({ visibility: 'public' })} />แชร์ให้ทุกคน รวมถึงคนที่ไม่ได้เข้าสู่ระบบ</label>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="page editor">
      <h1>{id === null ? `สร้าง ${TYPE_NAMES[draft.type]}` : `แก้ไข ${draft.title}`}</h1>
      {resumed && <p className="note resumed" role="status">นำร่างที่เขียนค้างไว้กลับมาแล้ว ยังไม่ได้บันทึก <button type="button" className="link" onClick={startOver}>{id === null ? 'ทิ้งร่างแล้วเริ่มใหม่' : 'ทิ้งร่างแล้วใช้ฉบับที่บันทึกไว้'}</button></p>}
      {older && <p className="note resumed" role="status">มีร่างที่เขียนค้างไว้จากเวอร์ชัน {older.version} แต่รายการนี้ถูกแก้ไขหลังจากนั้น <button type="button" className="link" onClick={() => { open(older); setOlder(null); setResumed(true); }}>เปิดร่างเดิม</button></p>}
      {!kept && <p className="error" role="alert">เบราว์เซอร์นี้เก็บร่างให้ไม่ได้ กดบันทึกก่อนออกจากหน้านี้</p>}
      {asking ? (
        <Interview brief={brief} setBrief={setBrief} onSkip={() => { setAsking(false); focusOn('btext-0'); }} onDone={async b => { if (!await mayReplace()) return; set({ title: draft.title || b.task, content: { ...emptyContent(), blocks: joined(generate(b)) } }); setAsking(false); focusOn('btext-0'); }} />
      ) : (
        <form onSubmit={e => { e.preventDefault(); save(); }} onBlur={e => { const box = e.target as Element; if (box instanceof HTMLTextAreaElement) spot.current = { id: box.id, at: box.selectionStart }; }}>
            {!isCode(draft.type) && about}
            {draft.type === 'skill' && <p className="note">วางข้อความในช่องด้านล่าง หรือเปิดไฟล์ SKILL.md หรือ .zip ที่มีไฟล์ประกอบ (ไม่เกิน {MAX_FILES} ไฟล์ รวม {sizeText(MAX_FILES_BYTES)})</p>}
            {draft.type === 'json' && <p className="note">วางข้อความในช่องด้านล่าง หรือเปิดไฟล์ .json ที่ส่งออกจากโปรแกรม ใน n8n กดเมนู ⋯ มุมขวาบน แล้วเลือก Download</p>}
            {(draft.type === 'skill' || draft.type === 'json') && (
              <label className="btn small file"><Upload size={16} />{draft.type === 'json' ? 'เปิดไฟล์ .json' : 'เปิดไฟล์ SKILL.md หรือ .zip'}<input type="file" accept={draft.type === 'json' ? '.json,application/json' : '.md,.txt,.zip,.skill'} onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
            )}
            {badFile && <p className="error" role="alert">{badFile}</p>}
            {opened && <p className="note" role="status">{opened}</p>}

            {roles.length > 0 && <h2>บทบาท</h2>}
            {roles.map((r, i) => {
              const edit = (p: Partial<Role>) => setContent({ roles: roles.map((x, n) => (n === i ? { ...x, ...p } : x)) });
              return (
                <fieldset key={i}><legend>บทบาทที่ {i + 1}</legend>
                  <div className="row"><label>ชื่อบทบาท<input {...nameProps(`role-${i}`)} maxLength={80} value={r.name} onChange={e => edit({ name: e.target.value })} /></label>
                    <label>หน้าที่<input id={`duty-${i}`} maxLength={400} value={r.duty} onChange={e => edit({ duty: e.target.value })} /></label>
                    <Remove onClick={() => drop(`บทบาทที่ ${i + 1}`, [r.name, r.duty, r.prompt], 'add-role', () => setContent({ roles: roles.filter((_, n) => n !== i) }))} disabled={roles.length < 2} /></div>
                  {nameProblem(`role-${i}`)}
                  <label>คำสั่งของบทบาทนี้<textarea id={`rprompt-${i}`} value={r.prompt} onChange={e => edit({ prompt: e.target.value })} /></label><Odd text={r.prompt} />
                </fieldset>
              );
            })}
            {draft.type === 'team' && roles.length < 10 && <Add id="add-role" onClick={() => setContent({ roles: [...roles, blankRole()] })}>เพิ่มบทบาท</Add>}

            {steps.length > 0 && <h2>ลำดับงาน</h2>}
            {steps.map((s, i) => {
              const edit = (p: Partial<Step>) => setContent({ steps: steps.map((x, n) => (n === i ? { ...x, ...p } : x)) });
              return (
                <fieldset key={i}><legend>ขั้นที่ {i + 1}</legend>
                  <div className="row"><label>ชื่อขั้นตอน<input {...nameProps(`step-${i}`)} maxLength={160} value={s.title} onChange={e => edit({ title: e.target.value })} /></label>
                    <label className="who">ใครทำ<select id={`by-${i}`} value={s.by} onChange={e => edit({ by: e.target.value as Step['by'] })}><option value="ai">AI ทำ</option><option value="human">คนตรวจ</option></select></label>
                    <Remove onClick={() => drop(`ขั้นที่ ${i + 1}`, [s.title, s.prompt, s.output], 'add-step', () => setContent({ steps: steps.filter((_, n) => n !== i) }))} disabled={steps.length < 2} /></div>
                  {nameProblem(`step-${i}`)}
                  <label>คำสั่งหรือสิ่งที่ต้องทำ<textarea id={`sprompt-${i}`} value={s.prompt} onChange={e => edit({ prompt: e.target.value })} /></label><Odd text={s.prompt} />
                  <label>ผลลัพธ์ของขั้นนี้<input id={`out-${i}`} maxLength={400} value={s.output} onChange={e => edit({ output: e.target.value })} /></label>
                </fieldset>
              );
            })}
            {(draft.type === 'workflow' || draft.type === 'team') && steps.length < 20 && <Add id="add-step" onClick={() => setContent({ steps: [...steps, blankStep()] })}>เพิ่มขั้นตอน</Add>}

            {!isCode(draft.type) && blocks.length > 0 && <div className="part-head"><h2>คำสั่ง</h2>{draft.type === 'prompt' && id === null && <button type="button" className="btn small" onClick={() => { setAsking(true); focusOn('q-task'); }}>ให้ช่วยเขียนจากคำถาม 5 ข้อ</button>}</div>}
            {draft.type === 'prompt' && <p className="note">เขียนบทบาทของ AI กติกา และงานที่ให้ทำรวมไว้ในช่องเดียว</p>}
            {blocks.map((b, i) => {
              const edit = (p: Partial<Block>) => setContent({ blocks: blocks.map((x, n) => (n === i ? { ...x, ...p } : x)) });
              return (
                <fieldset key={i}><legend>{draft.type === 'skill' ? 'ไฟล์ SKILL.md' : draft.type === 'json' ? 'ข้อความ JSON' : blocks.length > 1 ? `ส่วนที่ ${i + 1}` : 'เนื้อหา'}{blocks.length === 1 && <small> (จำเป็น)</small>}</legend>
                  {draft.type === 'agent' && <div className="row"><label>ชื่อส่วน<input id={`bname-${i}`} maxLength={80} value={b.name} onChange={e => edit({ name: e.target.value })} /></label>
                    <Remove disabled={blocks.length < 2} onClick={() => drop(b.name ? `ส่วน ${b.name}` : `ส่วนที่ ${i + 1}`, [b.text], 'add-part', () => setContent({ blocks: blocks.filter((_, n) => n !== i) }))} /></div>}
                  <textarea id={`btext-${i}`} className={`${blocks.length > 1 ? '' : 'long-text'} ${draft.type === 'skill' || draft.type === 'json' ? 'code' : ''}`} aria-label={blocks.length > 1 ? `เนื้อหาส่วน ${b.name || i + 1}` : 'เนื้อหา'} spellCheck={draft.type !== 'json'}
                    placeholder={draft.type === 'json' ? 'วาง JSON ที่นี่' : 'ใส่ {ชื่อตัวแปร} ตรงที่อยากให้ผู้ใช้เติมเอง'} value={b.text} onChange={e => edit({ text: e.target.value })} />
                  {!isCode(draft.type) && <Odd text={b.text} />}
                </fieldset>
              );
            })}
            {draft.type === 'skill' && !!draft.content.files?.length && (
              <fieldset><legend>ไฟล์ประกอบ</legend>
                <Files files={draft.content.files} onRemove={path => { const { files = [], ...content } = draft.content; const rest = files.filter(f => f.path !== path); set({ content: { ...content, ...(rest.length && { files: rest }) } }); }} />
              </fieldset>
            )}
            {draft.type !== 'skill' && draft.type !== 'json' && <Warned type={draft.type} content={draft.content} waits={hub.catalog.me.role !== 'admin'} />}
            {(draft.type === 'skill' || draft.type === 'json') && <Checked type={draft.type} content={draft.content} saved={id !== null} waits={hub.catalog.me.role !== 'admin'} onText={text => setContent({ blocks: [{ ...blocks[0], text }] })} />}
            {(draft.type === 'agent' || (draft.type === 'prompt' && blocks.some(b => bracketsToSlots(b.text) !== b.text))) && (
              <div className="row">
                {draft.type === 'agent' && blocks.length < 20 && <Add id="add-part" onClick={() => setContent({ blocks: [...blocks, { name: '', text: '' }] })}>เพิ่มส่วน</Add>}
                {blocks.some(b => bracketsToSlots(b.text) !== b.text) && <button type="button" className="btn small" onClick={() => { setContent({ blocks: blocks.map(b => ({ ...b, text: bracketsToSlots(b.text) })) }); focusOn('btext-0'); }}>เปลี่ยน [วงเล็บ] เป็นช่องให้เติม</button>}
              </div>
            )}
            <Variables type={draft.type} content={whole} saved={draft.content.variables} onSet={setVariable} onInsert={insert} onRemove={removeVariable}
              onRename={(from, to) => (isCode(draft.type) ? setVariable(from, { name: to }) : set({ content: renameField(draft.content, from, to) }))}
              onAdd={name => setContent({ variables: [...draft.content.variables, { name, label: '', placeholder: '', required: true }] })} />
            {isCode(draft.type) && about}
            {isCode(draft.type) && <UsageForm type={draft.type} usage={draft.content.usage} onChange={usage => setContent({ usage })} />}
            <label htmlFor="sample">ตัวอย่างผลลัพธ์<small>ให้คนอื่นเห็นก่อนใช้งาน ลบข้อมูลจริงหรือความลับออกก่อน</small>
              <textarea id="sample" value={draft.sample} onChange={e => set({ sample: e.target.value })} /></label>
            {id !== null && <label htmlFor="note">แก้อะไรในครั้งนี้<input id="note" maxLength={200} value={draft.note} onChange={e => set({ note: e.target.value })} /></label>}
            <Quality type={draft.type} content={draft.content} sample={draft.sample} />
            <div className="save-bar">
              {error && <p className="error" role="alert">{error}</p>}
              <button type="button" className="btn" onClick={leave}>ยกเลิก</button>
              <button className="btn main" disabled={busy}>{busy ? 'กำลังบันทึก' : 'บันทึก'}</button>
            </div>
        </form>
      )}
    </div>
  );
}

/** Blanks that were meant but would be copied as they stand. */
const Odd = ({ text }: { text: string }) => {
  const odd = useMemo(() => oddSlots(text), [text]);
  return <div role="status">{odd.slice(0, 3).map(({ slot, why }) => <p key={slot} className="note missing"><mark>{slot}</mark> ยังไม่เป็นตัวแปร {why}</p>)}</div>;
};
const Add = ({ id, onClick, children }: { id: string; onClick(): void; children: ReactNode }) => <button type="button" id={id} className="btn small" onClick={onClick}><Plus size={16} />{children}</button>;
const Remove = ({ onClick, disabled }: { onClick(): void; disabled?: boolean }) => <button type="button" className="icon" aria-label="ลบส่วนนี้" disabled={disabled} onClick={onClick}><Trash2 size={18} /></button>;

/** What the page can tell about a skill or a workflow while it is being written. */
function Checked({ type, content, saved, waits, onText }: { type: ItemType; content: Content; saved: boolean; waits: boolean; onText(text: string): void }) {
  const text = useDeferredValue(content.blocks[0]?.text ?? '');
  const flow = useMemo(() => { const read = type === 'json' ? readJson(text) : null; return read && ('value' in read ? readFlow(read.value) : read.problem); }, [type, text]);
  const secrets = useMemo(() => secretsOf(type, text), [type, text]);
  const wrong = useMemo(() => (type === 'skill' ? skillProblem(text) : null), [type, text]);
  const risks = useMemo(() => (text === SKILL_TEMPLATE && !content.files ? [] : risksIn(type, { ...content, blocks: [{ name: '', text }] })), [type, text, content.files, content.variables, content.usage]);
  if (!text.trim() || text === SKILL_TEMPLATE) return null;
  if (typeof flow === 'string') return <p className="error" role="status">{flow}</p>;
  return (
    <>
      {wrong && <p className="note missing" role="status">{wrong} ถ้าไม่แก้ เครื่องมือ AI อาจไม่รับ skill นี้</p>}
      {secrets.length > 0 && (
        <section className="secrets" id="secrets" tabIndex={-1} aria-label="ข้อมูลที่อาจเป็นความลับ">
          <h2>พบข้อมูลที่อาจเป็นความลับ {secrets.length} จุด</h2>
          <ul>{secrets.slice(0, 30).map((f, i) => (
            <li key={i}><b>{f.what}</b><span>{f.where}</span><code>{f.preview}</code>
              <button type="button" className="btn small" aria-label={`ลบ ${f.what} ใน ${f.where}`} onClick={() => onText(withoutSecrets(text, [f], type === 'json'))}>ลบออก</button></li>
          ))}</ul>
          <button type="button" className="btn main" onClick={() => onText(withoutSecrets(text, secrets, type === 'json'))}>ลบออกทั้ง {secrets.length} จุด</button>
          <p className="note">รหัสและข้อมูลส่วนตัวจะถูกแทนด้วย {BLANK} ให้คนที่นำไปใช้ใส่ของตัวเอง</p>
          {saved && <p className="note">เวอร์ชันเก่าที่บันทึกไว้ยังมีข้อมูลเดิม และคนที่เห็นรายการนี้เปิดดูได้ ถ้าเคยบันทึกรหัสไว้ ให้ยกเลิกรหัสนั้นที่บริการต้นทางแล้วออกใหม่</p>}
        </section>
      )}
      {secrets.length === 0 && <p className="note">ไม่พบรหัสหรือกุญแจในรูปแบบที่ระบบรู้จัก แต่ระบบอาจตรวจไม่ครบ อ่านทวนอีกครั้งก่อนแชร์</p>}
      {flow && <section aria-label="ไฟล์นี้ทำอะไร"><h2>ไฟล์นี้ทำอะไร</h2><FlowView flow={flow} /></section>}
      <Risks risks={risks} of={type} />
      {waits && risks.length > 0 && WAITS}
    </>
  );
}

const WAITS = <p className="note">เมื่อแชร์ให้ทุกคน รายการนี้ต้องรอผู้ดูแลอนุมัติก่อน เพราะมีจุดที่ระบบเตือน</p>;
/** Most prompts have nothing to point out, so this only appears when there is something. */
function Warned({ type, content, waits }: { type: ItemType; content: Content; waits: boolean }) {
  const late = useDeferredValue(content);
  const risks = useMemo(() => risksIn(type, late), [type, late]);
  return risks.length > 0 && <div><Risks risks={risks} of={type} />{waits && WAITS}</div>;
}

function Interview({ brief: b, setBrief: setB, onDone, onSkip }: { brief: Brief; setBrief(b: Brief): void; onDone(b: Brief): void; onSkip(): void }) {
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

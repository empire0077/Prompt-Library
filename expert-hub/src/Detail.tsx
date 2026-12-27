import { BadgeCheck, Check, Copy, Download, ExternalLink, FolderPlus, Heart, Link2, Pencil, RotateCcw, Star, Trash2, TriangleAlert, Undo2, User as Person, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { categoryOf, cautionFor, jobsFor, PLATFORMS } from '../shared/categories';
import { fromBase64 } from '../shared/files';
import { flowIn, type Flow } from '../shared/flow';
import { compile, fieldsOf, isCode, skillExtras, skillMeta } from '../shared/content';
import { checksFor, scoreOf } from '../shared/quality';
import { samplePicture } from '../shared/samplePictures';
import { cardText, similar, TYPE_ABOUT, TYPE_NAMES } from '../shared/search';
import { usageFields } from '../shared/usage';
import type { Content, Item, ItemDetail, Risk, Variable } from '../shared/types';
import { Held, held, Withdraw } from './Approval';
import { call, filled, getClient, keepFilled } from './client';
import { CoverArt, TYPE_ICONS } from './Cover';
import { Files, FlowView, Risks } from './FileView';
import { dateTh, useHub } from './hub';
import { Card, Rail } from './Rail';
import { packSkill } from './zip';

export function Stars({ value, onPick }: { value: number; onPick?: (n: number) => void }) {
  if (!onPick) {
    return <span className="stars" role="img" aria-label={`${value} จาก 5 ดาว`}>{[1, 2, 3, 4, 5].map(n => <Star key={n} size={15} fill={n <= Math.round(value) ? 'currentColor' : 'none'} />)}</span>;
  }
  return (
    <span className="stars pick" role="group" aria-label="ให้คะแนน">
      {[1, 2, 3, 4, 5].map(n => (
        <button type="button" key={n} aria-label={`${n} ดาว`} aria-pressed={value === n} onClick={() => onPick(n)}><Star size={26} fill={n <= value ? 'currentColor' : 'none'} /></button>
      ))}
    </span>
  );
}

/** Shows the blanks that are still empty in the same colour as on the covers. */
const Marked = ({ text, blanks }: { text: string; blanks: Variable[] }) => {
  const open = new Map(blanks.map(b => [`{${b.name}}`, b.label || b.name]));
  return <>{text.split(/(\{[^{}\n]{1,62}\})/g).map((part, i) => (open.has(part) ? <mark key={i}>{open.get(part)}</mark> : part))}</>;
};

export default function Detail({ id, onClose }: { id: number; onClose(): void }) {
  const hub = useHub();
  const [detail, setDetail] = useState<ItemDetail | null>(null);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);

  const load = async () => {
    try { setDetail(await call<ItemDetail>('GET', `items/${id}`)); } catch (e) { setError((e as Error).message); }
  };
  useEffect(() => {
    setDetail(null); setError('');
    dialog.current?.scrollTo(0, 0);
    load();
    call('POST', 'events', { type: 'view', itemId: id }).catch(() => {});
  }, [id]);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    document.body.classList.add('locked');
    return () => {
      document.body.classList.remove('locked');
      opener?.focus({ preventScroll: true }); // keyboard users continue from the card they opened
    };
  }, []);

  return (
    <dialog ref={dialog} className="detail" aria-label={detail?.item.title ?? 'รายละเอียด'}
      onCancel={e => { e.preventDefault(); onClose(); }} onMouseDown={e => { if (e.target === dialog.current) onClose(); }}>
      <button className="close" onClick={onClose} aria-label="ปิด"><X /></button>
      {error ? <div className="empty"><h2>{error}</h2><button className="btn" onClick={onClose}>กลับไปหน้าเดิม</button></div>
        : !detail ? <div className="loading" role="status">กำลังเปิด</div>
        : <Loaded key={`${id}-${detail.item.version}`} detail={detail} hub={hub} reload={load} onClose={onClose} />}
    </dialog>
  );
}

const TABS = ['reviews', 'quality', 'versions'] as const;

function Loaded({ detail, hub, reload, onClose }: { detail: ItemDetail; hub: ReturnType<typeof useHub>; reload(): Promise<void>; onClose(): void }) {
  const { item, content, sample } = detail;
  const flow = useMemo(() => (item.type === 'json' ? flowIn(content.blocks[0]?.text ?? '') : null), [item.type, content]);
  const { me } = hub.catalog;
  const mayEdit = !!me && (me.role === 'admin' || me.id === item.ownerId);
  const Icon = TYPE_ICONS[item.type];
  const faved = hub.catalog.favorites.includes(item.id);
  const related = useMemo(() => similar(hub.catalog.items, item), [hub.catalog.items, item]);
  const [tab, setTab] = useState<(typeof TABS)[number]>('reviews');
  const [saving, setSaving] = useState(false);

  const act = async (change: () => Promise<unknown>, done?: string) => { const ok = await hub.act(change, done); if (ok) await reload(); return ok; };
  const remove = async () => {
    const note = item.visibility === 'public' ? 'ทุกคนจะไม่เห็นรายการนี้อีก' : undefined;
    if (await hub.confirm({ title: `ลบ "${item.title}"?`, note, yes: 'ลบรายการ' }) && await hub.act(() => call('DELETE', `items/${item.id}`), 'ลบแล้ว')) onClose();
  };
  const share = async () => {
    try { await navigator.clipboard.writeText(location.href); hub.say('คัดลอกลิงก์แล้ว'); } catch { hub.say(`ลิงก์: ${location.href}`); }
  };

  return (
    <>
      <header className="banner">
        <CoverArt item={item} />
        <div>
          <p className="kind"><Icon size={18} aria-hidden="true" />{TYPE_NAMES[item.type]} {categoryOf(item.category).name}{item.visibility === 'private' && ' (ส่วนตัว)'}</p>
          <h1 id="item-title" tabIndex={-1}>{item.title}</h1>
          <p className="facts">
            {item.verified && <span><BadgeCheck size={17} aria-hidden="true" />ผ่านการตรวจสอบ</span>}
            {item.ratingCount > 0 && <span><Star size={16} fill="currentColor" aria-hidden="true" />{item.ratingAvg.toFixed(1)} ({item.ratingCount})</span>}
            {item.uses > 0 && <span>ใช้แล้ว {item.uses.toLocaleString()} ครั้ง</span>}
            <span>โดย {item.ownerName}</span>
            <span>เวอร์ชัน {item.version} อัปเดต {dateTh(item.updatedAt)}</span>
          </p>
        </div>
      </header>

      <div className="body">
        {held(item) && <Held item={item} onDone={reload} />}
        {/* A description with no Thai in it is introduced by its short Thai text. */}
        {!/[ก-๙]/.test(item.summary) && cardText(item) !== item.summary && <p className="summary">{cardText(item)}</p>}
        <p className="summary">{item.summary}</p>
        <div className="actions">
          <button className={`btn ${faved ? 'on' : ''}`} aria-pressed={faved} aria-label="รายการโปรด" onClick={() => hub.toggleFavorite(item)}><Heart size={18} fill={faved ? 'currentColor' : 'none'} /><span className="long">รายการโปรด</span><span className="short">โปรด</span></button>
          <button className="btn" aria-label="เก็บเข้าคอลเลกชัน" aria-expanded={saving} onClick={() => (me ? setSaving(!saving) : hub.askSignIn('เข้าสู่ระบบเพื่อจัดเก็บเป็นคอลเลกชันหรือทีมของคุณ'))}><FolderPlus size={18} /><span className="long">เก็บเข้าคอลเลกชัน</span><span className="short">เก็บ</span></button>
          <button className="btn" aria-label="แชร์ลิงก์" onClick={share}><Link2 size={18} /><span className="long">แชร์ลิงก์</span><span className="short">แชร์</span></button>
          {mayEdit && <a className="btn owner" href={`#edit-${item.id}`}><Pencil size={18} />แก้ไข</a>}
          {me?.role === 'admin' && <button className="btn" onClick={() => act(() => call('POST', `items/${item.id}/verify`, { on: !item.verified }))}><BadgeCheck size={18} />{item.verified ? 'ถอนการรับรอง' : 'รับรองคุณภาพ'}</button>}
          {me?.role === 'admin' && me.id !== item.ownerId && item.visibility === 'public' && item.approval === 'ok' && detail.risks.length > 0 && <Withdraw item={item} onDone={reload} />}
          {mayEdit && <button className="btn" onClick={remove}><Trash2 size={18} />ลบ</button>}
        </div>
        {saving && <SaveTo item={item} />}
        <Guide item={item} content={content} flow={flow} />

        <Use item={item} content={content} sample={sample} risks={detail.risks} flow={flow} />

        <div className="tabs" role="tablist" aria-label="ข้อมูลเพิ่มเติม" onKeyDown={e => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (!step) return;
          const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
          setTab(next);
          document.getElementById(`tab-${next}`)?.focus();
        }}>
          {([['reviews', `รีวิวและความคิดเห็น (${detail.reviews.length + detail.comments.length})`], ['quality', `คุณภาพโครงสร้าง ${item.quality}/100`], ['versions', `เวอร์ชัน (${detail.versions.length})`]] as const).map(([k, name]) =>
            <button key={k} id={`tab-${k}`} role="tab" aria-selected={tab === k} aria-controls="tab-panel" tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)}>{name}</button>)}
        </div>
        <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
          {tab === 'reviews' && <Reviews detail={detail} act={act} />}
          {tab === 'quality' && <Quality type={item.type} content={content} sample={sample} />}
          {tab === 'versions' && <Versions detail={detail} mayEdit={mayEdit} act={act} />}
        </div>
      </div>
      {related.length > 0 && <Rail title="ใกล้เคียงกัน">{related.map(i => <Card key={i.id} item={i} />)}</Rail>}
    </>
  );
}

/** A name that every computer accepts. */
const fileName = (name: string, fallback: string) => name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}._-]+/gu, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60) || fallback;
/** Long files are shown in part. Copying and downloading always take the whole. */
const SHOWN = 20_000;

/** What to know before using an item. Built only from what the item really holds. */
function Guide({ item, content, flow }: { item: Item; content: Content; flow: Flow | null }) {
  const fields = fieldsOf(item.type, content).map(f => f.label || f.name.replace(/_/g, ' '));
  const who = jobsFor(item.category);
  const last = content.steps.at(-1)?.output;
  return (
    <section className="guide" aria-label="ก่อนเริ่มใช้">
      <dl>
        <div><dt>{TYPE_NAMES[item.type]} คืออะไร</dt><dd>{item.type === 'prompt' && fields.length ? 'คำสั่งสำเร็จรูปที่มีช่องให้เติมข้อมูลของคุณ' : TYPE_ABOUT[item.type]}</dd></div>
        {who.length > 0 && <div><dt>เหมาะกับ</dt><dd>{who.join(', ')}</dd></div>}
        <div><dt>ต้องเตรียม</dt><dd>{flow ? (flow.app ? `โปรแกรม ${flow.app}` : 'โปรแกรมที่ใช้สร้างไฟล์นี้') + (flow.services.length ? ` และบัญชี ${flow.services.slice(0, 4).join(', ')}${flow.services.length > 4 ? ` และอีก ${flow.services.length - 4} บริการ` : ''}` : '') : fields.length ? fields.slice(0, 4).join(', ') + (fields.length > 4 ? ` และอีก ${fields.length - 4} ช่อง` : '') : 'ไม่มีช่องให้เติม แนบข้อมูลของคุณต่อใน AI ได้เลย'}</dd></div>
        {(last || item.hasSample) && <div><dt>สิ่งที่ได้</dt><dd>{last || 'กดดู "ตัวอย่างผลลัพธ์" ด้านล่าง'}</dd></div>}
      </dl>
      <p><TriangleAlert size={18} aria-hidden="true" />{cautionFor(item.category)}{!item.verified && ' รายการนี้ยังไม่มีผู้ดูแลรับรอง'}</p>
    </section>
  );
}

function Use({ item, content, sample, risks, flow }: { item: Item; content: Content; sample: string; risks: Risk[]; flow: Flow | null }) {
  const hub = useHub();
  const fields = useMemo(() => fieldsOf(item.type, content), [item.type, content]);
  const starting = (kept: Record<string, string> = {}) => Object.fromEntries(fields.map(f => [f.name, kept[f.name] ?? f.value ?? '']));
  const [values, setValues] = useState<Record<string, string>>(() => starting(filled(item.id)));
  const [last, setLast] = useState<Record<string, string> | null>(null); // the job before this one, until a new one is typed
  const put = (next: Record<string, string>, before: typeof last = null) => { setValues(next); setLast(before); keepFilled(item.id, next); };
  const type = (name: string, value: string) => put({ ...values, [name]: value });
  const changed = fields.some(f => values[f.name] !== (f.value ?? ''));
  const [view, setView] = useState<'text' | 'sample'>('text');
  const picture = useMemo(() => samplePicture(item.title, sample), [item.title, sample]);
  const [asText, setAsText] = useState(false);
  const [copied, setCopied] = useState('');
  const text = useMemo(() => compile(item.type, item.title, content, values), [item, content, values]);
  const blanks = fields.filter(f => !values[f.name]?.trim());
  const isSkill = item.type === 'skill';
  const isJson = item.type === 'json';
  const files = content.files ?? [];
  const skillName = isSkill ? skillMeta(content.blocks[0]?.text ?? '').name : '';

  const code = isCode(item.type);
  const blanksIn = (body: string) => blanks.filter(f => body.includes(code ? f.name : `{${f.name}}`));
  const mayLeave = async (body: string) => {
    const needed = blanksIn(body).filter(f => f.required);
    if (!needed.length || await hub.confirm({ title: `ยังไม่ได้กรอกช่องที่จำเป็น ${needed.length} ช่อง`, note: needed.map(f => f.label || f.name).join(', '), yes: 'ใช้ทั้งที่ยังว่าง', no: 'กลับไปกรอก', mild: true })) return true;
    setView('text');
    setTimeout(() => document.getElementById(`v-${fields.indexOf(needed[0])}`)?.focus());
    return false;
  };
  const copy = async (what: string, body: string) => {
    if (!await mayLeave(body) || !await hub.use(item, body, blanksIn(body).length)) return false;
    setCopied(what);
    setTimeout(() => setCopied(''), 2500);
    return true;
  };
  const [packing, setPacking] = useState(false);
  const save = async () => {
    if (!await mayLeave(text)) return;
    setPacking(true);
    try {
      let done: boolean;
      if (isSkill) {
        const folder = fileName(skillName, `skill-${item.id}`);
        const parts = files.length ? await call<{ path: string; data: string }[]>('GET', `items/${item.id}/files`) : [];
        done = await getClient().download(`${folder}.zip`, packSkill(folder, text, parts.map(f => ({ path: f.path, data: fromBase64(f.data) }))));
      } else done = await getClient().download(isJson ? `${fileName(item.title, `json-${item.id}`)}.json` : `${item.type}-${item.id}.md`, text);
      if (done) hub.count(item);
    } catch (e) { hub.say((e as Error).message); }
    setPacking(false);
  };
  const part = (key: string, title: string, prompt: string) => prompt.trim() && (
    <button className="btn small" onClick={() => copy(key, compile('prompt', title, { blocks: [{ name: '', text: prompt }], variables: [], steps: [], roles: [] }, values))}>
      {copied === key ? <Check size={16} /> : <Copy size={16} />}{copied === key ? 'คัดลอกแล้ว' : 'คัดลอกส่วนนี้'}
    </button>
  );
  const copyAll = (
    <button className="btn main" onClick={() => copy('all', text)}>
      {copied === 'all' ? <Check size={20} /> : <Copy size={20} />}
      <span>{copied === 'all' ? 'คัดลอกแล้ว' : isSkill ? 'คัดลอก skill' : isJson ? 'คัดลอก JSON' : item.type === 'prompt' ? 'คัดลอก prompt' : 'คัดลอกทั้งชุด'}{blanks.length > 0 && <small> ยังว่าง {blanks.length} ช่อง</small>}</span>
    </button>
  );
  const platforms = PLATFORMS.filter(p => item.platforms.includes(p.id));

  return (
    <section className="use">
      {/* Members and steps push the copy button far down on wide screens; phones have it at the bottom of the screen. */}
      {(content.roles.length > 0 || content.steps.length > 0) && <div className="early">{copyAll}</div>}
      {content.roles.length > 0 && (
        <div className="roles">
          <h2>สมาชิกในทีม</h2>
          <ul>{content.roles.map((r, i) => (
            <li key={i}><Person size={22} aria-hidden="true" /><b>{r.name}</b><span>{r.duty}</span>{part(`r${i}`, r.name, r.prompt)}</li>
          ))}</ul>
        </div>
      )}
      {content.steps.length > 0 && (
        <div>
          <h2>ลำดับงาน</h2>
          <ol className="steps">{content.steps.map((s, i) => (
            <li key={i} className={s.by}>
              <b>{s.title}</b>{s.by === 'human' && <em>คนตรวจ</em>}
              {s.prompt && <p><Marked text={compile('prompt', '', { blocks: [{ name: '', text: s.prompt }], variables: [], steps: [], roles: [] }, values)} blanks={blanks} /></p>}
              <p className="out">ผลลัพธ์: {s.output}</p>
              {s.by === 'ai' && part(`s${i}`, s.title, s.prompt)}
            </li>
          ))}</ol>
        </div>
      )}

      {flow && <section aria-label="ไฟล์นี้ทำอะไร"><h2>ไฟล์นี้ทำอะไร</h2><FlowView flow={flow} /></section>}
      {code && <Before type={item.type} content={content} />}
      {files.length > 0 && <section aria-label="ไฟล์ใน skill นี้"><h2>ไฟล์ประกอบ</h2><Files files={files} /></section>}
      {(isSkill || isJson || risks.length > 0) && <Risks risks={risks} of={item.type} />}

      <div className={`composer ${fields.length ? '' : 'wide'} ${view === 'sample' && picture ? 'pictured' : ''}`}>
        {fields.length > 0 && (
          <div className="fields">
            <div className="part-head"><h2>{code ? 'เปลี่ยนเป็นค่าของคุณ' : 'เติมข้อมูลของคุณ'}</h2>
              {(changed || last) && <button type="button" className="btn small" onClick={() => (last ? put(last) : put(starting(), values))}>{last ? <Undo2 size={16} aria-hidden="true" /> : <RotateCcw size={16} aria-hidden="true" />}{last ? 'เอาค่าเดิมกลับมา' : 'เริ่มงานใหม่'}</button>}</div>
            <p className="sr" role="status">{last && 'ล้างทุกช่องกลับเป็นค่าเริ่มต้นแล้ว'}</p>
            {code && <p className="note">ระบบแทนค่าในไฟล์ให้ก่อนคัดลอกหรือดาวน์โหลด ค่าอยู่ในเบราว์เซอร์นี้เท่านั้น อย่าใส่รหัสผ่านหรือ API key</p>}
            {fields.map((f, i) => (
              <label key={f.name} htmlFor={`v-${i}`}>
                <span>{f.label || f.name.replace(/_/g, ' ')}{f.required && <small> (จำเป็น)</small>}</span>
                {f.help && <small>{f.help}</small>}
                <textarea id={`v-${i}`} rows={fields.length > 4 ? 1 : 2} placeholder={f.placeholder} value={values[f.name] ?? ''}
                  onChange={e => type(f.name, e.target.value)} />
              </label>
            ))}
          </div>
        )}
        <div className="result">
          {sample ? (
            <div className="switch" role="group" aria-label="สิ่งที่แสดง">
              <button aria-pressed={view === 'text'} onClick={() => setView('text')}>{isSkill ? 'ไฟล์ SKILL.md' : isJson ? 'ข้อความ JSON' : 'คำสั่งที่จะคัดลอก'}</button>
              <button aria-pressed={view === 'sample'} onClick={() => setView('sample')}>ตัวอย่างผลลัพธ์</button>
            </div>
          ) : <h2>{isSkill ? 'ไฟล์ SKILL.md' : isJson ? 'ข้อความ JSON' : 'คำสั่งที่จะคัดลอก'}</h2>}
          <div className="go">
            {copyAll}
            {item.type !== 'prompt' && (
              <button className="btn" disabled={packing} onClick={save}><Download size={18} />ดาวน์โหลด {isSkill ? '.zip' : isJson ? '.json' : '.md'}</button>
            )}
          </div>
          {view === 'text' ? <pre tabIndex={0} className={isJson ? 'code' : undefined}>{isJson ? text.slice(0, SHOWN) : <Marked text={text} blanks={code ? [] : blanks} />}</pre>
            : picture && !asText
              ? <div className={`shot ${picture.artwork ? 'artwork' : ''}`} tabIndex={0} role="region" aria-label="ภาพตัวอย่างผลลัพธ์ เลื่อนดูได้"><img src={picture.src} width={picture.width} height={picture.height} alt="ภาพผลลัพธ์ฉบับเต็ม อ่านเนื้อหาเดียวกันได้ที่ปุ่มอ่านแบบข้อความ" /></div>
              : <pre tabIndex={0} className="sample">{sample}</pre>}
          {view === 'sample' && picture && <button className="btn small as-text" onClick={() => setAsText(!asText)}>{asText ? 'ดูแบบภาพ' : 'อ่านแบบข้อความ'}</button>}
          {isJson && view === 'text' && text.length > SHOWN && <p className="note">แสดงเฉพาะส่วนต้นของไฟล์ ปุ่มคัดลอกและดาวน์โหลดได้ทั้งไฟล์</p>}
          {code && blanks.length > 0 && <p className="note">ยังไม่ได้เปลี่ยน {blanks.length} ค่า กรอกที่นี่หรือไปแก้ในโปรแกรมก็ได้</p>}
          {!code && blanks.length > 0 && <p className="note">ยังว่าง {blanks.length} ช่อง เติมที่นี่หรือไปเติมใน AI ก็ได้</p>}
          {isSkill
            ? <p className="note">วิธีติดตั้ง: ดาวน์โหลด .zip แล้วเพิ่มในหน้า Skills ของเครื่องมือ AI ที่รองรับ{files.length ? ' ปุ่มคัดลอกได้เฉพาะข้อความใน SKILL.md ไม่รวมไฟล์ประกอบ' : ' หรือวางเนื้อหาในแชตเพื่อใช้ครั้งเดียว'}</p>
            : isJson ? <p className="note">{flow?.app === 'n8n' ? 'วิธีใช้: เปิด workflow ใหม่ใน n8n กดเมนู ⋯ มุมขวาบน เลือก Import from File หรือวางข้อความลงบนพื้นที่ว่างได้เลย แล้วเชื่อมบัญชีของคุณในแต่ละขั้นตอน' : 'วิธีใช้: นำเข้าไฟล์นี้ในโปรแกรมที่ใช้สร้าง แล้วเชื่อมบัญชีของคุณเอง'} ลองกับข้อมูลทดสอบก่อนเปิดใช้งานจริง</p>
            : platforms.length > 0 && (
              <div className="open">
                <span>คัดลอกแล้วเปิด</span>
                {platforms.map(p => <a key={p.id} className="btn small" href={p.url} target="_blank" rel="noreferrer" onClick={async e => {
                  e.preventDefault(); // the tool opens only once there is something to paste
                  if (!await copy('all', text)) return;
                  const tab = window.open(p.url, '_blank');
                  if (tab) tab.opener = null; else hub.say(`คัดลอกแล้ว แต่เบราว์เซอร์ไม่ให้เปิด ${p.name} เปิดเองแล้ววางได้เลย`);
                }}>{p.name}<ExternalLink size={14} aria-hidden="true" /></a>)}
              </div>
            )}
        </div>
      </div>
    </section>
  );
}

/** What the author says about a skill or an automation, and what its own file says. */
function Before({ type, content }: { type: Item['type']; content: Content }) {
  const file = type === 'skill' ? skillExtras(content.blocks[0]?.text ?? '') : null;
  const said = { ...content.usage, requires: content.usage?.requires || file?.requires, license: content.usage?.license || file?.license };
  const rows = [
    ...usageFields(type).map(f => [f.label, said[f.key]]),
    ['เวอร์ชันในไฟล์', file?.version], ['เครื่องมือที่ขอใช้', file?.tools],
  ].filter((row): row is [string, string] => !!row[1]);
  return rows.length > 0 && <section aria-label="ข้อมูลก่อนใช้งาน"><h2>ข้อมูลก่อนใช้งาน</h2><dl className="before">{rows.map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl></section>;
}

function SaveTo({ item }: { item: Item }) {
  const hub = useHub();
  const [name, setName] = useState('');
  const worker = ['agent', 'workflow', 'team'].includes(item.type);
  const [kind, setKind] = useState<'collection' | 'workforce'>(worker ? 'workforce' : 'collection');
  const create = async () => {
    const made = await hub.act(async () => {
      const c = await call<{ id: number }>('POST', 'collections', { name, kind });
      await call('POST', `collections/${c.id}/items`, { itemId: item.id, on: true });
    }, `เพิ่มใน ${name} แล้ว`);
    if (made) setName('');
  };
  const options = hub.catalog.collections.filter(c => c.kind === 'collection' || worker);
  return (
    <form className="save-to" onSubmit={e => { e.preventDefault(); if (name.trim()) create(); }}>
      {options.map(c => {
        const on = c.itemIds.includes(item.id);
        return (
          <label key={c.id} className="check"><input type="checkbox" checked={on} onChange={() => hub.act(() => call('POST', `collections/${c.id}/items`, { itemId: item.id, on: !on }))} />
            {c.name}{c.kind === 'workforce' && <small>ทีม AI</small>}</label>
        );
      })}
      <div className="row">
        <input id="new-collection" value={name} onChange={e => setName(e.target.value)} aria-label="ชื่อใหม่" placeholder={kind === 'workforce' ? 'ชื่อทีม เช่น ทีมเลขานุการ' : 'ชื่อคอลเลกชัน'} />
        {worker && (
          <select id="new-kind" aria-label="ชนิด" value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
            <option value="workforce">ทีม AI ของฉัน</option><option value="collection">คอลเลกชัน</option>
          </select>
        )}
        <button className="btn" disabled={!name.trim()}>สร้างและเพิ่ม</button>
      </div>
    </form>
  );
}

function Reviews({ detail, act }: { detail: ItemDetail; act(change: () => Promise<unknown>, done?: string): Promise<boolean> }) {
  const hub = useHub();
  const { me } = hub.catalog;
  const { item, reviews, comments } = detail;
  const mine = reviews.find(r => r.userId === me?.id);
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [words, setWords] = useState(mine?.text ?? '');
  const [comment, setComment] = useState('');
  return (
    <div className="talk">
      <div>
        <h3>คะแนนรีวิว</h3>
        {!me ? <button className="btn" onClick={() => hub.askSignIn('เข้าสู่ระบบเพื่อให้คะแนนและแสดงความคิดเห็น')}>เข้าสู่ระบบเพื่อรีวิว</button>
          : me.id !== item.ownerId && (
            <form onSubmit={e => { e.preventDefault(); act(() => call('POST', `items/${item.id}/review`, { rating, text: words }), 'บันทึกรีวิวแล้ว'); }}>
              <Stars value={rating} onPick={setRating} />
              <textarea id="review-text" rows={2} aria-label="รีวิว" placeholder="ใช้กับงานอะไร ได้ผลอย่างไร" value={words} onChange={e => setWords(e.target.value)} />
              <button className="btn" disabled={!rating}>{mine ? 'แก้ไขรีวิว' : 'ส่งรีวิว'}</button>
            </form>
          )}
        {reviews.map(r => <div className="said" key={r.userId}><b>{r.userName}</b><Stars value={r.rating} /><time>{dateTh(r.at)}</time>{r.text && <p>{r.text}</p>}</div>)}
        {!reviews.length && <p className="note">ยังไม่มีรีวิว</p>}
      </div>
      <div>
        <h3>ความคิดเห็น</h3>
        {me && (
          <form onSubmit={async e => { e.preventDefault(); if (await act(() => call('POST', `items/${item.id}/comments`, { text: comment }))) setComment(''); }}>
            <textarea id="comment-text" rows={2} aria-label="ความคิดเห็น" placeholder="ถามหรือเสนอแนะเจ้าของผลงาน" value={comment} onChange={e => setComment(e.target.value)} />
            <button className="btn" disabled={!comment.trim()}>ส่งความคิดเห็น</button>
          </form>
        )}
        {comments.map(c => (
          <div className="said" key={c.id}><b>{c.userName}</b><time>{dateTh(c.at)}</time><p>{c.text}</p>
            {me && (me.role === 'admin' || me.id === c.userId) && <button className="link" aria-label={`ลบความคิดเห็นของ ${c.userName}`} onClick={async () => {
              if (await hub.confirm({ title: 'ลบความคิดเห็นนี้?', note: 'ลบแล้วนำกลับมาไม่ได้', yes: 'ลบความคิดเห็น' })) act(() => call('DELETE', `comments/${c.id}`), 'ลบความคิดเห็นแล้ว');
            }}>ลบ</button>}</div>
        ))}
        {!comments.length && <p className="note">ยังไม่มีความคิดเห็น</p>}
      </div>
    </div>
  );
}

export function Quality({ type, content, sample }: { type: Item['type']; content: Content; sample: string }) {
  const checks = checksFor(type, content, sample);
  return (
    <div className="quality">
      <p><strong>{scoreOf(checks)}</strong> จาก 100 คะแนน วัดความครบถ้วนของโครงสร้าง ไม่ได้วัดว่าคำตอบของ AI ถูกต้อง</p>
      <ul>{checks.map(c => (
        <li key={c.label} className={c.ok ? 'ok' : ''}>{c.ok ? <Check size={18} aria-label="ผ่าน" /> : <X size={18} aria-label="ยังไม่ผ่าน" />}<span><b>{c.label}</b>{!c.ok && <small>{c.tip}</small>}</span><i>{c.ok ? c.points : 0}/{c.points}</i></li>
      ))}</ul>
    </div>
  );
}

function Versions({ detail, mayEdit, act }: { detail: ItemDetail; mayEdit: boolean; act(change: () => Promise<unknown>, done?: string): Promise<boolean> }) {
  const { item, versions } = detail;
  const hub = useHub();
  const [open, setOpen] = useState<{ version: number; text: string } | null>(null);
  const show = async (version: number) => {
    if (open?.version === version) return setOpen(null);
    try {
      const old = await call<Content>('GET', `items/${item.id}/versions/${version}`);
      setOpen({ version, text: compile(item.type, item.title, old) });
    } catch (e) { hub.say((e as Error).message); }
  };
  return (
    <ul className="versions">{versions.map(v => (
      <li key={v.version}>
        <b>เวอร์ชัน {v.version}{v.version === item.version && ' (ใช้อยู่)'}</b><span>{v.note}</span><time>{v.byName} {dateTh(v.at)}</time>
        <span className="row">
          <button className="btn small" aria-expanded={open?.version === v.version} onClick={() => show(v.version)}>{open?.version === v.version ? 'ซ่อน' : 'ดูเนื้อหา'}</button>
          {mayEdit && v.version !== item.version && <button className="btn small" onClick={() => act(() => call('POST', `items/${item.id}/restore`, { version: v.version }), `กลับไปใช้เวอร์ชัน ${v.version} แล้ว`)}>กลับไปใช้เวอร์ชันนี้</button>}
        </span>
        {open?.version === v.version && <pre tabIndex={0}>{open.text}</pre>}
      </li>
    ))}</ul>
  );
}

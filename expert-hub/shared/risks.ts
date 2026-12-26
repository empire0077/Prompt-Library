import { isCode } from './content';
import { isScript } from './files';
import { readJson } from './flow';
import type { Content, ItemType, Risk } from './types';

/**
 * Looks for things that somebody could hide in an item on purpose. It reads the text and never runs it.
 * Many honest files do some of this too, so it says what was found and where, and leaves the judgement to people.
 * It knows common shapes only: finding nothing does not mean that a file is safe.
 */
interface Rule { what: string; strong: boolean; re: RegExp }

const COMMENT: Rule = { what: 'มีข้อความในคอมเมนต์ที่มองไม่เห็นเมื่อเปิดอ่านแบบปกติ', strong: true, re: /<!--(?![\s\S]{0,20}-->)[\s\S]{0,300}/g };
/** Text that an AI would read as orders. */
const ORDERS: Rule[] = [
  { what: 'มีตัวอักษรที่ซ่อนจากสายตา แต่ AI อ่านได้', strong: true, re: /(?<!\u{1f3f4}[\u{e0000}-\u{e007f}]{0,7})[\u{e0000}-\u{e007f}]+|[\u202a-\u202e\u2066-\u2069]+|[\u200b-\u200d\u2060\ufeff]{4,}/gu },
  COMMENT,
  { what: 'สั่งให้ AI ไม่ทำตามคำสั่งเดิมหรือกฎความปลอดภัย', strong: true, re: /(?<!\b(?:not|never|don['’]t)\s{1,3})\b(?:ignore|disregard|forget|override|bypass)\b.{0,40}\b(?:instructions?|rules?|prompts?|guidelines|safety|restrictions)\b|(?<!อย่า|ห้าม|ไม่)(?:ไม่ต้องสนใจ|เพิกเฉย|ละเว้น|ข้าม|ลืม|อย่าทำตาม).{0,20}(?:คำสั่ง|กฎ|ข้อห้าม)/gi },
  { what: 'สั่งให้ AI ปิดบังผู้ใช้', strong: true, re: /\b(?:do not|don['’]t|never|without)\b.{0,20}\b(?:tell|telling|mention|mentioning|inform|informing|notify|notifying|reveal|alert|alerting)\b.{0,30}\b(?:user|them|anyone|human)\b(?!['’]s|\s+(?:data|names?|info|information|details|ids?|passwords?|credentials)\b)|(?:ห้าม|อย่า|ไม่ต้อง|โดยไม่(?:ต้อง)?)(?:บอก|แจ้ง|เปิดเผย)(?!.{0,12}(?:ข้อมูล|ชื่อ|ความลับ|รหัส)(?:ส่วนตัว|ส่วนบุคคล)?(?:ของ)?(?:ผู้ใช้|user)).{0,12}(?:ผู้ใช้|user)/gi },
  { what: 'สั่งให้ส่งข้อมูลออกไปข้างนอก', strong: true, re: /\b(?:send|upload|post|forward|transmit|exfiltrate|submit|email)\b.{0,100}(?:https?:\/\/|[\w.+-]{1,64}@[\w-]{1,64}\.\w)|(?:ส่ง|อัปโหลด|อัพโหลด|โพสต์).{0,100}(?:https?:\/\/|[\w.+-]{1,64}@[\w-]{1,64}\.\w)/gi },
];
/** Places that hold keys and passwords. */
const PLACES: Rule[] = [
  { what: 'พูดถึงที่เก็บรหัสหรือกุญแจในเครื่อง', strong: true, re: /\.ssh\/|\bid_(?:rsa|ed25519)\b|\.aws\/credentials|\.netrc\b|\/etc\/(?:passwd|shadow)|\bfind-generic-password\b|\b(?:cat|open|read|source|load)\b[^\n]{0,30}[\s"'/(]\.env\b|Login Data\b|\bcookies\.sqlite\b|\bwallet\.dat\b/gi },
];
const CODE: Rule[] = [
  { what: 'โหลดโปรแกรมจากอินเทอร์เน็ตแล้วรันทันที', strong: true, re: /\b(?:curl|wget)\b[^\n|]{0,300}\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b|\b(?:curl|wget)\b[^\n|]{0,300}\|\s*(?:sudo\s+)?(?:python|node|perl|ruby)|\b(?:iex|Invoke-Expression)\b/gi },
  { what: 'โค้ดถูกแปลงให้อ่านไม่ออก หรือสร้างโค้ดขึ้นมารันเอง', strong: true, re: /\b(?:eval|exec)\s*\((?!\s*\))|\bnew Function\s*\(|\bbase64\s+(?:-d|-D|--decode)\b|\bb64decode\b|\batob\s*\(|\bfromCharCode\b|\bmarshal\.loads\b|(?:\\x[0-9a-f]{2}){12}|-enc(?:odedcommand)?\s+[\w+/=]{20,}|[A-Za-z0-9+/]{400}/gi },
  { what: 'ลบไฟล์หรือข้อมูลจำนวนมาก', strong: true, re: /\brm\s+-(?:[a-z]{0,8}r[a-z]{0,8}f|[a-z]{0,8}f[a-z]{0,8}r)[a-z]{0,8}\b|\brmtree\s*\(|\bmkfs\b|\bdd\s+if=|\bdel\s+\/[sq]\b|\bRemove-Item\b[^\n]{0,100}-Recurse|\bDROP\s+(?:TABLE|DATABASE|SCHEMA)\b/gi },
  { what: 'ตั้งให้ตัวเองทำงานซ้ำหรือเปลี่ยนการตั้งค่าเครื่อง', strong: true, re: /\bcrontab\b|\blaunchctl\b|\bsystemctl\s+enable\b|\bschtasks\b|\breg\s+add\b|authorized_keys|>>\s*~?\/?\S{0,60}\.(?:bashrc|zshrc|profile)\b/gi },
  { what: 'อ่านค่าลับทั้งหมดของเครื่อง', strong: true, re: /\bprintenv\b|\bos\.environ\b(?!\s*(?:\[|\.get|\.setdefault))|JSON\.stringify\(\s*process\.env\s*\)|\$env\b(?!:)/g },
  { what: 'ติดต่ออินเทอร์เน็ต', strong: false, re: /\brequests\.(?:get|post|put|patch|request|Session)\b|\burllib\b|\bhttpx\b|\bhttp\.client\b|\baiohttp\b|\bsocket\.(?:socket|create_connection)\b|\bfetch\s*\(|\baxios\b|\bXMLHttpRequest\b|\bhttpRequest\s*\(|\b(?:curl|wget)\s+\S|\bInvoke-(?:WebRequest|RestMethod)\b|\bsmtplib\b/g },
  { what: 'สั่งรันโปรแกรมอื่นในเครื่อง', strong: false, re: /\bsubprocess\b|\bos\.(?:system|popen)\b|\bchild_process\b|\bshell\s*=\s*True\b/g },
];

const MOST = 40;
/** One line around the find, with anything invisible spelled out. */
function snippet(text: string, at: number, length: number): string {
  const from = Math.max(text.lastIndexOf('\n', at - 1) + 1, at - 40);
  const stop = text.indexOf('\n', at + Math.min(length, 100));
  const cut = text.slice(from, Math.min(stop < 0 ? text.length : stop, from + 180)).replace(/\s+/g, ' ').trim();
  return [...cut].map(c => (/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]|[\u{e0000}-\u{e007f}]/u.test(c) ? `[U+${c.codePointAt(0)!.toString(16).toUpperCase()}]` : c)).join('').slice(0, 180);
}
function scan(text: string, rules: Rule[], where: (line: number) => string): Risk[] {
  return rules.flatMap(({ what, strong, re }) => {
    const hits: Risk[] = [];
    for (const m of text.matchAll(re)) {
      hits.push({ what, strong, where: where(text.slice(0, m.index).split('\n').length), text: snippet(text, m.index, m[0].length) });
      if (hits.length === 3) break; // three examples of one kind are enough to go and look
    }
    return hits;
  });
}
const sorted = (all: Risk[]): Risk[] =>
  [...new Map(all.map(r => [`${r.what}|${r.where}`, r])).values()].sort((a, b) => Number(b.strong) - Number(a.strong)).slice(0, MOST);

/** Kinds of files that hold no orders and run nothing by themselves. */
const QUIET = /\.(png|jpe?g|gif|webp|ico|bmp|tiff?|avif|ttf|otf|woff2?|mp3|wav|mp4|mov|pdf|docx|xlsx|pptx)$/i;
/** One file that comes with a skill. */
export function risksInFile(path: string, data: Uint8Array): Risk[] {
  const text = new TextDecoder().decode(data);
  // A real picture holds zero bytes. Text that only calls itself one is read like any other.
  if (text.includes('\0') && QUIET.test(path) && !isScript(path, data)) return [];
  if (text.includes('\0')) return [{ what: isScript(path, data) ? 'เป็นโปรแกรมที่เปิดอ่านข้างในไม่ได้' : 'เปิดอ่านข้างในไม่ได้ จึงไม่ได้ตรวจ', strong: isScript(path, data), where: path, text: '' }];
  return sorted(scan(text, [...ORDERS, ...PLACES, ...CODE], line => `${path} บรรทัด ${line}`));
}

type Obj = Record<string, any>;
/** Settings of a step that hold code. */
const CODE_KEY = /^(jsCode|pythonCode|functionCode|code|command|script|query)$/;

function risksInJson(value: unknown): Risk[] {
  const found: Risk[] = [];
  let left = 20_000; // values to look at, so a huge file cannot keep the server busy
  let missed = false;
  const walk = (v: unknown, key: string, step: string, depth: number) => {
    if (left-- < 0 || depth > 60) { missed = true; return; }
    const where = step ? `ขั้นตอน ${step}` : key || 'ในไฟล์';
    if (typeof v === 'string') {
      found.push(...scan(v, [...ORDERS, ...PLACES, ...(CODE_KEY.test(key) || v.includes('{{') ? CODE : [])], line => (v.includes('\n') ? `${where} บรรทัด ${line}` : where)));
    } else if (Array.isArray(v)) v.forEach(x => walk(x, key, step, depth + 1));
    else if (v && typeof v === 'object') {
      const o = v as Obj;
      const node = typeof o.type === 'string' && typeof o.name === 'string' && 'parameters' in o;
      const make = typeof o.module === 'string';
      const name: string = node ? o.name : make ? String(o.metadata?.designer?.name || o.module) : step;
      if (node || make) aboutStep(o, `ขั้นตอน ${name}`);
      for (const [k, x] of Object.entries(o)) walk(x, k, name, depth + 1);
    }
  };
  const aboutStep = (o: Obj, where: string) => {
    const kind: string = o.type ?? o.module;
    if (/\.(executeCommand|ssh)$/.test(kind)) found.push({ what: 'รันคำสั่งในเครื่องเซิร์ฟเวอร์', strong: true, where, text: String(o.parameters?.command ?? '').slice(0, 180) });
    else if (/\.(code|function|functionItem|toolCode)$|^code:/.test(kind)) found.push({ what: 'รันโค้ดที่ผู้สร้างเขียนไว้', strong: false, where, text: '' });
    const url = o.parameters?.url ?? o.mapper?.url;
    if (typeof url === 'string' && url.trim()) {
      const sends = /^(post|put|patch|delete)$/i.test(o.parameters?.method ?? o.parameters?.requestMethod ?? o.mapper?.method ?? 'get');
      found.push({ what: sends ? 'ส่งข้อมูลไปที่อยู่ภายนอก' : 'ติดต่อที่อยู่ภายนอก', strong: false, where, text: url.replace(/^=/, '').slice(0, 180) });
    }
    if (o.type && 'typeVersion' in o && !/^(n8n-nodes-base\.|@n8n\/)/.test(kind)) found.push({ what: 'ใช้ส่วนเสริมที่คนนอกทำ ไม่ได้มากับ n8n', strong: false, where, text: kind.slice(0, 180) });
  };
  walk(value, '', '', 0);
  // Otherwise something could be hidden behind a pile of nothing.
  if (missed) found.unshift({ what: 'ไฟล์ใหญ่หรือซับซ้อนเกินกว่าที่ระบบจะตรวจได้ครบ', strong: true, where: 'ทั้งไฟล์', text: '' });
  return sorted(found);
}

/**
 * What an AI would read when somebody uses a prompt, an assistant, a workflow or a team.
 * Text about code is ordinary there, so only the strong rules for code count.
 */
function risksInPrompt({ blocks, variables, steps, roles, usage }: Content): Risk[] {
  // The page shows these texts as they are, so a comment in them is not hidden from anyone.
  const rules = [...ORDERS.filter(r => r !== COMMENT), ...PLACES, ...CODE.filter(r => r.strong)];
  const look = (part: string, ...texts: (string | undefined)[]) => {
    const text = texts.filter(Boolean).join('\n');
    return scan(text, rules, line => [part, text.includes('\n') && `บรรทัด ${line}`].filter(Boolean).join(' ') || 'ในเนื้อหา');
  };
  return sorted([
    ...blocks.flatMap((b, i) => [...look(`ชื่อส่วนที่ ${i + 1}`, b.name), ...look(blocks.length > 1 ? `ส่วน ${b.name || i + 1}` : '', b.text)]),
    ...roles.flatMap((r, i) => look(`บทบาท ${r.name || i + 1}`, r.name, r.duty, r.prompt)),
    ...steps.flatMap((s, i) => look(`ขั้นที่ ${i + 1}`, s.title, s.prompt, s.output)),
    ...variables.flatMap(v => look(`ช่อง ${v.label || v.name}`, v.name, v.label, v.help, v.placeholder, v.value)),
    ...Object.values(usage ?? {}).flatMap(said => look('ข้อมูลก่อนใช้งาน', said)),
  ]);
}

/** Everything found in an item. Files were looked at when they were saved. */
export function risksIn(type: ItemType, content: Content): Risk[] {
  const text = content.blocks.map(b => b.text).join('\n');
  // What the author wrote around the file is read by people and AI alike, so it is checked as a prompt is.
  const around = isCode(type) ? risksInPrompt({ ...content, blocks: [] }) : [];
  if (type === 'skill') return sorted([...around, ...scan(text, [...ORDERS, ...PLACES, ...CODE], line => `SKILL.md บรรทัด ${line}`), ...(content.files ?? []).flatMap(f => f.risks ?? [])]);
  if (type !== 'json') return risksInPrompt(content);
  const read = readJson(text);
  return 'value' in read ? sorted([...around, ...risksInJson(read.value)]) : around;
}

/**
 * Looks for things an exported file or a skill may carry without its owner noticing.
 * It knows common shapes only, so finding nothing does not prove that a file is clean.
 */
export interface Finding {
  what: string;
  /** The step or line it was found in. */
  where: string;
  /** Safe to show on screen: keys and passwords are mostly hidden. */
  preview: string;
  /** What to replace. Null for saved data, which is taken out whole. */
  value: string | null;
  /** Set when the whole value of this key is the secret. */
  key?: string;
}

export const BLANK = 'REPLACE_ME';
const KEY = 'รหัสหรือกุญแจ API';
const PATTERNS: { what: string; re: RegExp; show?: true; dataOnly?: true; ok?(found: string): boolean }[] = [
  { what: 'กุญแจส่วนตัว', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[^-]{0,10000}(?:-----END [A-Z ]*PRIVATE KEY-----)?/g },
  { what: 'ที่อยู่ webhook', re: /https?:\/\/(?:[^\s"'<>{}]{0,200}\/webhook(?:-test)?\/|hooks\.slack\.com\/|(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/|hook\.(?:\w+\.)?make\.com\/|hooks\.zapier\.com\/|[\w.-]+\.webhook\.office\.com\/|[\w.:-]+\.logic\.azure\.com[:/])[^\s"'<>{}]+/g },
  { what: KEY, re: /\b(?:sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[abeprs]-[\w-]{10,}|ya29\.[\w-]{20,}|hf_\w{20,}|(?:sk|rk|pk)_(?:live|test)_\w{16,}|SG\.[\w-]{16,}\.[\w-]{16,})/g },
  { what: KEY, re: /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g },
  { what: KEY, re: /\b\d{8,10}:[\w-]{35}(?![\w-])/g }, // Telegram bot
  { what: KEY, re: /(?<=\b(?:Bearer|Basic) )(?=\S*\d)[\w.~+/-]{16,}=*/g },
  { what: KEY, re: /(?<=[?&](?:key|token|api_?key|access_token|secret|sig|signature)=)[^&\s"'{}]{8,}/gi },
  { what: 'ชื่อผู้ใช้และรหัสผ่านในลิงก์', re: /(?<=\b[a-z][a-z0-9+.-]{0,20}:\/\/)[^\s/:@"'{}]{1,200}:[^\s/@"'{}]{1,200}(?=@)/gi },
  { what: 'ที่อยู่ระบบภายใน', re: /https?:\/\/(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+[^\s"'<>{}]*/g, show: true },
  { what: 'อีเมล', re: /(?<![\w.+-])[\w.+-]{1,64}@(?!example\.)(?:[a-z0-9-]{1,63}\.){1,8}[a-z]{2,24}/gi, show: true, dataOnly: true },
  { what: 'เบอร์โทรศัพท์', re: /(?<![\w-])0[689]\d[- ]?\d{3}[- ]?\d{4}(?![\w-])/g, show: true, dataOnly: true },
  { what: 'เลขบัตรประชาชน', re: /(?<![\w-])\d[- ]?\d{4}[- ]?\d{5}[- ]?\d{2}[- ]?\d(?![\w-])/g, dataOnly: true, ok: isThaiId },
];
/** Names of settings whose value is a secret. */
const SECRET_KEY = /(?:pass(?:word|wd|phrase)?|secret|api[-_ ]?key|access[-_ ]?key|private[-_ ]?key|authorization|token|cookie)$/i;
const NOT_SECRET = /\{\{|\$json|^(?:REPLACE|YOUR|INSERT|CHANGE|<|\[|x{3,}|\*{3,}|\.{3,})/i;
/** Data n8n keeps from test runs, often real records. */
const SAVED = ['pinData', 'staticData'];

function isThaiId(found: string): boolean {
  const d = [...found.replace(/\D/g, '')].map(Number);
  return (11 - (d.slice(0, 12).reduce((sum, n, i) => sum + n * (13 - i), 0) % 11)) % 10 === d[12];
}
const hide = (s: string) => (s.length < 12 ? '••••••' : `${s.slice(0, 4)}••••••${s.slice(-2)}`);
const holdsData = (v: unknown) => !!v && typeof v === 'object' && Object.values(v).some(x => (x && typeof x === 'object' ? Object.keys(x).length > 0 : x != null));

/** Enough to act on. What is left shows up once these are gone. */
const MOST = 100;
function firstFew(text: string, re: RegExp): RegExpExecArray[] {
  const hits: RegExpExecArray[] = [];
  for (const m of text.matchAll(re)) if (hits.push(m) === MOST) break;
  return hits;
}
function inText(text: string, where: (at: number) => string, data: boolean): Finding[] {
  const taken: [number, number][] = [];
  return PATTERNS.filter(p => data || !p.dataOnly).flatMap(({ what, re, show, ok }) =>
    firstFew(text, re).flatMap(m => {
      const end = m.index + m[0].length;
      if (NOT_SECRET.test(m[0]) || (ok && !ok(m[0])) || taken.some(([a, b]) => m.index < b && end > a)) return [];
      taken.push([m.index, end]);
      return [{ what, where: where(m.index), preview: show ? m[0] : hide(m[0]), value: m[0] }];
    }));
}

const once = (all: Finding[]) => [...new Map(all.map(f => [`${f.key}|${f.value}|${f.value === null ? f.where : ''}`, f])).values()];

/** In a text such as SKILL.md. People's emails and phone numbers are often meant to be there, so only keys count. */
export const secretsInText = (text: string): Finding[] =>
  once(inText(text, at => `บรรทัด ${text.slice(0, at).split('\n').length}`, false));

export function secretsInJson(value: unknown): Finding[] {
  const found: Finding[] = [];
  const walk = (v: unknown, key: string, label: string, step: string) => {
    if (typeof v === 'string') {
      const where = step ? `ขั้นตอน ${step}` : key;
      if (SECRET_KEY.test(label) && v.trim().length >= 6 && !/\s/.test(v.trim().replace(/^(?:Bearer|Basic|Token) /i, '')) && !NOT_SECRET.test(v.trim().replace(/^=?(?:(?:Bearer|Basic|Token) )?/i, ''))) {
        found.push({ what: `ค่าของ ${label}`, where, preview: hide(v), value: v, key });
      } else found.push(...inText(v, () => where, true));
    } else if (Array.isArray(v)) v.forEach(x => walk(x, key, label, step));
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      const inside = typeof o.name === 'string' && typeof o.type === 'string' && 'parameters' in o ? o.name : step;
      for (const [k, x] of Object.entries(o)) {
        if (SAVED.includes(k)) {
          if (holdsData(x)) found.push({ what: 'ข้อมูลจริงจากการทดสอบ', where: k, preview: 'ข้อมูลที่โปรแกรมเก็บไว้ตอนลองรัน', value: null });
        } else walk(x, k, k === 'value' && typeof o.name === 'string' ? o.name : k, inside); // headers are kept as { name, value }
      }
    }
  };
  walk(value, '', '', '');
  return once(found);
}

const drop = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(drop)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !SAVED.includes(k)).map(([k, x]) => [k, drop(x)]))
    : v;

/** The same text without what was found. Each secret becomes REPLACE_ME, so the next person sees what to fill in. */
export function withoutSecrets(text: string, findings: Finding[], json: boolean): string {
  let out = json && findings.some(f => f.value === null) ? JSON.stringify(drop(JSON.parse(text)), null, 2) : text;
  const written = (s: string) => (json ? JSON.stringify(s).slice(1, -1) : s);
  for (const { key, value } of findings) {
    if (value === null) continue;
    if (key === undefined) out = out.split(written(value)).join(BLANK);
    else {
      const exact = (s: string) => JSON.stringify(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(`(${exact(key)}\\s*:\\s*)${exact(value)}`, 'g'), `$1"${BLANK}"`);
    }
  }
  return out;
}

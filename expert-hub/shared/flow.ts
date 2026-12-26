/** Reads what an exported automation does, so people can see it before they download it. Nothing is ever run. */
export interface FlowStep {
  name: string;
  /** What the step uses, such as "Google Sheets". */
  kind: string;
  start: boolean;
  /** Runs code or a command that somebody else wrote. */
  code: boolean;
  off: boolean;
}
export interface Flow {
  /** The program the file comes from, or null when it is not one this page can read. */
  app: string | null;
  name: string;
  steps: FlowStep[];
  /** Accounts and services that whoever uses the file has to connect themselves. */
  services: string[];
}

type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The value in the text, or what is wrong with it in words a person can act on. */
export function readJson(text: string): { value: unknown } | { problem: string } {
  if (!text.trim()) return { problem: 'วางข้อความ JSON หรือเปิดไฟล์ก่อนบันทึก' };
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' ? { value } : { problem: 'ข้อความนี้ไม่ใช่ไฟล์ JSON ที่ส่งออกจากโปรแกรม ไฟล์ควรขึ้นต้นด้วย { หรือ [' };
  } catch (e) {
    const said = (e as Error).message;
    const at = /position (\d+)/.exec(said)?.[1];
    const line = /line (\d+)/.exec(said)?.[1] ?? (at && text.slice(0, Number(at)).split('\n').length);
    return { problem: `JSON เขียนไม่ถูกรูปแบบ${line ? ` ดูที่บรรทัด ${line}` : ''} ลองส่งออกไฟล์จากโปรแกรมใหม่อีกครั้ง` };
  }
}

const SPELLED: [RegExp, string][] = [
  [/\bLm Chat\b/, 'Chat model'], [/\bOpen Ai\b/g, 'OpenAI'], [/\bHttp\b/g, 'HTTP'], [/\bApi\b/g, 'API'], [/\bAi\b/g, 'AI'],
  [/\bGithub\b/g, 'GitHub'], [/\bGitlab\b/g, 'GitLab'], [/\bMy Sql\b/g, 'MySQL'], [/\bRss\b/g, 'RSS'], [/\bCsv\b/g, 'CSV'], [/\bUrl\b/g, 'URL'], [/\bJson\b/g, 'JSON'],
];
/** "googleSheets" and "google-sheets" become "Google Sheets". */
function spell(id: string): string {
  const words = id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_-]+/).filter(Boolean);
  return SPELLED.reduce((s, [from, to]) => s.replace(from, to), words.map(w => w[0].toUpperCase() + w.slice(1)).join(' '));
}
const hostOf = (url: unknown): string => /^=?https?:\/\/([a-z0-9.-]+\.[a-z]{2,})(?=[/:?]|$)/i.exec(str(url))?.[1].toLowerCase() ?? '';

const isN8n = (v: unknown): v is Obj => isObj(v) && Array.isArray(v.nodes) && isObj(v.connections) && v.nodes.every((n: unknown) => isObj(n) && typeof n.type === 'string');
const isMake = (v: unknown): v is Obj => isObj(v) && Array.isArray(v.flow) && v.flow.length > 0 && v.flow.every((m: unknown) => isObj(m) && typeof m.module === 'string');

function readN8n(flow: Obj): Pick<Flow, 'steps' | 'services'> {
  const nodes: Obj[] = flow.nodes.filter((n: Obj) => !/stickyNote$/.test(n.type));
  const starts = (n: Obj) => /(trigger|\.webhook|\.cron|\.start)$/i.test(n.type);
  // In the order the work flows: from each starting point along the connections, then whatever is left.
  const byName = new Map(nodes.map(n => [str(n.name), n]));
  const order = new Set<Obj>();
  const queue = nodes.filter(starts);
  const follow = () => {
    for (let n = queue.shift(); n; n = queue.shift()) {
      if (order.has(n)) continue;
      order.add(n);
      const outputs = flow.connections[str(n.name)];
      for (const lane of isObj(outputs) ? Object.values(outputs).flat(2) : []) {
        const next = isObj(lane) && byName.get(str(lane.node));
        if (next) queue.push(next);
      }
    }
  };
  follow();
  for (const n of nodes) { queue.push(n); follow(); }

  const services = new Set<string>();
  for (const n of nodes) {
    for (const key of isObj(n.credentials) ? Object.keys(n.credentials) : []) {
      services.add(/^http(Header|Basic|Query|Digest|Custom|Bearer)?Auth$/i.test(key) ? 'รหัสของ API ที่เรียก' : spell(key.replace(/(OAuth2?)?(Api|Auth)?$/, '')) || spell(key));
    }
    const host = hostOf(n.parameters?.url);
    if (host) services.add(host);
  }
  return {
    services: [...services],
    steps: [...order].map(n => ({
      name: str(n.name) || spell(n.type.split('.').pop()!), kind: spell(n.type.split('.').pop()!.replace(/(?<=.)Trigger$/, '')),
      start: starts(n), code: /\.(code|function|functionItem|executeCommand|ssh|toolCode)$/.test(n.type), off: n.disabled === true,
    })),
  };
}

/** Parts of Make itself, which need no account. */
const MAKE_OWN = new Set(['builtin', 'util', 'json', 'csv', 'xml', 'regexp', 'http', 'gateway', 'datastore', 'scenario-service', 'math', 'code', 'text-parser']);
function readMake(flow: Obj): Pick<Flow, 'steps' | 'services'> {
  const steps: FlowStep[] = [];
  const services = new Set<string>();
  const read = (modules: unknown) => {
    for (const m of Array.isArray(modules) ? modules.filter(isObj) : []) {
      const [app, action = ''] = str(m.module).split(':');
      steps.push({ name: str(m.metadata?.designer?.name) || spell(action) || spell(app), kind: spell(app), start: !steps.length, code: app === 'code', off: false });
      if (app && !MAKE_OWN.has(app)) services.add(spell(app));
      const host = hostOf(m.mapper?.url);
      if (host) services.add(host);
      for (const route of Array.isArray(m.routes) ? m.routes : []) read(route?.flow);
      read(m.onerror);
    }
  };
  read(flow.flow);
  return { steps, services: [...services] };
}

export function readFlow(value: unknown): Flow {
  const flows = Array.isArray(value) ? value : [value]; // several n8n workflows can be exported as one list
  const known = flows.length > 0 && flows.every(isN8n) ? { app: 'n8n', read: readN8n } : flows.length > 0 && flows.every(isMake) ? { app: 'Make', read: readMake } : null;
  const name = isObj(flows[0]) ? str(flows[0].name).trim() : '';
  if (!known) return { app: null, name, steps: [], services: [] };
  const parts = flows.map(f => known.read(f));
  return { app: known.app, name, steps: parts.flatMap(p => p.steps), services: [...new Set(parts.flatMap(p => p.services))] };
}

/** What a JSON item's text holds. Null when it cannot be parsed. */
export function flowIn(text: string): Flow | null {
  const read = readJson(text);
  return 'value' in read ? readFlow(read.value) : null;
}

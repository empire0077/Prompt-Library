/** Illustrations for the stories on the home page. Colours come from the theme (--i-…), so each theme recolours them. */
export type SceneName = 'stage' | 'meeting' | 'data' | 'contract' | 'team';

const DEEP = 'var(--i-deep)', MAIN = 'var(--i-main)', WARM = 'var(--i-warm)', PALE = 'var(--i-pale)', MID = 'var(--i-mid)';
const at = (x: number, y: number, turn = 0, size = 1) => `translate(${x} ${y}) rotate(${turn}) scale(${size})`;

function Paper({ x, y, turn = 0, size = 1, fill = PALE, ink = MID, lines = 5 }: { x: number; y: number; turn?: number; size?: number; fill?: string; ink?: string; lines?: number }) {
  return (
    <g transform={at(x, y, turn, size)}>
      <path d="M-46 -60h68l24 24v96h-92z" fill={fill} /><path d="M22 -60v24h24z" fill={ink} />
      {Array.from({ length: lines }, (_, i) => <rect key={i} x="-32" y={-26 + i * 15} width={[62, 50, 58, 36, 54][i % 5]} height="6" rx="3" fill={ink} />)}
    </g>
  );
}

function Person({ x, y, size = 1, body = WARM, head = PALE }: { x: number; y: number; size?: number; body?: string; head?: string }) {
  return <g transform={at(x, y, 0, size)}><circle cy="-52" r="27" fill={head} /><path d="M-52 62v-28a52 52 0 0 1 104 0v28z" fill={body} /></g>;
}

function Pie({ x, y, r }: { x: number; y: number; r: number }) {
  return <g transform={at(x, y)}><circle r={r} fill={PALE} /><path d={`M0 0V${-r}A${r} ${r} 0 0 1 ${r} 0z`} fill={WARM} /><path d={`M0 0H${r}A${r} ${r} 0 0 1 0 ${r}z`} fill={MID} /></g>;
}

const Stage = () => (
  <>
    <circle cx="450" cy="230" r="215" fill={MAIN} />
    <g className="edge"><Paper x={212} y={100} turn={-14} size={.92} /></g><g className="edge"><Paper x={222} y={316} turn={11} size={.85} fill={MID} ink={DEEP} /></g><g className="edge"><Pie x={690} y={96} r={48} /></g>
    <g className="edge"><Paper x={694} y={318} turn={13} size={.92} fill={WARM} ink={DEEP} /></g>
    <path d="M400 290l-34 96M500 290l34 96" stroke={PALE} strokeWidth="10" strokeLinecap="round" />
    <rect x="290" y="78" width="320" height="216" rx="12" fill={DEEP} /><rect x="302" y="90" width="296" height="192" rx="6" fill={PALE} />
    <rect x="326" y="112" width="120" height="12" rx="6" fill={DEEP} /><rect x="326" y="134" width="80" height="8" rx="4" fill={MID} />
    {[44, 70, 58, 104].map((h, i) => <rect key={i} x={330 + i * 38} y={262 - h} width="24" height={h} rx="4" fill={i === 3 ? WARM : MAIN} />)}
    <path d="M330 206L380 186L420 192L470 150" stroke={DEEP} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <Person x={560} y={358} size={1.05} /><path d="M530 380L490 262" stroke={WARM} strokeWidth="22" strokeLinecap="round" /><circle cx="488" cy="256" r="12" fill={PALE} />
  </>
);

const Meeting = () => (
  <>
    <circle cx="450" cy="210" r="205" fill={MAIN} />
    <g className="edge" transform="translate(120 -8) scale(.82)"><path d="M70 70h150a20 20 0 0 1 20 20v60a20 20 0 0 1-20 20h-90l-34 30v-30h-26a20 20 0 0 1-20-20v-60a20 20 0 0 1 20-20z" fill={MID} />{[0, 1, 2].map(i => <circle key={i} cx={105 + i * 40} cy="120" r="9" fill={DEEP} />)}</g>
    <g className="edge" transform="translate(42 -8) scale(.82)"><path d="M690 60h140a20 20 0 0 1 20 20v64a20 20 0 0 1-20 20h-20v30l-34-30h-86a20 20 0 0 1-20-20v-64a20 20 0 0 1 20-20z" fill={WARM} />{[0, 1, 2].map(i => <rect key={i} x="700" y={86 + i * 20} width={[110, 80, 96][i]} height="8" rx="4" fill={DEEP} />)}</g>
    <Person x={330} y={250} size={1.1} body={MID} /><Person x={570} y={250} size={1.1} /><Person x={450} y={226} size={1.1} body={PALE} head={WARM} />
    <rect x="200" y="300" width="500" height="40" rx="20" fill={DEEP} /><path d="M270 340v80M630 340v80" stroke={DEEP} strokeWidth="18" />
    <Paper x={450} y={272} size={.72} turn={-5} ink={MAIN} />
    <g className="edge"><Paper x={196} y={356} turn={-12} size={.7} /></g><g className="edge"><Paper x={706} y={352} turn={12} size={.7} fill={MID} ink={DEEP} /></g>
  </>
);

const Data = () => (
  <>
    <circle cx="450" cy="215" r="205" fill={MAIN} />
    <g className="edge"><Pie x={212} y={104} r={54} /></g><g className="edge"><Paper x={216} y={318} turn={-11} size={.85} fill={MID} ink={DEEP} /></g><g className="edge"><Paper x={692} y={106} turn={12} size={.88} /></g>
    <rect x="296" y="98" width="308" height="226" rx="12" fill={PALE} />
    {[0, 1, 2, 3, 4].map(r => [0, 1, 2, 3].map(c => <rect key={`${r}${c}`} x={312 + c * 70} y={114 + r * 40} width="62" height="32" rx="4" fill={r === 0 ? DEEP : r === 3 && c === 2 ? WARM : MID} opacity={r === 0 || (r === 3 && c === 2) ? 1 : .38} />))}
    <path d="M555 318l70 74" stroke={DEEP} strokeWidth="28" strokeLinecap="round" /><circle cx="492" cy="252" r="86" fill="none" stroke={DEEP} strokeWidth="18" />
    <g className="edge">{[60, 96, 78, 130].map((h, i) => <rect key={i} x={622 + i * 34} y={420 - h} width="24" height={h} rx="5" fill={i === 3 ? WARM : MID} />)}</g>
  </>
);

const Contract = () => (
  <>
    <circle cx="450" cy="215" r="205" fill={MAIN} />
    <g className="edge"><Paper x={216} y={112} turn={-13} size={.9} fill={MID} ink={DEEP} /></g><g className="edge"><Paper x={220} y={320} turn={9} size={.82} /></g><g className="edge"><Paper x={690} y={116} turn={13} size={.92} /></g>
    <g transform="rotate(-5 450 210)">
      <rect x="342" y="52" width="216" height="296" rx="12" fill={DEEP} /><rect x="356" y="78" width="188" height="256" rx="4" fill={PALE} /><rect x="410" y="40" width="80" height="34" rx="10" fill={WARM} />
      {[0, 1, 2, 3].map(i => <g key={i}><rect x="374" y={104 + i * 46} width="26" height="26" rx="6" fill={i < 3 ? MAIN : MID} />{i < 3 && <path d={`M380 ${117 + i * 46}l6 7l10-13`} stroke={PALE} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />}<rect x="412" y={108 + i * 46} width={[108, 90, 102, 76][i]} height="8" rx="4" fill={MID} /><rect x="412" y={121 + i * 46} width={[70, 60, 48, 52][i]} height="6" rx="3" fill={MID} opacity=".6" /></g>)}
    </g>
    <circle cx="590" cy="300" r="50" fill={WARM} /><path d="M568 300l16 18l30-36" stroke={DEEP} strokeWidth="11" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <g className="edge"><Pie x={704} y={330} r={42} /></g>
  </>
);

const Team = () => (
  <>
    <circle cx="450" cy="210" r="205" fill={MAIN} />
    <g className="edge"><Paper x={200} y={92} turn={-14} size={.8} /></g><g className="edge"><Paper x={702} y={96} turn={13} size={.8} fill={MID} ink={DEEP} /></g><g className="edge"><Pie x={196} y={336} r={42} /></g><g className="edge"><Paper x={706} y={332} turn={-10} size={.76} fill={WARM} ink={DEEP} /></g>
    <path d="M450 210L330 120M450 210L570 120M450 210L330 306M450 210L570 306" stroke={PALE} strokeWidth="8" strokeDasharray="2 16" strokeLinecap="round" />
    {[[330, 120, WARM, PALE], [570, 120, MID, PALE], [330, 306, PALE, WARM], [570, 306, WARM, PALE]].map(([x, y, body, head], i) => (
      <g key={i}><circle cx={x} cy={y} r="62" fill={DEEP} /><Person x={+x} y={+y + 14} size={.62} body={`${body}`} head={`${head}`} /></g>
    ))}
    <rect x="396" y="156" width="108" height="108" rx="26" fill={PALE} /><circle cx="430" cy="203" r="9" fill={DEEP} /><circle cx="470" cy="203" r="9" fill={DEEP} /><path d="M428 230q22 16 44 0" stroke={DEEP} strokeWidth="7" fill="none" strokeLinecap="round" /><path d="M450 156v-22" stroke={PALE} strokeWidth="8" /><circle cx="450" cy="128" r="10" fill={WARM} />
  </>
);

const SCENES = { stage: Stage, meeting: Meeting, data: Data, contract: Contract, team: Team };

export function Scene({ name }: { name: SceneName }) {
  const Drawing = SCENES[name];
  return <svg className="scene" viewBox="0 0 900 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="900" height="420" fill="var(--i-sky)" /><Drawing /></svg>;
}

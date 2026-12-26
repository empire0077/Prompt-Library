import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bracketsToSlots, compile, declared, emptyContent, fieldsOf, isSlotName, joined, oddSlots, placeholdersIn, renameField, SAMPLE, shapeOf, skillExtras, skillMeta, skillProblem } from '../shared/content';
import type { Content, Variable } from '../shared/types';
import { generate } from '../shared/generate';
import { MemoryStore } from '../shared/memoryStore';
import { checksFor, scoreOf } from '../shared/quality';
import samples from '../server/samples.json';
import { samplePicture } from '../shared/samplePictures';
import { benefit, cardText, recommend, search, shortTitle, similar } from '../shared/search';
import { STARTERS } from '../shared/starters';

const items = await MemoryStore.fromSeeds(STARTERS).listItems(null);
const first = (q: string) => search(items, q)[0]?.title;

test('search finds work described in everyday Thai', () => {
  assert.equal(first('ช่วยสรุปการประชุมหน่อย'), 'สรุปรายงานการประชุม');
  assert.equal(first('อยากทำ TOR'), 'จัดทำร่าง TOR');
  assert.match(first('ลูกค้าร้องเรียน')!, /ร้องเรียน/);
});

test('search matches across Thai and English', () => {
  assert.ok(search(items, 'meeting').some(i => i.title === 'เลขานุการประชุม'));
  assert.ok(search(items, 'slide').some(i => i.title === 'โค้ชเตรียมนำเสนอผู้บริหาร'));
});

test('an exact title match does not hide the rest of its category', () => {
  const make = (id: number, title: string) => ({ ...items[0], id, title, summary: '', tags: [], category: 'presentation' });
  const found = search([make(1, 'ทำสไลด์'), make(2, 'หาว่าผู้ฟังต้องการอะไร')], 'สไลด์');
  assert.deepEqual(found.map(i => i.id), [1, 2]);
});

test('search returns nothing for unrelated words, and everything for an empty query', () => {
  assert.equal(search(items, 'zzqx').length, 0);
  assert.equal(search(items, '  ').length, items.length);
});

test('translating is not confused with converting', () => {
  const [item] = items;
  assert.equal(search([{ ...item, title: 'แปลงไฟล์', summary: '', tags: [] }], 'แปล').length, 0);
});

test('one stray word in a longer query is not a match', () => {
  const [item] = items;
  const balloon = { ...item, title: 'บอลลูนลมร้อน', summary: '', tags: [], category: 'image-and-video' };
  assert.equal(search([balloon], 'ลาพักร้อนฮาวาย').length, 0);
  assert.equal(search([balloon], 'บอลลูน').length, 1);
});

test('a short Latin term only matches a whole word', () => {
  const [item] = items;
  assert.equal(search([{ ...item, title: 'through the door', summary: '', tags: [], category: 'finance' }], 'hr').length, 0);
});

test('recommendations follow the job, then what the person liked', () => {
  assert.equal(recommend(items, 'support', [])[0].item.category, 'document');
  const liked = items.filter(i => i.title === 'สรุปรายงานการประชุม');
  const picks = recommend(items, null, liked);
  assert.ok(picks.length > 0);
  assert.ok(!picks.some(p => p.item.id === liked[0].id));
  assert.match(picks[0].why, /^คล้ายกับ/);
  assert.deepEqual(recommend(items, null, []), []);
});

test('similar never lists the item itself', () => {
  for (const item of items) assert.ok(!similar(items, item).some(i => i.id === item.id));
});

test('blanks come from the text, each once, with saved labels', () => {
  const content = { ...emptyContent(), blocks: [{ name: '', text: 'ถึง {ชื่อ} จาก {ชื่อ} เรื่อง {topic}' }], variables: [{ name: 'topic', label: 'หัวข้อ' }, { name: 'unused' }] };
  assert.deepEqual(fieldsOf('prompt', content), [{ name: 'ชื่อ' }, { name: 'topic', label: 'หัวข้อ' }]);
  assert.equal(compile('prompt', '', content, { topic: '$& งบ' }), 'ถึง {ชื่อ} จาก {ชื่อ} เรื่อง $& งบ');
});

test('JSON in a prompt is not taken for a blank, and skill files are never filled', () => {
  const blocks = [{ name: '', text: '{"a": 1} { x: 2 }' }];
  assert.deepEqual(fieldsOf('prompt', { ...emptyContent(), blocks }), []);
  assert.deepEqual(fieldsOf('skill', { ...emptyContent(), blocks: [{ name: '', text: '{name}' }] }), []);
});

test('square brackets become blanks, but links do not', () => {
  assert.equal(bracketsToSlots('เขียน [หัวข้อ] ดู [เว็บ](https://x.y)'), 'เขียน {หัวข้อ} ดู [เว็บ](https://x.y)');
});

test('a compiled team names every role and stops for people', () => {
  const team = STARTERS.find(s => s.type === 'team')!;
  const out = compile('team', team.title, team.content);
  for (const r of team.content.roles) assert.ok(out.includes(r.name));
  assert.match(out, /หยุดรอให้คนตรวจ/);
});

test('cover outline marks blanks and stays inside its width', () => {
  const shape = shapeOf('prompt', { ...emptyContent(), blocks: [{ name: '', text: `${'ก'.repeat(500)}\nส่ง {ชื่อผู้รับ} ด้วย` }] });
  assert.ok(shape.every(row => row.reduce((s, n) => s + Math.abs(n), 0) <= 40));
  assert.ok(shape[1].some(n => n < 0));
});

test('a generated prompt meets every structure check except the sample', () => {
  const blocks = generate({ task: 'สรุปยอดขาย', role: 'นักวิเคราะห์การขาย', audience: 'ผู้จัดการฝ่ายขาย', source: '', output: 'ตาราง', limits: ['ห้ามแต่งข้อมูลหรือตัวเลขเอง'] });
  const failed = checksFor('prompt', { ...emptyContent(), blocks }, '').filter(c => !c.ok).map(c => c.label);
  assert.deepEqual(failed, ['มีตัวอย่างผลลัพธ์']);
});

test('quality points add up to 100 for every type', () => {
  for (const type of ['prompt', 'skill', 'agent', 'workflow', 'team', 'json'] as const) {
    assert.equal(checksFor(type, emptyContent(), '').reduce((s, c) => s + c.points, 0), 100);
    assert.equal(scoreOf(checksFor(type, emptyContent(), '')), 0);
  }
});

test('skill front matter is read', () => {
  assert.deepEqual(skillMeta('---\nname: "x"\ndescription: ทำงาน\n---\n# X'), { name: 'x', description: 'ทำงาน' });
  assert.deepEqual(skillMeta('# no front matter'), { name: '', description: '' });
});

test('short titles drop the shared opening words', () => {
  assert.deepEqual(shortTitle('ผู้เชี่ยวชาญด้านการวิเคราะห์ SWOT (SWOT Expert)'), { main: 'วิเคราะห์ SWOT', sub: 'SWOT Expert' });
  assert.deepEqual(shortTitle('[PEA TOR Draft] โครงร่าง'), { main: 'โครงร่าง', sub: 'PEA TOR Draft' });
});

test('search finds items by what people call their type', () => {
  assert.equal(search(items, 'agent')[0].type, 'agent');
  assert.equal(search(items, 'สร้างทีม AI ช่วยงาน')[0].type, 'team');
  assert.equal(search(items, 'workflow')[0].type, 'workflow');
});

test('cards lead with what an item does, not with background', () => {
  assert.equal(benefit('การนำเสนอที่ดีไม่ง่าย Prompt นี้ช่วยวิเคราะห์สไลด์'), 'ช่วยวิเคราะห์สไลด์');
  assert.equal(benefit('ผู้ช่วยด้านงบประมาณ ช่วยจัดสรรงบ'), 'ช่วยจัดสรรงบ');
  assert.equal(benefit('AI จะช่วยวิเคราะห์ Funnel'), 'ช่วยวิเคราะห์ Funnel');
  assert.equal(benefit('แปลงบันทึกเป็นรายงาน'), 'แปลงบันทึกเป็นรายงาน');
});

test('a card uses the short text until the owner changes the description', () => {
  const title = 'A/B Test Analysis';
  const summary = 'A/B testing is a statistical method to compare two variants and determine which performs better, enabling data-driven optimization decisions.';
  assert.match(cardText({ title, summary }), /^ช่วยดูผลทดสอบ 2 แบบ/);
  assert.equal(cardText({ title, summary: 'เทียบสองแบบ' }), 'เทียบสองแบบ');
  assert.equal(cardText({ title: 'ของใหม่', summary: 'ช่วยสรุปงาน' }), 'ช่วยสรุปงาน');
});

test('a sample picture is shown only with the text it was made from', () => {
  const file = readFileSync('shared/samplePictures.ts', 'utf8');
  const rows = [...file.matchAll(/^ {2}'(.+)': \[(\d+), '([\w-]+)', \d+(?:, true)?\],$/gm)];
  assert.equal(rows.length, 89);
  for (const [, title, length, name] of rows) {
    assert.ok(existsSync(`public/samples/${name}.webp`), name);
    assert.equal(samplePicture(title, 'x'.repeat(Number(length)))?.src, `./samples/${name}.webp`);
    assert.equal(samplePicture(title, 'ข้อความใหม่ของเจ้าของ'), null);
    assert.equal(samples[title as keyof typeof samples]?.length, Number(length), title);
  }
  assert.equal(samplePicture('ไม่มีภาพ', ''), null);
});

test('a renamed variable changes in every text, and a removed one becomes ordinary words', () => {
  const content = { ...emptyContent(), blocks: [{ name: '', text: '{a} และ {a} {ab}' }], steps: [{ title: 's', by: 'ai' as const, prompt: '{a}', output: '' }], variables: [{ name: 'a', label: 'ก', required: true }] };
  const next = renameField(content, 'a', 'ข้อมูล');
  assert.equal(next.blocks[0].text, '{ข้อมูล} และ {ข้อมูล} {ab}');
  assert.equal(next.steps[0].prompt, '{ข้อมูล}');
  assert.deepEqual(next.variables, [{ name: 'ข้อมูล', label: 'ก', required: true }]);
  const gone = renameField(content, 'a', null);
  assert.equal(gone.blocks[0].text, 'a และ a {ab}');
  assert.deepEqual(gone.variables, []);
  assert.deepEqual(['ชื่อ งาน', 'x_1', '1x', 'a{b', ''].map(isSlotName), [true, true, false, false, false]);
});

test('settings of a workflow are swapped without breaking the JSON', () => {
  const text = JSON.stringify({ to: 'YOUR_EMAIL', id: 'YOUR_EMAIL_ID', say: 'บรรทัด "หนึ่ง"', rate: '$&' });
  const content = { ...emptyContent(), blocks: [{ name: 'JSON', text }], variables: [{ name: 'YOUR_EMAIL' }, { name: 'YOUR_EMAIL_ID' }, { name: 'บรรทัด "หนึ่ง"' }, { name: 'ไม่มี' }] };
  assert.deepEqual(placeholdersIn(content), ['YOUR_EMAIL', 'YOUR_EMAIL_ID']);
  assert.deepEqual(fieldsOf('json', content).map(f => f.name), ['YOUR_EMAIL', 'YOUR_EMAIL_ID', 'บรรทัด "หนึ่ง"']);
  assert.equal(compile('json', '', content), text);
  assert.deepEqual(JSON.parse(compile('json', '', content, { YOUR_EMAIL: 'YOUR_EMAIL_ID"\n$&', YOUR_EMAIL_ID: '7', 'บรรทัด "หนึ่ง"': 'สอง' })), { to: 'YOUR_EMAIL_ID"\n$&', id: '7', say: 'สอง', rate: '$&' });
});

test('what a skill file says about itself is read, and broken names are pointed out', () => {
  const md = '---\nname: csv-check\ndescription: ตรวจไฟล์\nlicense: MIT\ncompatibility: Requires Python 3.12+\nmetadata:\n  author: me\n  version: "1.2"\n---\nx';
  assert.deepEqual(skillExtras(md), { requires: 'Requires Python 3.12+', license: 'MIT', tools: '', version: '1.2' });
  assert.equal(skillProblem(md), null);
  for (const bad of ['Csv', 'a--b', '-a', 'ชื่อ']) assert.match(skillProblem(md.replace('csv-check', bad))!, /a-z/);
});

const prompt = (text: string, variables: Variable[] = []): Content => ({ ...emptyContent(), blocks: [{ name: '', text }], variables });

test('{{name}} is a blank like {name}, and JSON around a blank keeps its braces', () => {
  const content = prompt('สรุป {{เอกสาร}} ให้ {{ ผู้อ่าน }} เป็น {"a": {ค่า}}');
  assert.deepEqual(fieldsOf('prompt', content).map(f => f.name), ['เอกสาร', 'ผู้อ่าน', 'ค่า']);
  assert.equal(compile('prompt', '', content, { เอกสาร: 'TOR', ค่า: '1' }), 'สรุป TOR ให้ {ผู้อ่าน} เป็น {"a": 1}');
  assert.equal(renameField(content, 'เอกสาร', 'ไฟล์').blocks[0].text, 'สรุป {ไฟล์} ให้ {{ ผู้อ่าน }} เป็น {"a": {ค่า}}');
  assert.equal(compile('json', '', prompt('{{ $json.name }} {{a}}')), '{{ $json.name }} {{a}}');
});

test('names that do not work are pointed out, code is not', () => {
  assert.deepEqual(oddSlots('{1ปี} {ผู้อ่าน:ผู้บริหาร} {{2x}} {ดี} {{ดี}}').map(o => o.slot), ['{1ปี}', '{ผู้อ่าน:ผู้บริหาร}', '{2x}']);
  assert.match(oddSlots('{1ปี}')[0].why, /ตัวเลข/);
  assert.match(oddSlots('{ก:ข}')[0].why, /:/);
  assert.deepEqual(oddSlots('{"a": 1} { return x; } x{2} \\frac{1}{2} {}'), []);
});

test('typed blanks are required, saved ones stay as they were, and the sample leaves with its blank', () => {
  assert.deepEqual(declared('prompt', prompt('{ก} {ข}', [SAMPLE, { name: 'ก' }]), []).variables, [{ name: 'ก' }, { name: 'ข', required: true }]);
  assert.deepEqual(declared('prompt', prompt('{ก}'), ['ก']).variables, [{ name: 'ก' }]);
  assert.deepEqual(declared('prompt', prompt('{input_text}', [SAMPLE])).variables, [SAMPLE]);
  const own = { ...SAMPLE, label: 'ของฉัน' };
  assert.deepEqual(declared('prompt', prompt('x', [own])).variables, [own]);
});

test('a prompt saved in parts is copied the same after it moves into one box', () => {
  const blocks = [{ name: 'Role', text: 'คุณคือ {ใคร}\n' }, { name: '', text: 'ทำงาน' }, { name: 'ว่าง', text: ' ' }];
  const parts = { ...emptyContent(), blocks: blocks.slice(0, 2) };
  assert.equal(compile('prompt', '', { ...parts, blocks: joined(blocks) }), compile('prompt', '', parts));
  assert.deepEqual(joined([blocks[2]]), [blocks[2]]);
});

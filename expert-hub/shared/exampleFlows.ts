import type { ItemInput } from './types';

/** Example workflows for the JSON page, written for this site. They import into n8n as they are and hold no accounts, addresses or keys. */
/** The account that a step needs. n8n finds none by this name, so it asks for one after the import. */
const NEEDS: Record<string, string> = { googleSheets: 'googleSheetsOAuth2Api', gmail: 'gmailOAuth2', gmailTrigger: 'gmailOAuth2', '@n8n/n8n-nodes-langchain.lmChatOpenAi': 'openAiApi' };
const step = (name: string, type: string, typeVersion: number, position: [number, number], parameters: object = {}) =>
  ({ ...(NEEDS[type] && { credentials: { [NEEDS[type]]: { id: null, name: 'เลือกบัญชีของคุณ' } } }), parameters, type: `${type.startsWith('@') ? '' : 'n8n-nodes-base.'}${type}`, typeVersion, position, id: `step-${position.join('-')}`, name });
const note = (content: string, height: number) => step('อ่านก่อนใช้', 'stickyNote', 1, [-400, 160], { content, height, width: 340 });
const link = (...names: string[]) => ({ main: [names.map(node => ({ node, type: 'main', index: 0 }))] });
/** The sheet is left empty, so n8n asks whoever uses the file to choose their own. */
const sheet = { documentId: { __rl: true, mode: 'list', value: '' }, sheetName: { __rl: true, mode: 'list', value: '' } };
/** Every value in the step before goes to the column with the same name. The rest is left out. */
const append = { operation: 'append', ...sheet, columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] }, options: { handlingExtraData: 'ignoreIt' } };
const when = (id: string, leftValue: string, type: string, operation: string, rightValue: string) => ({ id, leftValue, rightValue, operator: { type, operation } });
const all = (...conditions: object[]) => ({ conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, conditions, combinator: 'and' }, looseTypeValidation: true, options: {} });
const settings = { executionOrder: 'v1', timezone: 'Asia/Bangkok' };

const DUE = {
  name: 'เตือนงานใกล้ครบกำหนดทุกเช้า',
  nodes: [
    note('## ก่อนใช้\n1. สร้าง Google Sheets ที่มีหัวคอลัมน์ **งาน**, **ผู้รับผิดชอบ**, **อีเมล**, **ครบกำหนด**, **สถานะ**\n2. เขียนวันครบกำหนดแบบ 2027-01-31\n3. เลือกไฟล์ในขั้น "อ่านรายการงาน" และเชื่อมบัญชี Google\n4. ลองกับอีเมลของตัวเองก่อนเปิดใช้', 320),
    step('ทุกวันทำงาน 8 โมงเช้า', 'scheduleTrigger', 1.2, [0, 300], { rule: { interval: [{ field: 'cronExpression', expression: '0 8 * * 1-5' }] } }),
    step('อ่านรายการงาน', 'googleSheets', 4.5, [220, 300], { ...sheet, options: {} }),
    step('เหลือไม่เกิน 3 วันและยังไม่เสร็จ', 'filter', 2.2, [440, 300], all(
      when('open', "={{ $json['สถานะ'] }}", 'string', 'notEquals', 'เสร็จ'),
      // A row without a date or an address is passed over instead of stopping the whole run.
      { id: 'soon', leftValue: "={{ !!$json['อีเมล'] && DateTime.fromISO(String($json['ครบกำหนด'])) <= $today.plus({ days: 3 }) }}", rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } },
    )),
    step('ส่งอีเมลเตือนผู้รับผิดชอบ', 'gmail', 2.1, [660, 300], {
      sendTo: "={{ $json['อีเมล'] }}", subject: "=ใกล้ครบกำหนด: {{ $json['งาน'] }}", emailType: 'text',
      message: "=เรียน {{ $json['ผู้รับผิดชอบ'] }}\n\nงาน \"{{ $json['งาน'] }}\" ครบกำหนดวันที่ {{ $json['ครบกำหนด'] }}\nถ้าทำเสร็จแล้ว เปลี่ยนสถานะในตารางเป็น \"เสร็จ\" เพื่อหยุดการเตือน", options: {},
    }),
  ],
  connections: { 'ทุกวันทำงาน 8 โมงเช้า': link('อ่านรายการงาน'), 'อ่านรายการงาน': link('เหลือไม่เกิน 3 วันและยังไม่เสร็จ'), 'เหลือไม่เกิน 3 วันและยังไม่เสร็จ': link('ส่งอีเมลเตือนผู้รับผิดชอบ') },
  active: false, settings,
};

const REPORT = {
  name: 'รับแจ้งปัญหาด้วยฟอร์มแล้วบันทึกลงตาราง',
  nodes: [
    note('## ก่อนใช้\n1. สร้าง Google Sheets ที่มีหัวคอลัมน์ **หัวข้อ**, **สถานที่**, **รายละเอียด**, **ความเร่งด่วน** และ **submittedAt** ถ้าอยากเก็บเวลาที่แจ้ง\n2. เลือกไฟล์ในขั้น "บันทึกลงตาราง"\n3. ใส่อีเมลของทีมในขั้น "แจ้งทีมทันที"\n4. เปิดใช้งาน แล้วส่งลิงก์ฟอร์มให้ผู้แจ้ง', 340),
    step('ผู้แจ้งกรอกฟอร์ม', 'formTrigger', 2.2, [0, 300], {
      formTitle: 'แจ้งปัญหา', formDescription: 'กรอกเท่าที่ทราบ ทีมงานจะติดต่อกลับ',
      formFields: { values: [
        { fieldLabel: 'หัวข้อ', requiredField: true }, { fieldLabel: 'สถานที่', requiredField: true },
        { fieldLabel: 'รายละเอียด', fieldType: 'textarea' },
        { fieldLabel: 'ความเร่งด่วน', fieldType: 'dropdown', fieldOptions: { values: [{ option: 'ปกติ' }, { option: 'ด่วน' }] }, requiredField: true },
      ] }, options: {},
    }),
    step('บันทึกลงตาราง', 'googleSheets', 4.5, [220, 300], append),
    step('เป็นเรื่องด่วนหรือไม่', 'if', 2.2, [440, 300], all(when('urgent', "={{ $('ผู้แจ้งกรอกฟอร์ม').item.json['ความเร่งด่วน'] }}", 'string', 'equals', 'ด่วน'))),
    step('แจ้งทีมทันที', 'gmail', 2.1, [660, 220], {
      sendTo: '', subject: "=เรื่องด่วน: {{ $('ผู้แจ้งกรอกฟอร์ม').item.json['หัวข้อ'] }}", emailType: 'text',
      message: "=สถานที่: {{ $('ผู้แจ้งกรอกฟอร์ม').item.json['สถานที่'] }}\n\n{{ $('ผู้แจ้งกรอกฟอร์ม').item.json['รายละเอียด'] }}", options: {},
    }),
  ],
  connections: { 'ผู้แจ้งกรอกฟอร์ม': link('บันทึกลงตาราง'), 'บันทึกลงตาราง': link('เป็นเรื่องด่วนหรือไม่'), 'เป็นเรื่องด่วนหรือไม่': link('แจ้งทีมทันที') },
  active: false, settings,
};

const SUMMARY = {
  name: 'ให้ AI สรุปอีเมลที่เข้ามาลงตาราง',
  nodes: [
    note('## ก่อนใช้\n1. สร้าง Google Sheets ที่มีหัวคอลัมน์ **วันที่**, **ผู้ส่ง**, **หัวข้อ**, **สรุป**\n2. เลือกป้ายกำกับอีเมลที่ต้องการในขั้นแรก จะได้ไม่อ่านทุกฉบับ\n3. เลือกโมเดลและเชื่อมบัญชี AI ซึ่งอาจมีค่าใช้จ่าย\n4. เนื้อหาอีเมลจะถูกส่งให้ AI ตรวจนโยบายข้อมูลของหน่วยงานก่อน', 340),
    step('เมื่อมีอีเมลใหม่', 'gmailTrigger', 1.2, [0, 300], { pollTimes: { item: [{ mode: 'everyHour' }] }, simple: false, filters: {}, options: {} }),
    step('ให้ AI สรุป', '@n8n/n8n-nodes-langchain.chainLlm', 1.5, [220, 300], {
      promptType: 'define',
      text: "=สรุปอีเมลนี้เป็นภาษาไทยไม่เกิน 3 บรรทัด บอกว่าผู้ส่งต้องการอะไร และต้องตอบภายในเมื่อไหร่\nถ้าอีเมลไม่ได้บอก ให้เขียนว่า \"ไม่ได้ระบุ\" ห้ามเดา\n\nหัวข้อ: {{ $json.subject }}\nเนื้อหา:\n{{ ($json.text || '').slice(0, 6000) }}",
    }),
    step('โมเดล AI', '@n8n/n8n-nodes-langchain.lmChatOpenAi', 1.2, [220, 520], { options: {} }),
    step('จัดเป็นคอลัมน์', 'set', 3.4, [540, 300], {
      assignments: { assignments: [
        { id: 'date', name: 'วันที่', value: "={{ $('เมื่อมีอีเมลใหม่').item.json.date }}", type: 'string' },
        { id: 'from', name: 'ผู้ส่ง', value: "={{ $('เมื่อมีอีเมลใหม่').item.json.from.text }}", type: 'string' },
        { id: 'subject', name: 'หัวข้อ', value: "={{ $('เมื่อมีอีเมลใหม่').item.json.subject }}", type: 'string' },
        { id: 'summary', name: 'สรุป', value: '={{ $json.text }}', type: 'string' },
      ] }, options: {},
    }),
    step('บันทึกลงตาราง', 'googleSheets', 4.5, [760, 300], append),
  ],
  connections: {
    'เมื่อมีอีเมลใหม่': link('ให้ AI สรุป'), 'ให้ AI สรุป': link('จัดเป็นคอลัมน์'), 'จัดเป็นคอลัมน์': link('บันทึกลงตาราง'),
    'โมเดล AI': { ai_languageModel: [[{ node: 'ให้ AI สรุป', type: 'ai_languageModel', index: 0 }]] },
  },
  active: false, settings,
};

const example = (flow: { name: string }, category: string, summary: string, tags: string[]): ItemInput => ({
  type: 'json', title: `${flow.name} (ตัวอย่าง)`, summary, category, platforms: [], tags: ['n8n', 'ตัวอย่าง', ...tags], visibility: 'public', sample: '', note: '',
  content: { blocks: [{ name: 'JSON', text: JSON.stringify(flow, null, 2) }], variables: [], steps: [], roles: [] },
});
export const EXAMPLE_FLOWS: ItemInput[] = [
  example(DUE, 'management', 'อ่านรายการงานจาก Google Sheets ทุกเช้าวันทำงาน แล้วส่งอีเมลเตือนผู้รับผิดชอบเมื่อเหลือไม่เกิน 3 วัน', ['แจ้งเตือน', 'ติดตามงาน']),
  example(REPORT, 'document', 'ให้ผู้แจ้งกรอกฟอร์มออนไลน์ บันทึกทุกเรื่องลง Google Sheets และส่งอีเมลหาทีมทันทีเมื่อเป็นเรื่องด่วน', ['ฟอร์ม', 'แจ้งปัญหา']),
  example(SUMMARY, 'document', 'อ่านอีเมลที่เข้ามา ให้ AI สรุปไม่เกิน 3 บรรทัด แล้วบันทึกลง Google Sheets ให้ดูย้อนหลังได้', ['อีเมล', 'สรุป']),
];

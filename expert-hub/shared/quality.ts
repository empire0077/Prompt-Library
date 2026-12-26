import { allText, fieldsOf, skillMeta } from './content';
import { flowIn } from './flow';
import type { Content, ItemType } from './types';

export interface Check { label: string; points: number; ok: boolean; tip: string }

/**
 * Scores how complete the structure is, using Goal, Context, Source and Expectation (G-C-S-E).
 * It reads the text only. It does not judge the answers an AI gives.
 */
export function checksFor(type: ItemType, content: Content, sample: string): Check[] {
  const text = allText(content);
  const has = (re: RegExp) => re.test(text);
  const example: Check = {
    label: 'มีตัวอย่างผลลัพธ์', points: 10, ok: sample.trim().length > 20,
    tip: 'ใส่ตัวอย่างผลลัพธ์ เพื่อให้คนอื่นเห็นก่อนใช้งาน',
  };

  if (type === 'skill') {
    const meta = skillMeta(content.blocks[0]?.text ?? '');
    return [
      { label: 'มีชื่อ skill', points: 15, ok: !!meta.name, tip: 'เพิ่ม name: ในส่วนหัวของไฟล์' },
      { label: 'บอกว่าใช้เมื่อไหร่', points: 25, ok: meta.description.length >= 30, tip: 'เขียน description: ให้ชัดว่า AI ควรหยิบ skill นี้มาใช้ตอนไหน' },
      { label: 'แบ่งหัวข้อชัดเจน', points: 15, ok: has(/^#{1,3} /m), tip: 'แบ่งเนื้อหาเป็นหัวข้อด้วย #' },
      { label: 'มีขั้นตอนทำงาน', points: 20, ok: has(/^\s*(\d+[.)]|[-*]) /m), tip: 'เขียนขั้นตอนเป็นข้อๆ' },
      { label: 'บอกรูปแบบผลลัพธ์', points: 15, ok: has(/ผลลัพธ์|รูปแบบ|output|format|template|```/i), tip: 'ระบุว่าผลลัพธ์ต้องออกมาหน้าตาแบบไหน' },
      example,
    ];
  }

  if (type === 'json') {
    const flow = flowIn(content.blocks[0]?.text ?? '');
    return [
      { label: 'เขียนถูกรูปแบบ JSON', points: 30, ok: !!flow, tip: 'ส่งออกไฟล์จากโปรแกรมใหม่ แล้วนำมาวางทั้งไฟล์' },
      { label: 'แสดงขั้นตอนให้ดูก่อนโหลดได้', points: 30, ok: !!flow?.steps.length, tip: 'ตอนนี้อ่านขั้นตอนได้จากไฟล์ของ n8n และ Make' },
      { label: 'มีจุดเริ่มทำงาน', points: 20, ok: !!flow?.steps.some(s => s.start), tip: 'เพิ่มขั้นตอนที่บอกว่าเริ่มเมื่อไหร่ เช่น ตามเวลาหรือเมื่อมีข้อมูลเข้า' },
      { ...example, points: 20 },
    ];
  }

  const checks: Check[] = [
    { label: 'Goal: บอกบทบาทและงานที่ต้องทำ', points: 20, ok: has(/คุณคือ|คุณเป็น|บทบาท|หน้าที่|ทำหน้าที่|เป้าหมาย|you are|act as|role|goal/i), tip: 'เริ่มด้วย "คุณคือ..." แล้วบอกงานที่ต้องการ' },
    { label: 'Context: ให้บริบทของงาน', points: 20, ok: text.length >= 220 && has(/บริบท|สำหรับ|กลุ่มเป้าหมาย|องค์กร|ผู้ฟัง|ผู้อ่าน|context|audience|background/i), tip: 'บอกที่มา กลุ่มเป้าหมาย หรือสถานการณ์' },
    { label: 'Source: มีช่องให้ใส่ข้อมูล', points: 20, ok: fieldsOf(type, content).length > 0 || has(/ไฟล์แนบ|เอกสารที่|แนบ|sources?/i), tip: 'ใส่ช่องว่างแบบ {ชื่อข้อมูล} ตรงที่ผู้ใช้ต้องเติม' },
    { label: 'Expectation: ระบุรูปแบบผลลัพธ์', points: 20, ok: has(/รูปแบบ|ผลลัพธ์|ตาราง|หัวข้อ|bullet|format|output|json/i), tip: 'ระบุรูปแบบที่ต้องการ เช่น ตาราง หรือสรุป 5 ข้อ' },
    { label: 'มีข้อจำกัดหรือเงื่อนไข', points: 10, ok: has(/ห้าม|ไม่ควร|ต้อง|เงื่อนไข|ข้อจำกัด|อย่า|do not|must|avoid/i), tip: 'บอกสิ่งที่ห้ามทำ เช่น ห้ามแต่งตัวเลขเอง' },
    example,
  ];
  if (type === 'workflow' || type === 'team') {
    checks[1] = { label: 'แบ่งขั้นตอนอย่างน้อย 3 ขั้น', points: 20, ok: content.steps.length >= 3, tip: 'เพิ่มขั้นตอนให้ครบอย่างน้อย 3 ขั้น' };
    checks[4] = { label: 'มีจุดให้คนตรวจ', points: 10, ok: content.steps.some(s => s.by === 'human'), tip: 'เพิ่มขั้นตอนที่ให้คนตรวจก่อนไปต่อ' };
  }
  return checks;
}

export const scoreOf = (checks: Check[]): number =>
  checks.reduce((sum, c) => sum + (c.ok ? c.points : 0), 0);

export const qualityOf = (type: ItemType, content: Content, sample: string): number =>
  scoreOf(checksFor(type, content, sample));

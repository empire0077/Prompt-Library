import type { Block } from './types';

export interface Brief {
  task: string;
  role: string;
  audience: string;
  source: string;
  output: string;
  limits: string[];
}

export const OUTPUTS = ['ตาราง', 'สรุปเป็นข้อๆ', 'รายงานแบ่งหัวข้อ', 'ร่างข้อความพร้อมส่ง', 'แผนงานพร้อมผู้รับผิดชอบ', 'รายการตรวจสอบ'];
export const LIMITS = ['ห้ามแต่งข้อมูลหรือตัวเลขเอง', 'บอกจุดที่ข้อมูลไม่พอ', 'ใช้ภาษาทางการ', 'กระชับ ไม่เกิน 1 หน้า', 'ระบุสมมติฐานที่ใช้', 'ถามกลับก่อนถ้าโจทย์ไม่ชัด'];

/** Builds a prompt on the G-C-S-E pattern. Anything left empty becomes a blank for the user to fill in. */
export function generate(b: Brief): Block[] {
  const or = (value: string, slot: string) => value.trim() || `{${slot}}`;
  return [
    { name: 'บทบาทและเป้าหมาย', kind: 'system', text: `คุณคือ${or(b.role, 'ผู้เชี่ยวชาญด้านใด')}\nเป้าหมายของงานนี้คือ ${or(b.task, 'งานที่ต้องการ')}` },
    { name: 'บริบท', kind: 'user', text: `ผลงานนี้จัดทำสำหรับ ${or(b.audience, 'กลุ่มเป้าหมาย')}\nบริบทเพิ่มเติม: {สถานการณ์หรือที่มา}` },
    { name: 'ข้อมูลที่ใช้', kind: 'user', text: `ใช้เฉพาะข้อมูลต่อไปนี้${b.source.trim() ? ` (${b.source.trim()})` : ''}:\n{ข้อมูล}` },
    {
      name: 'ผลลัพธ์ที่ต้องการ', kind: 'user',
      text: [`รูปแบบผลลัพธ์: ${or(b.output, 'รูปแบบผลลัพธ์')}`, 'เริ่มด้วยข้อสรุปสำคัญ แล้วตามด้วยรายละเอียดที่รองรับ',
        ...(b.limits.length ? ['', 'เงื่อนไข:', ...b.limits.map(l => `- ${l}`)] : [])].join('\n'),
    },
  ];
}

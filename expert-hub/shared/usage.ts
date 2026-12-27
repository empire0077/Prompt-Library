import type { ItemType, Usage } from './types';

/**
 * What people need to know before they use a skill or an automation that someone else made.
 * The names follow the Agent Skills format (compatibility, license) and what n8n asks of a template
 * (requirements, setup, limitations, tested version), so an item can be passed on to either later.
 */
interface Field { key: keyof Usage; label: string; hint: string }
const field = (key: keyof Usage, label: string, hint: string): Field => ({ key, label, hint });

const SKILL: Field[] = [
  field('input', 'เรียกใช้อย่างไร', 'เช่น แนบไฟล์ CSV แล้วพิมพ์ว่า "ตรวจไฟล์นี้ก่อนวิเคราะห์"'),
  field('output', 'ผลลัพธ์ที่ได้', 'เช่น ตารางปัญหาที่พบ พร้อมสิ่งที่ควรแก้'),
  field('requires', 'ต้องมีก่อนใช้', 'เช่น Python 3.12, แพ็กเกจ pandas หรือสิทธิ์อ่านไฟล์'),
  field('setup', 'วิธีติดตั้งและตั้งค่า', 'เช่น เพิ่ม .zip ในหน้า Skills แล้วเปิดใช้'),
  field('tested', 'ทดสอบกับรุ่นไหน เมื่อไหร่', 'เช่น Claude เดือน ธ.ค. 2569'),
  field('limits', 'ข้อจำกัดที่ควรรู้', 'เช่น ไฟล์ไม่เกิน 100,000 แถว'),
  field('license', 'ที่มาและสิทธิ์ใช้งาน', 'เช่น เขียนเอง ใช้ภายในองค์กรได้ หรือ MIT'),
];
const JSON_FILE: Field[] = [
  field('input', 'เริ่มทำงานเมื่อไหร่ และรับข้อมูลอะไร', 'เช่น ทุกวัน 8:00 น. อ่านรายการงานจาก Google Sheets'),
  field('output', 'ผลลัพธ์ที่ได้', 'เช่น อีเมลสรุปงานที่ใกล้ครบกำหนด'),
  field('requires', 'ต้องมีก่อนใช้', 'เช่น บัญชี Google, ตารางที่มีคอลัมน์ งาน และ กำหนดส่ง'),
  field('setup', 'วิธีตั้งค่า', 'เช่น นำเข้าไฟล์ เชื่อมบัญชี แล้วเลือกตารางของคุณ'),
  field('tested', 'ทดสอบกับรุ่นไหน เมื่อไหร่', 'เช่น n8n 2.50 เดือน ธ.ค. 2569'),
  field('limits', 'ข้อจำกัดที่ควรรู้', 'เช่น อ่านได้ครั้งละ 1,000 แถว ถ้าผิดพลาดจะไม่ลองใหม่เอง'),
  field('license', 'ที่มาและสิทธิ์ใช้งาน', 'เช่น เขียนเอง ใช้ภายในองค์กรได้ หรือดัดแปลงจาก template ของ n8n'),
];
export const usageFields = (type: ItemType): Field[] => (type === 'skill' ? SKILL : type === 'json' ? JSON_FILE : []);
/** The first four are always open in the form; the rest are there for whoever has the answer. */
export const MAIN_USAGE = 4;

/**
 * Pictures of sample results. Each prompt was followed by Claude with made-up data, and its full answer was photographed.
 * The files are in public/samples. The text of the same result is the item's own sample.
 * The first number is the length of that text. Once the owner edits it, the lengths differ
 * and the page shows the owner's text without a picture.
 */
const PICTURES: Record<string, [length: number, file: string, height: number]> = {
  'โค้ชส่วนตัวสำหรับการพูดนำเสนออย่างมืออาชีพ': [3911, 'speaker-coach', 4405],
  'ตรวจความพร้อมของเนื้อหาก่อนสร้าง Presentation': [2413, 'content-readiness', 3122],
  'แปลงวิดีโอขั้นตอนการทำงานเป็น Skill (.md)': [1983, 'video-to-skill', 2368],
  'ออกแบบโครงเรื่องสำหรับการนำเสนอ': [2682, 'story-arc', 3384],
  'ตรวจสอบความเพียงพอของหลักฐานและช่องว่างของข้อสรุป': [2544, 'evidence-audit', 3088],
  'ตรวจสอบพลังการโน้มน้าวของการนำเสนอ': [2279, 'persuasion-audit', 2955],
  'วิเคราะห์ข้อโต้แย้งและเตรียมหลักฐานรองรับการนำเสนอ': [2810, 'objection-handling', 3656],
  'แนะนำรูปแบบการนำเสนอข้อมูลบนสไลด์ให้เข้าใจง่ายที่สุด': [2419, 'visualization-plan', 3221],
  'แปลงข้อมูลให้เป็นภาพที่สื่อสารได้ดีที่สุด': [2971, 'visual-transformation', 3805],
  'ผู้เชี่ยวชาญด้านการวิเคราะห์ SWOT เชิงกลยุทธ์ (SWOT Analysis Expert)': [4166, 'swot', 4878],
  'นักเล่าเรื่องแบรนด์มืออาชีพ (Brand Storytelling Expert)': [2919, 'brand-story', 3768],
  'การพัฒนา Software แบบ Full Stack ระดับองค์กร (Full Stack Developer Architect)': [5020, 'fullstack-architecture', 7187],
  'สร้างตาราง Prompt Library ตามตำแหน่งงาน': [4648, 'prompt-table', 4168],
  'ผู้เชี่ยวชาญด้านการจัดลำดับความสำคัญเชิงกลยุทธ์ (Strategic Prioritization Expert)': [2437, 'prioritization', 3174],
  'ที่ปรึกษากลยุทธ์องค์กรและการกำหนดทิศทางธุรกิจ': [3584, 'strategy', 4530],
  'Sentry PEA Design Analysis': [630, 'design-analysis', 1995],
  'โครงสร้างและเลย์เอาต์โปสเตอร์วิชาการ': [3239, 'academic-poster', 3715],
  '[PEA Smart Meter Analyzer] ตรวจสอบความสอดคล้องข้อมูลการใช้กระแสโหลดไฟฟ้าสลับแบบสามเฟส': [1692, 'smart-meter', 2491],
  '[PEA Call Center 1129] สรุปและคัดกรองข้อร้องเรียนผู้ใช้ไฟฟ้า': [873, 'call-center-1129', 1350],
  '[PEA TOR Draft] โครงร่างร่างขอบเขตของงานจัดซื้อเครื่องทดสอบมิเตอร์': [2429, 'tor-draft', 3067],
  '[Executive Slideshow] แปลงข้อมูลสรุปสายตรวจสายส่งให้กลายเป็น Outline สไลด์': [2018, 'inspection-slides', 2805],
  '[IEC Standard] แปลและสรุปมาตรฐานเทคนิค Smart Grid': [1607, 'iec-translation', 1952],
  '[Power BI DAX] ตัวจำแนกจุดผิดปกติของโหลดไฟฟ้าสถานีย่อย (Substation Load Anomalies)': [1889, 'dax-anomaly', 2826],
};

export function samplePicture(title: string, sample: string): { src: string; width: number; height: number } | null {
  const [length, file, height] = PICTURES[title] ?? [];
  return file && height && length === sample.length ? { src: `./samples/${file}.webp`, width: 1312, height } : null;
}

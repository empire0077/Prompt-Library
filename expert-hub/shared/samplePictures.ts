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
  'ผู้เชี่ยวชาญวิเคราะห์และเลือกสถาปัตยกรรมระบบเทคโนโลยี': [4176, 'architecture-choice', 5350],
  'ผู้เชี่ยวชาญด้านการสร้างการมีส่วนร่วมของผู้ชมและชุมชน (Audience Engagement Specialist)': [3132, 'audience-engagement', 4346],
  'ออกแบบตอนจบที่กระตุ้นให้ผู้ฟังตัดสินใจและลงมือทำ': [3503, 'closing-strategy', 4341],
  'วิเคราะห์ช่องว่างความรู้ของผู้ฟังเพื่อออกแบบการนำเสนอ': [2735, 'knowledge-gap', 3651],
  'ตรวจสอบความหนาแน่นของสไลด์และภาระในการรับข้อมูลของผู้ฟัง': [2730, 'slide-density', 3827],
  'คาดการณ์คำถามผู้บริหารและเตรียมคำตอบล่วงหน้า': [3561, 'executive-qa', 4370],
  'วิเคราะห์ข้อมูลเพื่อสนับสนุนการตัดสินใจของผู้บริหาร': [3114, 'decision-support', 4050],
  'สร้างบทสรุปสำหรับผู้บริหารและผู้มีอำนาจตัดสินใจ': [3353, 'executive-summary', 4597],
  'วิเคราะห์และออกแบบเส้นทางอารมณ์ของผู้ฟัง': [3059, 'emotional-journey', 3971],
  'ออกแบบการเปิดเรื่องที่ดึงความสนใจ': [5008, 'presentation-opening', 4848],
  'คัดและจัดลำดับเนื้อหาตามเวลานำเสนอ': [2520, 'time-plan', 4118],
  'ออกแบบสไลด์ด้วยหลัก 1 สไลด์ = 1 สารหลัก': [2967, 'one-message-slides', 4499],
  'ออกแบบสไลด์และสคริปต์การพูดจากเอกสารที่ให้': [3098, 'slides-and-script', 5021],
  'วิเคราะห์และลดความซ้ำซ้อนของเนื้อหา': [2505, 'redundancy', 3710],
  'สกัดแก่นสารสำคัญของเอกสารใน NotebookLM': [2494, 'core-messages', 3182],
  'สรุปโครงสร้างการเล่าเรื่องเพื่อทำ presentation': [2755, 'storyboard', 4077],
  'หาว่าผู้ฟังต้องการที่จะฟังบรรยายหัวข้ออะไร': [2482, 'audience-insight', 3413],
  'ผู้เชี่ยวชาญวิเคราะห์และแก้ไขปัญหาซอฟต์แวร์ขั้นสูง (Advanced Debugging Analyzer)': [3919, 'debugging', 5307],
  'ผู้เชี่ยวชาญวิเคราะห์สาเหตุรากเหง้าของปัญหา (Root Cause Analysis Expert)': [3552, 'root-cause', 4670],
  'การวิเคราะห์และประเมินความเสี่ยงระดับองค์กร': [3947, 'risk-assessment', 4755],
};

export function samplePicture(title: string, sample: string): { src: string; width: number; height: number } | null {
  const [length, file, height] = PICTURES[title] ?? [];
  return file && height && length === sample.length ? { src: `./samples/${file}.webp`, width: 1312, height } : null;
}

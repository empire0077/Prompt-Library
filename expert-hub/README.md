# Prompt Hub

เวอร์ชันใหม่ของ Your Prompt Library ในรูปแบบ Enterprise AI Expert Marketplace แชร์และค้นหาได้ 6 แบบ: prompt, skill, agent, workflow, ทีม AI และ JSON (ไฟล์ส่งออกจากโปรแกรมทำงานอัตโนมัติ เช่น n8n)

โฟลเดอร์นี้แยกจากแอปเดิมทั้งหมด มีโค้ด ฐานข้อมูล (schema `expert_hub`) และการ deploy ของตัวเอง การแก้ที่นี่ไม่กระทบเว็บเดิม

## ลองรันในเครื่อง

```bash
cd expert-hub
npm install
npm run dev     # http://localhost:3000
```

ถ้าไม่ได้ตั้ง `DATABASE_URL` ระบบจะรันแบบทดลองด้วยข้อมูลตัวอย่าง และข้อมูลหายเมื่อปิด

## สิ่งที่ทำได้ในแต่ละ Phase

| Phase | ความสามารถ | ไฟล์หลัก |
|---|---|---|
| 1 | ค้นหาไทยและอังกฤษ แท็ก รายการโปรด คัดลอก สถิติ | `shared/search.ts`, `src/Browse.tsx`, `src/Mine.tsx` |
| 2 | ให้คะแนน ความคิดเห็น เวอร์ชัน คอลเลกชัน | `shared/api.ts`, `src/Detail.tsx` |
| 3 | แนะนำตามงานและการใช้ คะแนนโครงสร้าง สร้าง prompt จากคำถาม | `shared/search.ts`, `shared/quality.ts`, `shared/generate.ts` |
| 4 | Agent, Workflow, ทีม AI และหน้า AI Workforce | `src/Workforce.tsx`, `src/Editor.tsx` |

Phase 3 ใช้กฎที่เขียนไว้ในโค้ด ไม่ได้เรียกโมเดล AI จึงไม่มีค่าใช้จ่าย ส่วน Phase 4 เป็นแม่แบบให้นำไปใช้ในเครื่องมือ AI ระบบนี้ไม่ได้รัน agent ให้เอง

## ไฟล์ การตรวจ และการอนุมัติ

- Skill ใส่ได้ทั้งข้อความ, `SKILL.md` และ `.zip` (ไม่เกิน 100 ไฟล์ รวม 2 MB) ส่วน JSON ใส่ข้อความหรือไฟล์ `.json` ไฟล์ประกอบเก็บในตาราง `expert_hub.files` และระบบไม่เคยรันไฟล์ใด
- ก่อนบันทึก หน้าเว็บเตือนถ้าพบรหัสลับหรือข้อมูลส่วนตัว (`shared/secrets.ts`)
- เซิร์ฟเวอร์อ่านหาโค้ดและคำสั่งที่น่าสงสัย (`shared/risks.ts`) รายการสาธารณะที่ถูกเตือนจะเห็นเฉพาะเจ้าของกับผู้ดูแล จนกว่าผู้ดูแลจะอนุมัติที่หน้า `#approvals` และตรวจใหม่ทุกครั้งที่เนื้อหาเปลี่ยน
- การตรวจรู้จักเฉพาะรูปแบบทั่วไป ไม่พบอะไรไม่ได้แปลว่าปลอดภัย

## โครงสร้าง

- `shared/` กฎทั้งหมดของระบบ ใช้ร่วมกันทั้งเซิร์ฟเวอร์ หน้าเว็บ และตัวทดลอง สิทธิ์ทุกข้ออยู่ใน `api.ts`
- `server/` Express, Google sign-in และ `pgStore.ts` สำหรับ Postgres
- `src/` หน้าเว็บ React
- `demo/` ตัวทดลองที่รันในเบราว์เซอร์อย่างเดียว (`npm run build:demo`)
- `db/` โครงฐานข้อมูลและการนำเข้าข้อมูล

## เปิดใช้งานจริง

1. รัน `db/schema.sql` แล้ว `db/import-from-prompt-library.sql` ซึ่งคัดลอก prompt สาธารณะจากระบบเดิมโดยไม่แก้ของเดิม
2. รัน `db/app-role.sql` เพื่อสร้างบัญชีฐานข้อมูลที่เข้าถึงได้เฉพาะ `expert_hub` (ข้อมูลตัวอย่างจะถูกเพิ่มเองเมื่อเปิดเว็บครั้งแรก)
3. สร้างโปรเจกต์ใหม่ใน Vercel ตั้ง Root Directory เป็น `expert-hub`
4. ตั้งค่า environment ตาม `.env.example`
5. ใน Google Cloud เพิ่ม redirect URI เป็น `[APP_URL]/api/auth/callback`

ฐานข้อมูลที่สร้างก่อนมี JSON ไฟล์ประกอบ และการอนุมัติ: รัน `db/add-json-and-files.sql` หนึ่งครั้งก่อน deploy เวอร์ชันใหม่

ยกเลิกทั้งหมด: `drop schema expert_hub cascade;` ระบบเดิมไม่ได้รับผลกระทบ

## ทดสอบ

```bash
npm run lint
npm test
# รวม Postgres ด้วย ใช้ฐานข้อมูลในเครื่องที่ลบทิ้งได้เท่านั้น เพราะการทดสอบจะล้าง schema expert_hub
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/hubtest npm test
```

import { strToU8, unzipSync, zipSync } from 'fflate';
import { isScript, MAX_FILES, MAX_FILES_BYTES, MAX_SKILL_TEXT, safePath, sizeText, toBase64, tooMuch } from '../shared/files';
import { risksInFile } from '../shared/risks';
import type { SkillFile } from '../shared/types';

const JUNK = /(^|\/)(__MACOSX|\.git|node_modules)\/|(^|\/)(\.DS_Store|Thumbs\.db)$|\/$/;

/** Opens a skill's .zip in this browser. Throws an Error whose message can be shown as it is. */
export function openSkill(zip: Uint8Array): { text: string; files: SkillFile[]; left: number } {
  let count = 0;
  let total = 0;
  let out: Record<string, Uint8Array>;
  try {
    out = unzipSync(zip, {
      filter(f) {
        if (JUNK.test(f.name)) return false;
        // The sizes are checked before anything is unpacked, so a tiny file cannot grow into a huge one.
        count++; total += f.originalSize;
        if (count > MAX_FILES + 1 || total > MAX_FILES_BYTES + MAX_SKILL_TEXT * 3) throw new RangeError();
        return true;
      },
    });
  } catch (e) {
    throw new Error(e instanceof RangeError ? `ไฟล์ .zip ใหญ่เกินไป แนบได้ไม่เกิน ${MAX_FILES} ไฟล์ รวมกันไม่เกิน ${sizeText(MAX_FILES_BYTES)}` : 'เปิดไฟล์ .zip นี้ไม่ได้ ไฟล์อาจเสียหรือมีรหัสผ่าน');
  }
  const names = Object.keys(out);
  const main = names.filter(n => /(^|\/)skill\.md$/i.test(n)).sort((a, b) => a.split('/').length - b.split('/').length)[0];
  if (!main) throw new Error('ไม่พบไฟล์ SKILL.md ใน .zip นี้');
  const folder = main.slice(0, main.lastIndexOf('/') + 1);
  const inside = names.filter(n => n !== main && n.startsWith(folder));
  const files = inside.map(n => ({ path: n.slice(folder.length).normalize('NFC'), bytes: out[n] })).filter(f => safePath(f.path))
    .map(({ path, bytes }): SkillFile => ({ path, size: bytes.length, hash: '', script: isScript(path, bytes), risks: risksInFile(path, bytes), data: toBase64(bytes) }))
   .sort((a, b) => a.path.localeCompare(b.path));
  const problem = tooMuch(files);
  if (problem) throw new Error(problem);
  return { text: new TextDecoder().decode(out[main]), files, left: names.length - 1 - files.length };
}

/** A .zip with one folder in it, the way AI tools expect a skill. */
export function packSkill(folder: string, text: string, files: { path: string; data: Uint8Array }[]): Uint8Array {
  return zipSync({ [folder]: { 'SKILL.md': strToU8(text), ...Object.fromEntries(files.map(f => [f.path, f.data])) } });
}

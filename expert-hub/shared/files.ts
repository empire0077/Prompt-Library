import type { SkillFile } from './types';

/** The files that come with a SKILL.md. The site stores them and hands them back; it never runs them. */
export const MAX_FILES = 100;
export const MAX_FILES_BYTES = 2_000_000;
export const MAX_SKILL_TEXT = 100_000;
export const MAX_JSON_TEXT = 1_000_000;

const SCRIPT = /\.(py|pyw|ipynb|js|mjs|cjs|jsx|ts|tsx|sh|bash|zsh|fish|command|ps1|psm1|bat|cmd|vbs|vba|rb|pl|php|lua|r|go|rs|java|jar|class|swift|applescript|scpt|exe|msi|dll|so|dylib|app|bin|wasm|xlsm|docm|pptm)$/i;
/** Something a computer could run: by its name, or by the way it starts. */
export const isScript = (path: string, data: Uint8Array): boolean =>
  SCRIPT.test(path) || (data[0] === 0x23 && data[1] === 0x21) /* #! */ || (data[0] === 0x7f && data[1] === 0x45) /* Linux program */ || (data[0] === 0x4d && data[1] === 0x5a); /* Windows program */

/** A plain path inside the skill's own folder, so that unpacking can never write anywhere else. */
export const safePath = (path: string): boolean =>
  path.length > 0 && path.length <= 200 && !/[\\:*?"<>|\u0000-\u001f]/.test(path)
  && path.split('/').every(part => part.trim() !== '' && part !== '.' && part !== '..') && path.toLowerCase() !== 'skill.md';

export const sizeOf = (files: Pick<SkillFile, 'size'>[]): number => files.reduce((sum, f) => sum + f.size, 0);
export const sizeText = (bytes: number): string =>
  bytes < 1000 ? `${bytes} ไบต์` : bytes < 1_000_000 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
export const tooMuch = (files: Pick<SkillFile, 'size'>[]): string | null =>
  files.length > MAX_FILES ? `แนบได้ไม่เกิน ${MAX_FILES} ไฟล์ ตอนนี้มี ${files.length} ไฟล์`
    : sizeOf(files) > MAX_FILES_BYTES ? `ไฟล์รวมกันได้ไม่เกิน ${sizeText(MAX_FILES_BYTES)} ตอนนี้ ${sizeText(sizeOf(files))}` : null;

export function toBase64(data: Uint8Array): string {
  let s = '';
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text), c => c.charCodeAt(0));
export async function hashOf(data: Uint8Array): Promise<string> {
  const sum = await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(sum)].map(b => b.toString(16).padStart(2, '0')).join('');
}

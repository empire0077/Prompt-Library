import type { Category } from './types';

/** Slugs match the categories of the original Prompt Library, so its prompts import unchanged. */
export const CATEGORIES: Category[] = [
  { slug: 'presentation', name: 'งานนำเสนอ', color: '#1a5fb4' },
  { slug: 'management', name: 'บริหารจัดการ', color: '#2b3f8c' },
  { slug: 'analysis', name: 'วิเคราะห์ธุรกิจ', color: '#0b6e6e' },
  { slug: 'data-analytics', name: 'วิเคราะห์ข้อมูล', color: '#12708f' },
  { slug: 'document', name: 'เอกสารและการประชุม', color: '#4b5a78' },
  { slug: 'procurement', name: 'จัดซื้อจัดจ้าง', color: '#8a4b14' },
  { slug: 'finance', name: 'การเงิน', color: '#0f6b5c' },
  { slug: 'hr', name: 'ทรัพยากรบุคคล', color: '#9c4560' },
  { slug: 'knowledge-management', name: 'จัดการความรู้', color: '#3b6e22' },
  { slug: 'academic', name: 'งานวิชาการ', color: '#8c2f39' },
  { slug: 'programming', name: 'พัฒนาระบบ', color: '#3a5366' },
  { slug: 'sales-and-marketing', name: 'ขายและการตลาด', color: '#b23a1e' },
  { slug: 'image-and-video', name: 'ภาพและวิดีโอ', color: '#a62f55' },
];

export const categoryOf = (slug: string): Category =>
  CATEGORIES.find(c => c.slug === slug) ?? { slug, name: 'อื่นๆ', color: '#4b5a78' };

export interface Platform { id: string; name: string; url: string }
export const PLATFORMS: Platform[] = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/new' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app' },
  { id: 'copilot', name: 'Copilot', url: 'https://copilot.microsoft.com/' },
  { id: 'notebooklm', name: 'NotebookLM', url: 'https://notebooklm.google.com/' },
  { id: 'coremind', name: 'PEA CoreMind', url: 'https://coremind.pea.co.th/' },
  { id: 'codex', name: 'Codex', url: 'https://chatgpt.com/codex' },
  { id: 'google-ai-studio', name: 'Google AI Studio', url: 'https://aistudio.google.com/' },
  { id: 'claude-cowork', name: 'Claude Cowork', url: 'https://claude.ai/' },
  { id: 'ideogram', name: 'Ideogram', url: 'https://ideogram.ai/' },
];

/** Job roles from the project brief, each with the kinds of work it meets most. */
export const JOBS: { id: string; name: string; categories: string[] }[] = [
  { id: 'executive', name: 'ผู้บริหาร', categories: ['management', 'finance', 'analysis'] },
  { id: 'manager', name: 'ผู้จัดการ', categories: ['management', 'presentation', 'hr'] },
  { id: 'analyst', name: 'นักวิเคราะห์', categories: ['data-analytics', 'analysis', 'finance'] },
  { id: 'engineer', name: 'วิศวกร', categories: ['data-analytics', 'knowledge-management', 'procurement'] },
  { id: 'developer', name: 'นักพัฒนาระบบ', categories: ['programming', 'data-analytics'] },
  { id: 'academic', name: 'นักวิชาการ', categories: ['academic', 'presentation', 'knowledge-management'] },
  { id: 'support', name: 'สายสนับสนุน', categories: ['document', 'procurement', 'hr'] },
];

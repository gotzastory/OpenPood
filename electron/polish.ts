import type { AppSettings } from './config';
import type { AppCategory, PolishTone } from './activeWindow';
import { chatComplete } from './llm';

const CATEGORY_HINT: Record<AppCategory, string> = {
  email: 'อีเมล (ใช้ภาษาสุภาพ ชัดเจน แบ่งย่อหน้าให้เหมาะกับการส่งอีเมล)',
  chat: 'แชต/ข้อความสนทนา (ใช้ภาษาที่เป็นธรรมชาติ กระชับ อ่านง่าย)',
  code: 'โค้ดหรือเทอร์มินัล (คงชื่อตัวแปร คำสั่ง และศัพท์เทคนิคภาษาอังกฤษตามเดิมอย่างแม่นยำ)',
  docs: 'เอกสารหรืองานเขียน (จัดรูปประโยคและวรรคตอนให้สละสลวยและอ่านต่อเนื่อง)',
  general: 'ข้อความทั่วไป',
};

const TONE_GUIDANCE: Record<PolishTone, string> = {
  default: 'โทนภาษา: ปกติ ตามบริบทของข้อความ',
  formal: 'โทนภาษา: สุภาพและเป็นทางการ',
  casual: 'โทนภาษา: เป็นกันเอง เป็นธรรมชาติเหมือนภาษาพูดที่เรียบร้อย',
  concise: 'โทนภาษา: กระชับ สั้น ตรงประเด็น ตัดคำฟุ่มเฟือยแต่คงใจความครบ',
};

export function polishSystemPrompt(category: AppCategory, tone: PolishTone = 'default'): string {
  return [
    'คุณคือตัวช่วยเก็บงานข้อความที่ถอดเสียงมาจากการพูด',
    `บริบทที่จะใช้ข้อความนี้: ${CATEGORY_HINT[category]}`,
    TONE_GUIDANCE[tone],
    'ตัดคำอุทาน/คำติดปากที่เหลือ (อืมม, เอ่ออ, อ่า, um, uh) ใส่วรรคตอนให้เหมาะสม แก้ไวยากรณ์เล็กน้อยที่ผิดจากการพูด',
    'ห้ามเปลี่ยนความหมาย ห้ามเพิ่มเนื้อหาใหม่ ห้ามแปลภาษา — คงเฉพาะภาษาไทยและอังกฤษตามที่พูด (อย่าแปลงเป็นภาษาอื่น)',
    'ตอบเฉพาะข้อความที่แก้แล้วเท่านั้น ห้ามใส่คำอธิบายหรือ prefix ใดๆ เพิ่ม',
  ].join('\n');
}

export async function polishText(
  text: string,
  settings: AppSettings,
  category: AppCategory,
  signal?: AbortSignal,
  tone: PolishTone = 'default',
): Promise<string> {
  if (!text.trim()) return text;
  try {
    const result = await chatComplete(settings, polishSystemPrompt(category, tone), text, signal);
    return result || text;
  } catch {
    signal?.throwIfAborted();
    // Never let a broken polish step block dictation — fall back to the raw transcript.
    console.warn('AI polish failed; using raw transcript.');
    return text;
  }
}

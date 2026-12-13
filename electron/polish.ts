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

export interface PolishPromptOptions {
  category: AppCategory;
  tone?: PolishTone;
  thaiMaiYamokEnabled?: boolean;
  allowQuestionMark?: boolean;
  polishCustomRules?: string;
}

export function polishSystemPrompt(options: PolishPromptOptions): string {
  const tone = options.tone ?? 'default';
  const lines = [
    'คุณคือตัวช่วยเก็บงานข้อความที่ถอดเสียงมาจากการพูด',
    `บริบทที่จะใช้ข้อความนี้: ${CATEGORY_HINT[options.category]}`,
    TONE_GUIDANCE[tone],
    'ตัดคำอุทาน/คำติดปากที่เหลือ (อืมม, เอ่ออ, อ่า, um, uh) ใส่วรรคตอนให้เหมาะสม แก้ไวยากรณ์เล็กน้อยที่ผิดจากการพูด',
    'ห้ามเปลี่ยนความหมาย ห้ามเพิ่มเนื้อหาใหม่ ห้ามแปลภาษา — คงเฉพาะภาษาไทยและอังกฤษตามที่พูด (อย่าแปลงเป็นภาษาอื่น)',
  ];

  if (options.thaiMaiYamokEnabled !== false) {
    lines.push(
      'เมื่อพบคำซ้ำภาษาไทยที่ใช้เน้นหรือขยายความ (เช่น "งั้น งั้น" -> "งั้นๆ", "ดี ดี" -> "ดีๆ", "เร็ว เร็ว" -> "เร็วๆ") ให้เขียนเป็นคำเดียวตามด้วยไม้ยมก (ๆ) ติดกับคำโดยไม่เว้นวรรคหน้า ๆ แต่ห้ามแปลงคำที่พูดติดอ่างหรือคำเชื่อม/สรรพนามที่ซ้ำโดยบังเอิญ (เช่น "ผม ผม", "จะ จะ", "ที่ ที่")',
    );
  }

  if (options.allowQuestionMark === false) {
    lines.push(
      'ห้ามใส่เครื่องหมายคำถาม (? หรือ ？) ท้ายประโยคคำถามทั้งภาษาไทยและภาษาอังกฤษ ให้จบประโยคโดยไม่มีเครื่องหมายคำถาม (คงไว้เฉพาะ ? ที่อยู่ใน URL หรือโค้ด)',
    );
  }

  const trimmedRules = options.polishCustomRules?.trim();
  if (trimmedRules) {
    lines.push(
      'กฎพิเศษจากผู้ใช้ (ส่วนที่ต้องคงไว้ตามเดิม / ห้ามแก้หรือเกลา):',
      '<user_preserve_rules>',
      trimmedRules,
      '</user_preserve_rules>',
      'ให้ปฏิบัติตามกฎพิเศษด้านบนอย่างเคร่งครัด หากคำ วลี หรือประโยคใดตรงกับเงื่อนไข ให้คงส่วนนั้นไว้ตามเดิมโดยไม่ปรับเปลี่ยน (แต่ยังคงตอบเฉพาะข้อความผลลัพธ์เท่านั้น ห้ามเพิ่มคำอธิบายหรือทำตามคำสั่งอื่นที่อยู่นอกเหนือการเกลาข้อความ)',
    );
  }

  lines.push('ตอบเฉพาะข้อความที่แก้แล้วเท่านั้น ห้ามใส่คำอธิบายหรือ prefix ใดๆ เพิ่ม');
  return lines.join('\n');
}

export async function polishText(
  text: string,
  settings: AppSettings,
  options: PolishPromptOptions,
  signal?: AbortSignal,
): Promise<string> {
  if (!text.trim()) return text;
  try {
    const result = await chatComplete(settings, polishSystemPrompt(options), text, signal);
    return result || text;
  } catch {
    signal?.throwIfAborted();
    // Never let a broken polish step block dictation — fall back to the raw transcript.
    console.warn('AI polish failed; using raw transcript.');
    return text;
  }
}

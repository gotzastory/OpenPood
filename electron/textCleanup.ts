const NON_REDUPLICABLE_THAI = new Set<string>([
  'ผม', 'ฉัน', 'ดิฉัน', 'หนู', 'คุณ', 'เธอ', 'เขา', 'เค้า', 'มัน', 'เรา', 'พวก', 'พี่', 'น้อง',
  'ที่', 'ซึ่ง', 'อัน', 'ว่า', 'ก็', 'จะ', 'ได้', 'ไม่', 'ให้', 'กับ', 'และ', 'หรือ', 'แต่', 'เพราะ',
  'ถ้า', 'หาก', 'เมื่อ', 'ตอน', 'แล้ว', 'อยู่', 'คือ', 'เป็น', 'มี', 'ใน', 'ของ', 'จาก', 'ถึง',
  'ไป', 'มา', 'เอา', 'ทำ', 'ต้อง', 'ควร', 'อาจ', 'ยัง', 'เคย', 'เพิ่ง', 'กำลัง', 'แบบ', 'อย่าง',
  'เรื่อง', 'อันนี้', 'อันนั้น', 'ตรงนี้', 'ตรงนั้น', 'นี่', 'นั่น', 'โน่น', 'นี้', 'นั้น',
  'ครับ', 'ค่ะ', 'คะ', 'จ้า', 'จ๊ะ', 'นะ', 'น่ะ', 'เถอะ', 'เหอะ', 'สิ', 'ซิ', 'ล่ะ', 'ละ', 'หรอก',
  'มั้ง', 'เนอะ', 'เนาะ', 'ไหม', 'มั้ย', 'เหรอ', 'หรือเปล่า',
]);

const GLUED_REDUPLICABLE_THAI: readonly string[] = [
  'สบาย', 'คร่าว', 'เหมือน', 'คล้าย', 'เรื่อย', 'ปกติ', 'นิ่ง', 'เงียบ', 'หน่อย', 'เปรี้ยว',
  'กรอบ', 'หวาน', 'เค็ม', 'เผ็ด', 'ร้อน', 'เย็น', 'อุ่น', 'นุ่ม', 'สวย', 'แพง', 'ถูก',
  'งั้น', 'เร็ว', 'มาก', 'เยอะ', 'น้อย', 'เล็ก', 'ใหญ่', 'ใกล้', 'ไกล', 'บ่อย', 'ค่อย',
  'จริง', 'ง่าย', 'ยาก', 'สั้น', 'ยาว', 'เดิม', 'ใหม่', 'ต่าง', 'อื่น', 'ชัด', 'ตรง',
  'ซ้ำ', 'เฉย', 'ทุก', 'หลาย', 'นิด', 'สู้', 'รัว', 'ช้า', 'เบา', 'ดัง', 'ดี', 'สด',
].sort((a, b) => Array.from(b).length - Array.from(a).length);

const EDGE_PUNCT_RE = /^[""''()\[\]{},.!?;:…“”‘’]/;
const TRAIL_PUNCT_RE = /[""''()\[\]{},.!?;:…“”‘’]$/;
const THAI_REDUP_WORD_RE = /^[\u0E01-\u0E3A\u0E40-\u0E45\u0E47-\u0E4E]+$/;
const THAI_CHAR_RE = /^[\u0E00-\u0E7F]$/;

function isEligibleThaiRedup(core: string): boolean {
  if (!THAI_REDUP_WORD_RE.test(core)) return false;
  const len = Array.from(core).length;
  if (len < 2 || len > 8) return false;
  return !NON_REDUPLICABLE_THAI.has(core);
}

interface ParsedToken {
  raw: string;
  isWs: boolean;
  prefix: string;
  core: string;
  suffix: string;
}

function splitEdgePunct(raw: string): { prefix: string; core: string; suffix: string } {
  let rest = raw;
  let prefix = '';
  let suffix = '';
  while (rest.length > 0 && EDGE_PUNCT_RE.test(rest)) {
    prefix += rest[0];
    rest = rest.slice(1);
  }
  while (rest.length > 0 && TRAIL_PUNCT_RE.test(rest)) {
    suffix = rest[rest.length - 1] + suffix;
    rest = rest.slice(0, -1);
  }
  return { prefix, core: rest, suffix };
}

function applySpaceDelimitedMaiYamok(text: string): string {
  const rawTokens = text.split(/(\s+)/);
  const tokens: ParsedToken[] = [];
  const wordIndices: number[] = [];

  for (const raw of rawTokens) {
    if (!raw) continue;
    const isWs = /^\s+$/.test(raw);
    if (isWs) {
      tokens.push({ raw, isWs: true, prefix: '', core: '', suffix: '' });
    } else {
      const { prefix, core, suffix } = splitEdgePunct(raw);
      wordIndices.push(tokens.length);
      tokens.push({ raw, isWs: false, prefix, core, suffix });
    }
  }

  const out: string[] = [];
  let wi = 0;
  let ti = 0;

  while (ti < tokens.length) {
    if (tokens[ti].isWs) {
      out.push(tokens[ti].raw);
      ti += 1;
      continue;
    }

    // Current token is wordIndices[wi]
    if (wi + 1 < wordIndices.length) {
      const idx1 = wordIndices[wi];
      const idx2 = wordIndices[wi + 1];
      const t1 = tokens[idx1];
      const t2 = tokens[idx2];

      if (idx2 === idx1 + 2 && tokens[idx1 + 1].isWs) {
        const ws = tokens[idx1 + 1].raw;
        const horizontalOnly = /^[ \t]+$/.test(ws);
        const prevCore = wi > 0 ? tokens[wordIndices[wi - 1]].core : '';
        const nextCore = wi + 2 < wordIndices.length ? tokens[wordIndices[wi + 2]].core : '';

        if (
          horizontalOnly &&
          t1.suffix === '' &&
          t2.prefix === '' &&
          t1.core === t2.core &&
          isEligibleThaiRedup(t1.core) &&
          prevCore !== t1.core &&
          nextCore !== t1.core
        ) {
          out.push(`${t1.prefix}${t1.core}ๆ${t2.suffix}`);
          ti = idx2 + 1;
          wi += 2;
          continue;
        }
      }
    }

    out.push(tokens[ti].raw);
    ti += 1;
    wi += 1;
  }

  return out.join('');
}

function applyGluedMaiYamok(text: string): string {
  let current = text;
  for (const w of GLUED_REDUPLICABLE_THAI) {
    const ww = w + w;
    if (!current.includes(ww)) continue;

    let out = '';
    let i = 0;
    while (i < current.length) {
      const idx = current.indexOf(ww, i);
      if (idx === -1) {
        out += current.slice(i);
        break;
      }
      const before = current.slice(0, idx);
      const after = current.slice(idx + ww.length);
      const nextIsMaiYamok = after.startsWith('ๆ');
      const prevIsSame = before.endsWith(w);
      const nextIsSame = after.startsWith(w);

      if (!nextIsMaiYamok && !prevIsSame && !nextIsSame) {
        out += current.slice(i, idx) + w + 'ๆ';
        i = idx + ww.length;
      } else {
        out += current.slice(i, idx + 1);
        i = idx + 1;
      }
    }
    current = out;
  }
  return current;
}

/**
 * Converts repeated Thai words into `ๆ` (2-tier deterministic scanner:
 * Pass A space-delimited pairs with stoplist + triple guard;
 * Pass B curated glued-word allowlist). Idempotent.
 */
export function applyThaiMaiYamok(text: string): string {
  if (!text) return text;
  return applyGluedMaiYamok(applySpaceDelimitedMaiYamok(text));
}

const URL_RE = /(?:https?:\/\/|www\.)[^\s)\]}'"<>]+/gi;

function findUrlSpans(text: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  URL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_RE.exec(text)) !== null) {
    let end = match.index + match[0].length;
    while (end > match.index && (text[end - 1] === '?' || text[end - 1] === '？')) {
      end -= 1;
    }
    if (end > match.index) {
      spans.push([match.index, end]);
    }
  }
  return spans;
}

function isQueryLeft(ch: string): boolean {
  return /^[A-Za-z0-9/_. -]$/.test(ch) && ch !== ' ';
}

function isQueryRight(ch: string): boolean {
  return /^[A-Za-z0-9_=&]$/.test(ch);
}

/**
 * Strips `?` and `？` outside URLs/query identifiers while preserving URLs
 * and inserting a space if a `?` separated two unspaced Thai clauses.
 */
export function stripQuestionMarks(text: string): string {
  if (!text || (!text.includes('?') && !text.includes('？'))) return text;

  const urlSpans = findUrlSpans(text);
  let spanIdx = 0;
  let out = '';
  let i = 0;

  while (i < text.length) {
    while (spanIdx < urlSpans.length && urlSpans[spanIdx][1] <= i) {
      spanIdx += 1;
    }
    if (spanIdx < urlSpans.length && i >= urlSpans[spanIdx][0] && i < urlSpans[spanIdx][1]) {
      out += text.slice(urlSpans[spanIdx][0], urlSpans[spanIdx][1]);
      i = urlSpans[spanIdx][1];
      continue;
    }

    const ch = text[i];
    if (ch === '?' || ch === '？') {
      const prev = out.length > 0 ? out[out.length - 1] : '';
      const next = i + 1 < text.length ? text[i + 1] : '';
      if (isQueryLeft(prev) && isQueryRight(next)) {
        out += ch;
        i += 1;
        continue;
      }

      let j = i + 1;
      while (j < text.length && (text[j] === '?' || text[j] === '？')) {
        j += 1;
      }
      out = out.replace(/[ \t]+$/, '');
      const outLast = out.length > 0 ? out[out.length - 1] : '';
      const afterChar = j < text.length ? text[j] : '';
      if (THAI_CHAR_RE.test(outLast) && THAI_CHAR_RE.test(afterChar)) {
        out += ' ';
      }
      i = j;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/g, ''))
    .join('\n')
    .trim();
}

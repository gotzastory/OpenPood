import Store from 'electron-store';
import { STORE_DIRECTORY } from './storage';
import { normalizeThaiSpacing } from './transcribe';

export interface CorrectionRule {
  from: string;
  to: string;
  /**
   * Default `true` when omitted in existing dictionary.json.
   * When true, insert a single ASCII space if adjacent to another ASCII-alphanumeric
   * word/replacement output; when false, concatenate with no space.
   */
  spaceBetween?: boolean;
}

interface DictionarySchema {
  words: string[];
  corrections: CorrectionRule[];
}

const dictionaryStore = new Store<DictionarySchema>({
  cwd: STORE_DIRECTORY,
  name: 'dictionary',
  defaults: { words: [], corrections: [] },
});

export function listDictionaryWords(): string[] {
  return dictionaryStore.get('words');
}

export function setDictionaryWords(words: string[]): string[] {
  const cleaned = [...new Set(words.map((w) => w.trim()).filter(Boolean))];
  dictionaryStore.set('words', cleaned);
  return cleaned;
}

export function listCorrections(): CorrectionRule[] {
  return dictionaryStore.get('corrections');
}

export function setCorrections(rules: CorrectionRule[]): CorrectionRule[] {
  const cleaned = rules
    .map((r) => ({
      from: r.from.trim(),
      to: r.to.trim(),
      spaceBetween: r.spaceBetween !== false,
    }))
    .filter((r) => r.from && r.to);
  dictionaryStore.set('corrections', cleaned);
  return cleaned;
}

function isAsciiOnly(s: string): boolean {
  return /^[\x00-\x7F]+$/.test(s);
}

function isAsciiAlnum(ch: string): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) // a-z
  );
}

interface CorrectionMatcher {
  patternChars: string[];
  patternLower: string;
  to: string;
  spaceBetween: boolean;
  isAscii: boolean;
  explicit: boolean;
  order: number;
}

function buildMatchers(rules: readonly CorrectionRule[]): CorrectionMatcher[] {
  const matchers: CorrectionMatcher[] = [];
  const explicitKeys = new Set<string>();

  const validRules = rules
    .map((r, order) => ({
      from: r.from.trim(),
      to: r.to.trim(),
      spaceBetween: r.spaceBetween !== false,
      order,
    }))
    .filter((r) => r.from && r.to);

  for (const rule of validRules) {
    const isAscii = isAsciiOnly(rule.from);
    const key = isAscii ? `a:${rule.from.toLowerCase()}` : `u:${rule.from}`;
    explicitKeys.add(key);
    matchers.push({
      patternChars: Array.from(rule.from),
      patternLower: isAscii ? rule.from.toLowerCase() : rule.from,
      to: rule.to,
      spaceBetween: rule.spaceBetween,
      isAscii,
      explicit: true,
      order: rule.order,
    });
  }

  for (const rule of validRules) {
    const normalized = normalizeThaiSpacing(rule.from);
    if (!normalized || normalized === rule.from) continue;
    const isAscii = isAsciiOnly(normalized);
    const key = isAscii ? `a:${normalized.toLowerCase()}` : `u:${normalized}`;
    if (explicitKeys.has(key)) continue;
    explicitKeys.add(key);
    matchers.push({
      patternChars: Array.from(normalized),
      patternLower: isAscii ? normalized.toLowerCase() : normalized,
      to: rule.to,
      spaceBetween: rule.spaceBetween,
      isAscii,
      explicit: false,
      order: rule.order,
    });
  }

  matchers.sort((a, b) => {
    const lenDiff = b.patternChars.length - a.patternChars.length;
    if (lenDiff !== 0) return lenDiff;
    if (a.explicit !== b.explicit) return a.explicit ? -1 : 1;
    return a.order - b.order;
  });

  return matchers;
}

function matchesAt(chars: readonly string[], start: number, matcher: CorrectionMatcher): boolean {
  const len = matcher.patternChars.length;
  if (start + len > chars.length) return false;
  if (matcher.isAscii) {
    for (let j = 0; j < len; j++) {
      if (chars[start + j].toLowerCase() !== matcher.patternLower[j]) return false;
    }
    return true;
  }
  for (let j = 0; j < len; j++) {
    if (chars[start + j] !== matcher.patternChars[j]) return false;
  }
  return true;
}

/**
 * Single-pass longest-match correction scanner with `spaceBetween` boundary rules.
 * Latin-only `from` matches case-insensitively; Thai/mixed stays exact.
 */
export function applyCorrectionsToText(text: string, rules: readonly CorrectionRule[]): string {
  const matchers = buildMatchers(rules);
  if (matchers.length === 0 || !text) return text;

  const chars = Array.from(text);
  let out = '';
  let lastWasRule = false;
  let lastSpaceBetween = false;
  let lastRuleFromEndsAscii = false;
  let i = 0;

  while (i < chars.length) {
    let matched: CorrectionMatcher | null = null;
    for (const m of matchers) {
      if (matchesAt(chars, i, m)) {
        matched = m;
        break;
      }
    }

    if (matched) {
      const outLast = out.length > 0 ? out[out.length - 1] : '';
      const toFirst = matched.to[0] ?? '';
      const fromFirst = matched.patternChars[0] ?? '';
      const fromLast = matched.patternChars[matched.patternChars.length - 1] ?? '';

      if (isAsciiAlnum(outLast) && isAsciiAlnum(toFirst)) {
        const shouldSpace = lastWasRule
          ? lastSpaceBetween && matched.spaceBetween
          : matched.spaceBetween && !isAsciiAlnum(fromFirst);
        if (shouldSpace) out += ' ';
      }

      out += matched.to;
      lastWasRule = true;
      lastSpaceBetween = matched.spaceBetween;
      lastRuleFromEndsAscii = isAsciiAlnum(fromLast);
      i += matched.patternChars.length;
    } else {
      const ch = chars[i];
      const outLast = out.length > 0 ? out[out.length - 1] : '';
      if (
        lastWasRule &&
        lastSpaceBetween &&
        !lastRuleFromEndsAscii &&
        isAsciiAlnum(outLast) &&
        isAsciiAlnum(ch)
      ) {
        out += ' ';
      }
      out += ch;
      lastWasRule = false;
      lastSpaceBetween = false;
      lastRuleFromEndsAscii = false;
      i += 1;
    }
  }

  return out;
}

export function applyCorrections(text: string): string {
  return applyCorrectionsToText(text, listCorrections());
}

export function dictionaryPrompt(): string {
  const words = listDictionaryWords();
  if (words.length === 0) return '';
  // Whisper's `prompt` biases toward text that reads like real preceding context,
  // not a bare word list — embedding the words in a natural sentence in the
  // expected output style (mixed Thai/English) makes the bias noticeably stronger,
  // e.g. correcting Thai-accented English words that would otherwise be
  // mis-transcribed as similar-sounding Thai words.
  return `คำศัพท์ที่มักพูดถึง เช่น ${words.join(', ')}`;
}

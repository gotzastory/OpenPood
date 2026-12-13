import { describe, expect, it } from 'vitest';
import { applyThaiMaiYamok, stripQuestionMarks } from './textCleanup';
import { normalizeThaiSpacing } from './transcribe';

describe('applyThaiMaiYamok', () => {
  it('converts space-delimited repeated Thai words and preserves space after ๆ (AC-09)', () => {
    expect(applyThaiMaiYamok('งั้น งั้น')).toBe('งั้นๆ');
    expect(normalizeThaiSpacing(applyThaiMaiYamok('ดี ดี นะ'))).toBe('ดีๆ นะ');
    expect(normalizeThaiSpacing(applyThaiMaiYamok('เร็ว เร็ว หน่อย'))).toBe('เร็วๆ หน่อย');
  });

  it('converts curated glued reduplications from unspaced STT models (AC-09)', () => {
    expect(applyThaiMaiYamok('ดีดี')).toBe('ดีๆ');
    expect(applyThaiMaiYamok('งั้นงั้น')).toBe('งั้นๆ');
    expect(applyThaiMaiYamok('เร็วเร็ว')).toBe('เร็วๆ');
    expect(applyThaiMaiYamok('มากๆเลย')).toBe('มากๆเลย');
  });

  it('guards against stutter, pronouns/connectors, 3+ repeats, and real Thai words (AC-10)', () => {
    expect(applyThaiMaiYamok('ผม ผมคิดว่า')).toBe('ผม ผมคิดว่า');
    expect(applyThaiMaiYamok('จะ จะไป')).toBe('จะ จะไป');
    expect(applyThaiMaiYamok('ที่ ที่บอก')).toBe('ที่ ที่บอก');
    expect(applyThaiMaiYamok('ครับ ครับ')).toBe('ครับ ครับ');
    expect(applyThaiMaiYamok('ดี ดี ดี')).toBe('ดี ดี ดี');
    expect(applyThaiMaiYamok('ไป ไป ไป')).toBe('ไป ไป ไป');
    expect(applyThaiMaiYamok('ดีดีดี')).toBe('ดีดีดี');
    expect(applyThaiMaiYamok('นานาชาติ')).toBe('นานาชาติ');
    expect(applyThaiMaiYamok('บรรทัด')).toBe('บรรทัด');
    expect(applyThaiMaiYamok('สรรหา')).toBe('สรรหา');
    expect(applyThaiMaiYamok('กกต.')).toBe('กกต.');
  });

  it('is idempotent when called multiple times (AC-12)', () => {
    const once = applyThaiMaiYamok('ดี ดี นะ เร็วเร็ว');
    expect(once).toBe('ดีๆ นะ เร็วๆ');
    expect(applyThaiMaiYamok(once)).toBe(once);
  });

  it('does not collapse across newlines or punctuation', () => {
    expect(applyThaiMaiYamok('ดี\nดี')).toBe('ดี\nดี');
    expect(applyThaiMaiYamok('ดี, ดี')).toBe('ดี, ดี');
  });
});

describe('stripQuestionMarks', () => {
  it('strips Thai, English, and fullwidth question marks and trailing spaces (AC-13)', () => {
    expect(stripQuestionMarks('วันนี้กินอะไรดี?')).toBe('วันนี้กินอะไรดี');
    expect(stripQuestionMarks('ใช่ไหม???')).toBe('ใช่ไหม');
    expect(stripQuestionMarks('จริงเหรอ？')).toBe('จริงเหรอ');
    expect(stripQuestionMarks('ไปไหม ?')).toBe('ไปไหม');
    expect(stripQuestionMarks('ไปไหม?เดี๋ยวรอนะ')).toBe('ไปไหม เดี๋ยวรอนะ');
  });

  it('preserves ? inside URLs while stripping sentence-ending ? (AC-15)', () => {
    expect(stripQuestionMarks('ดูที่ https://example.com/search?q=openpood&v=2 ได้ไหม?')).toBe(
      'ดูที่ https://example.com/search?q=openpood&v=2 ได้ไหม',
    );
    expect(stripQuestionMarks('https://example.com?')).toBe('https://example.com');
  });
});

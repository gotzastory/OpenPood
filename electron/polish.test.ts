import { describe, expect, it, vi } from 'vitest';

vi.mock('./llm', () => ({ chatComplete: vi.fn() }));

import { polishSystemPrompt } from './polish';

describe('polishSystemPrompt', () => {
  it('includes Mai Yamok instruction when thaiMaiYamokEnabled is true and omits when false (AC-11, AC-12)', () => {
    const enabled = polishSystemPrompt({ category: 'general', thaiMaiYamokEnabled: true });
    expect(enabled).toContain('ไม้ยมก (ๆ)');

    const disabled = polishSystemPrompt({ category: 'general', thaiMaiYamokEnabled: false });
    expect(disabled).not.toContain('ไม้ยมก (ๆ)');
  });

  it('includes no-question-mark instruction only when allowQuestionMark is false (AC-14, AC-16)', () => {
    const allowed = polishSystemPrompt({ category: 'general', allowQuestionMark: true });
    expect(allowed).not.toContain('ห้ามใส่เครื่องหมายคำถาม');

    const disallowed = polishSystemPrompt({ category: 'general', allowQuestionMark: false });
    expect(disallowed).toContain('ห้ามใส่เครื่องหมายคำถาม');
  });

  it('injects <user_preserve_rules> only when polishCustomRules is non-empty (AC-17)', () => {
    const empty = polishSystemPrompt({ category: 'general', polishCustomRules: '   ' });
    expect(empty).not.toContain('<user_preserve_rules>');

    const withRules = polishSystemPrompt({
      category: 'code',
      polishCustomRules: 'ห้ามแก้ชื่อตัวแปรและคำสั่ง CLI',
    });
    expect(withRules).toContain('<user_preserve_rules>');
    expect(withRules).toContain('ห้ามแก้ชื่อตัวแปรและคำสั่ง CLI');
    expect(withRules).toContain('</user_preserve_rules>');
  });
});

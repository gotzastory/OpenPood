import { describe, expect, it, vi } from 'vitest';

vi.mock('./storage', () => ({ STORE_DIRECTORY: 'unused-test-directory' }));
vi.mock('electron-store', () => ({
  default: class {
    get() {
      return [];
    }
    set() {}
  },
}));

import { applyCorrectionsToText, type CorrectionRule } from './dictionary';

describe('applyCorrectionsToText (longest-match & spaceBetween)', () => {
  it('prefers longest match regardless of rule order (AC-04)', () => {
    const rules: CorrectionRule[] = [
      { from: 'คอร์ส', to: 'Claude' },
      { from: 'โค้ด', to: 'Code' },
      { from: 'คอร์สโค้ด', to: 'Claude Code' },
    ];
    expect(applyCorrectionsToText('คอร์สโค้ด', rules)).toBe('Claude Code');
    expect(applyCorrectionsToText('ใช้คอร์สโค้ดวันนี้', [...rules].reverse())).toBe(
      'ใช้Claude Codeวันนี้',
    );
  });

  it('inserts space between adjacent ASCII rules when spaceBetween is true or omitted (AC-02, AC-05)', () => {
    const rules: CorrectionRule[] = [
      { from: 'คอร์ส', to: 'Claude' }, // omitted -> true
      { from: 'โค้ด', to: 'Code', spaceBetween: true },
    ];
    expect(applyCorrectionsToText('ใช้คอร์สโค้ดวันนี้', rules)).toBe('ใช้Claude Codeวันนี้');
  });

  it('concatenates without space when spaceBetween is false (AC-06)', () => {
    const rules: CorrectionRule[] = [
      { from: 'โอเพ่น', to: 'Open', spaceBetween: false },
      { from: 'พุด', to: 'Pood', spaceBetween: false },
    ];
    expect(applyCorrectionsToText('โอเพ่นพุด', rules)).toBe('OpenPood');
  });

  it('handles mixed literal English and rule boundaries without breaking existing English words (AC-07)', () => {
    expect(
      applyCorrectionsToText('คอร์สCode', [{ from: 'คอร์ส', to: 'Claude', spaceBetween: true }]),
    ).toBe('Claude Code');
    expect(
      applyCorrectionsToText('Claudeโค้ด', [{ from: 'โค้ด', to: 'Code', spaceBetween: true }]),
    ).toBe('Claude Code');
    expect(
      applyCorrectionsToText('decode', [{ from: 'code', to: 'Code', spaceBetween: true }]),
    ).toBe('deCode');
    expect(
      applyCorrectionsToText('barCode', [{ from: 'bar', to: 'Bar', spaceBetween: true }]),
    ).toBe('BarCode');
  });

  it('matches Thai-spaced rule patterns via implicit normalized alias', () => {
    const rules: CorrectionRule[] = [{ from: 'คอร์ส โค้ด', to: 'Claude Code' }];
    expect(applyCorrectionsToText('คอร์สโค้ด', rules)).toBe('Claude Code');
    expect(applyCorrectionsToText('คอร์ส โค้ด', rules)).toBe('Claude Code');
  });

  it('does not chain-mutate output of an earlier rule', () => {
    const rules: CorrectionRule[] = [
      { from: 'foo', to: 'bar' },
      { from: 'bar', to: 'baz' },
    ];
    expect(applyCorrectionsToText('foo bar', rules)).toBe('bar baz');
  });
});

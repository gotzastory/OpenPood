import { describe, expect, it } from 'vitest';
import {
  defaultAppProfiles,
  deleteProfileFromList,
  inferCategory,
  migrateAppProfiles,
  normalizeProcessName,
  profileForProcess,
  resolveAppContext,
  sanitizeAppProfiles,
  upsertProfileInList,
  type AppProfile,
} from './activeWindow';
import { polishSystemPrompt } from './polish';

describe('normalizeProcessName', () => {
  it('strips paths, whitespace, case, and .exe suffix', () => {
    expect(normalizeProcessName('C:\\Program Files\\VS Code\\Code.EXE')).toBe('code');
    expect(normalizeProcessName('  LINE.exe ')).toBe('line');
    expect(normalizeProcessName('cursor.exe')).toBe('cursor');
    expect(normalizeProcessName('   ')).toBe('');
  });
});

describe('inferCategory', () => {
  it.each([
    ['outlook', 'email'],
    ['OUTLOOK.EXE', 'email'],
    ['olk', 'email'],
    ['slack', 'chat'],
    ['line', 'chat'],
    ['Code', 'code'],
    ['cursor.exe', 'code'],
    ['windsurf', 'code'],
    ['wt', 'code'],
    ['pwsh', 'code'],
    ['devenv', 'code'],
    ['winword', 'docs'],
    ['notion', 'docs'],
    ['obsidian', 'docs'],
    ['notepad', 'docs'],
    ['notepad++', 'docs'],
    ['chrome', 'general'],
    ['', 'general'],
  ])('%j -> %s', (processName, expected) => {
    expect(inferCategory(processName)).toBe(expected);
  });
});

describe('defaultAppProfiles', () => {
  it('pre-seeds all 9 default profiles', () => {
    const defaults = defaultAppProfiles();
    expect(defaults).toHaveLength(9);
    expect(defaults.map((p) => p.processName)).toEqual([
      'outlook',
      'olk',
      'line',
      'discord',
      'slack',
      'code',
      'windowsterminal',
      'winword',
      'notion',
    ]);
    expect(defaults.find((p) => p.processName === 'windowsterminal')?.polishEnabled).toBe(false);
  });
});

describe('sanitizeAppProfiles', () => {
  it('normalizes v2 names, falls back invalid enum values, and drops bad or duplicate entries', () => {
    expect(sanitizeAppProfiles([
      { processName: ' Cursor.EXE ', displayName: ' Cursor ', category: 'code', polishEnabled: false, tone: 'concise' },
      { processName: 'cursor', displayName: 'Duplicate', category: 'general', polishEnabled: true, tone: 'default' },
      { processName: '', displayName: 'Empty', category: 'general', polishEnabled: true, tone: 'default' },
      { processName: 'x'.repeat(65), displayName: 'TooLong', category: 'general', polishEnabled: true, tone: 'default' },
      null,
      { processName: 'obsidian.exe', displayName: '', category: 'invalid', polishEnabled: true, tone: 'weird' },
    ])).toEqual([
      { processName: 'cursor', displayName: 'Cursor', category: 'code', polishEnabled: false, tone: 'concise' },
      { processName: 'obsidian', displayName: 'obsidian', category: 'docs', polishEnabled: true, tone: 'default' },
    ]);
  });

  it('rejects non-arrays and caps the list length at 50', () => {
    expect(sanitizeAppProfiles('outlook')).toEqual([]);
    const many = Array.from({ length: 60 }, (_, i) => ({
      processName: `app${i}`,
      displayName: `App ${i}`,
      category: 'general',
      polishEnabled: true,
      tone: 'default',
    }));
    expect(sanitizeAppProfiles(many)).toHaveLength(50);
  });
});

describe('migrateAppProfiles (v1 -> v2)', () => {
  it('seeds 9 default profiles when storage is missing', () => {
    const result = migrateAppProfiles(undefined);
    expect(result.migrated).toBe(true);
    expect(result.profiles).toHaveLength(9);
  });

  it('migrates legacy v1 entries and merges defaults without overwriting user profiles', () => {
    const legacy = [
      { process: 'Outlook.EXE', polish: false, tone: 'สุภาพ ทางการ' },
      { process: 'mycustomapp', polish: true, tone: 'กระชับ' },
      { process: 'line', polish: true, tone: 'casual' },
    ];
    const result = migrateAppProfiles(legacy);
    expect(result.migrated).toBe(true);
    // User's customized outlook profile must stay polishEnabled=false (not overwritten by default)
    expect(result.profiles.find((p) => p.processName === 'outlook')).toEqual({
      processName: 'outlook',
      displayName: 'Outlook',
      category: 'email',
      polishEnabled: false,
      tone: 'formal',
    });
    expect(result.profiles.find((p) => p.processName === 'mycustomapp')).toEqual({
      processName: 'mycustomapp',
      displayName: 'mycustomapp',
      category: 'general',
      polishEnabled: true,
      tone: 'concise',
    });
    // Remaining defaults are merged in
    expect(result.profiles.some((p) => p.processName === 'code')).toBe(true);
    expect(result.profiles.some((p) => p.processName === 'notion')).toBe(true);
  });

  it('does not re-migrate an already v2 list (even if user deleted some defaults)', () => {
    const v2: AppProfile[] = [
      { processName: 'cursor', displayName: 'Cursor', category: 'code', polishEnabled: true, tone: 'concise' },
    ];
    const result = migrateAppProfiles(v2);
    expect(result.migrated).toBe(false);
    expect(result.profiles).toEqual(v2);
  });
});

describe('upsertProfileInList & deleteProfileFromList', () => {
  it('adds, updates in place, normalizes .exe, rejects blank names, and deletes', () => {
    const initial = defaultAppProfiles();
    const added = upsertProfileInList(initial, {
      processName: 'Cursor.exe',
      displayName: 'Cursor',
      category: 'code',
      polishEnabled: false,
      tone: 'concise',
    });
    expect(added).toHaveLength(10);
    expect(added[9].processName).toBe('cursor');

    const updated = upsertProfileInList(added, {
      processName: 'CURSOR',
      displayName: 'Cursor IDE',
      category: 'code',
      polishEnabled: true,
      tone: 'default',
    });
    expect(updated).toHaveLength(10);
    expect(updated[9]).toEqual({
      processName: 'cursor',
      displayName: 'Cursor IDE',
      category: 'code',
      polishEnabled: true,
      tone: 'default',
    });

    expect(() => upsertProfileInList(updated, { processName: '   ' })).toThrow();

    const deleted = deleteProfileFromList(updated, 'Cursor.EXE');
    expect(deleted).toHaveLength(9);
    expect(deleted.some((p) => p.processName === 'cursor')).toBe(false);
  });
});

describe('profileForProcess & resolveAppContext', () => {
  const profiles: AppProfile[] = [
    { processName: 'outlook', displayName: 'Outlook', category: 'email', polishEnabled: true, tone: 'formal' },
    { processName: 'windowsterminal', displayName: 'Windows Terminal', category: 'code', polishEnabled: false, tone: 'concise' },
  ];

  it('matches exact normalized process name and skips polish when polishEnabled is false', () => {
    expect(profileForProcess(profiles, 'OUTLOOK.exe')?.tone).toBe('formal');
    expect(resolveAppContext(profiles, 'windowsterminal.exe', true)).toEqual({
      category: 'code',
      polishEnabled: false,
      tone: 'concise',
    });
  });

  it('falls back to inferred category and global polish setting when unmatched', () => {
    expect(resolveAppContext(profiles, 'cursor.exe', true)).toEqual({
      category: 'code',
      polishEnabled: true,
      tone: 'default',
    });
    expect(resolveAppContext(profiles, 'unknown-app', false)).toEqual({
      category: 'general',
      polishEnabled: false,
      tone: 'default',
    });
  });

  it('enforces global aiPolishEnabled as master switch and uses exact process match only', () => {
    expect(resolveAppContext(profiles, 'outlook.exe', false)).toEqual({
      category: 'email',
      polishEnabled: false,
      tone: 'formal',
    });
    expect(resolveAppContext(profiles, 'outlook.exe', true)).toEqual({
      category: 'email',
      polishEnabled: true,
      tone: 'formal',
    });
    expect(profileForProcess([{ processName: 'line', displayName: 'LINE', category: 'chat', polishEnabled: true, tone: 'casual' }], 'LINE.exe')?.processName).toBe('line');
    expect(profileForProcess([{ processName: 'line', displayName: 'LINE', category: 'chat', polishEnabled: true, tone: 'casual' }], 'lineapp')).toBeUndefined();
    expect(profileForProcess([{ processName: 'code', displayName: 'VS Code', category: 'code', polishEnabled: true, tone: 'concise' }], 'vscode-helper')).toBeUndefined();
  });
});

describe('polishSystemPrompt', () => {
  it('reflects AppCategory and PolishTone in the system prompt', () => {
    const emailFormal = polishSystemPrompt({ category: 'email', tone: 'formal' });
    expect(emailFormal).toContain('อีเมล');
    expect(emailFormal).toContain('โทนภาษา: ทางการ');

    const codeConcise = polishSystemPrompt({ category: 'code', tone: 'concise' });
    expect(codeConcise).toContain('โค้ด');
    expect(codeConcise).toContain('กระชับ');

    const docsCasual = polishSystemPrompt({ category: 'docs', tone: 'casual' });
    expect(docsCasual).toContain('เอกสาร');
    expect(docsCasual).toContain('เป็นกันเอง');
  });

  it('enforces tone priority over app context and preserve rules over tone', () => {
    for (const tone of ['formal', 'concise', 'casual'] as const) {
      const prompt = polishSystemPrompt({
        category: 'chat',
        tone,
        polishCustomRules: 'ห้ามแก้คำว่า นิดนึง',
      });
      expect(prompt).not.toContain('แก้ไวยากรณ์เล็กน้อย');
      expect(prompt).toContain('มีลำดับความสำคัญเหนือบริบทของแอป');
      const chatLine = prompt.split('\n').find((line) => line.startsWith('บริบท')) ?? '';
      expect(chatLine).not.toContain('สุภาพ');
      expect(chatLine).not.toContain('ธรรมชาติ');
      expect(prompt.indexOf('โทนภาษา:')).toBeGreaterThan(prompt.indexOf('ตัดคำอุทาน'));
      expect(prompt.indexOf('<user_preserve_rules>')).toBeGreaterThan(prompt.indexOf('โทนภาษา:'));
      expect(prompt).toContain('มีลำดับความสำคัญเหนือโทนภาษา');
    }

    const defaultPrompt = polishSystemPrompt({ category: 'email', tone: 'default' });
    expect(defaultPrompt).toContain('แก้ไวยากรณ์เล็กน้อย');
    expect(defaultPrompt).toContain('คงระดับภาษา');
    expect(defaultPrompt).not.toContain('มีลำดับความสำคัญเหนือบริบทของแอป');
    const emailLine = defaultPrompt.split('\n').find((line) => line.startsWith('บริบท')) ?? '';
    expect(emailLine).not.toContain('สุภาพ');
  });
});

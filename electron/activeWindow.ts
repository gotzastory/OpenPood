export type AppCategory = 'email' | 'chat' | 'code' | 'docs' | 'general';

export type PolishTone = 'default' | 'formal' | 'casual' | 'concise';

export interface AppProfile {
  processName: string;
  displayName: string;
  category: AppCategory;
  polishEnabled: boolean;
  tone: PolishTone;
}

export interface ResolvedAppContext {
  category: AppCategory;
  polishEnabled: boolean;
  tone: PolishTone;
}

const VALID_CATEGORIES = new Set<AppCategory>(['email', 'chat', 'code', 'docs', 'general']);
const VALID_TONES = new Set<PolishTone>(['default', 'formal', 'casual', 'concise']);

export const MAX_APP_PROFILES = 50;
const MAX_PROCESS_CHARS = 64;
const MAX_DISPLAY_CHARS = 80;

export function normalizeProcessName(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  const base = trimmed.split(/[\\/]/).pop() ?? trimmed;
  return base.replace(/\.exe$/, '').trim();
}

export function defaultAppProfiles(): AppProfile[] {
  return [
    { processName: 'outlook', displayName: 'Outlook', category: 'email', polishEnabled: true, tone: 'formal' },
    { processName: 'olk', displayName: 'Outlook (New)', category: 'email', polishEnabled: true, tone: 'formal' },
    { processName: 'line', displayName: 'LINE', category: 'chat', polishEnabled: true, tone: 'casual' },
    { processName: 'discord', displayName: 'Discord', category: 'chat', polishEnabled: true, tone: 'casual' },
    { processName: 'slack', displayName: 'Slack', category: 'chat', polishEnabled: true, tone: 'default' },
    { processName: 'code', displayName: 'VS Code', category: 'code', polishEnabled: true, tone: 'concise' },
    { processName: 'windowsterminal', displayName: 'Windows Terminal', category: 'code', polishEnabled: false, tone: 'concise' },
    { processName: 'winword', displayName: 'Microsoft Word', category: 'docs', polishEnabled: true, tone: 'formal' },
    { processName: 'notion', displayName: 'Notion', category: 'docs', polishEnabled: true, tone: 'default' },
  ];
}

const EXACT_CATEGORY_MAP: Record<string, AppCategory> = {
  outlook: 'email',
  olk: 'email',
  thunderbird: 'email',
  hxmail: 'email',
  line: 'chat',
  discord: 'chat',
  slack: 'chat',
  'ms-teams': 'chat',
  teams: 'chat',
  telegram: 'chat',
  whatsapp: 'chat',
  messenger: 'chat',
  code: 'code',
  cursor: 'code',
  windsurf: 'code',
  idea64: 'code',
  devenv: 'code',
  pycharm: 'code',
  sublime_text: 'code',
  windowsterminal: 'code',
  wt: 'code',
  powershell: 'code',
  pwsh: 'code',
  cmd: 'code',
  winword: 'docs',
  notion: 'docs',
  obsidian: 'docs',
  notepad: 'docs',
  'notepad++': 'docs',
};

const SUBSTRING_CATEGORY_HINTS: [string, AppCategory][] = [
  ['outlook', 'email'],
  ['thunderbird', 'email'],
  ['slack', 'chat'],
  ['discord', 'chat'],
  ['teams', 'chat'],
  ['telegram', 'chat'],
  ['whatsapp', 'chat'],
  ['messenger', 'chat'],
  ['cursor', 'code'],
  ['windsurf', 'code'],
  ['devenv', 'code'],
  ['pycharm', 'code'],
  ['idea64', 'code'],
  ['sublime_text', 'code'],
  ['windowsterminal', 'code'],
  ['powershell', 'code'],
  ['winword', 'docs'],
  ['notion', 'docs'],
  ['obsidian', 'docs'],
  ['notepad', 'docs'],
];

/** Infers an app category from a Windows process name (path/case/.exe ignored). */
export function inferCategory(processName: string): AppCategory {
  const key = normalizeProcessName(processName);
  if (!key) return 'general';
  if (key in EXACT_CATEGORY_MAP) return EXACT_CATEGORY_MAP[key];
  for (const [hint, category] of SUBSTRING_CATEGORY_HINTS) {
    if (key.includes(hint)) return category;
  }
  return 'general';
}

/** Alias kept for callers that imported the previous helper name. */
export const categoryForProcess = inferCategory;

function mapLegacyTone(raw: string): PolishTone {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return 'default';
  if (VALID_TONES.has(normalized as PolishTone)) return normalized as PolishTone;
  if (normalized.includes('formal') || normalized.includes('สุภาพ') || normalized.includes('ทางการ')) return 'formal';
  if (normalized.includes('casual') || normalized.includes('กันเอง') || normalized.includes('สบาย')) return 'casual';
  if (normalized.includes('concise') || normalized.includes('กระชับ') || normalized.includes('สั้น')) return 'concise';
  return 'default';
}

function isLegacyV1Item(item: Record<string, unknown>): boolean {
  return typeof item.process === 'string' && typeof item.processName !== 'string';
}

const DEFAULT_DISPLAY_BY_PROCESS = new Map(
  defaultAppProfiles().map((profile) => [profile.processName, profile.displayName]),
);

export function sanitizeAppProfile(input: unknown): AppProfile | null {
  if (typeof input !== 'object' || input === null) return null;
  const record = input as Record<string, unknown>;

  if (isLegacyV1Item(record)) {
    if (typeof record.polish !== 'boolean' || typeof record.tone !== 'string') return null;
    const processName = normalizeProcessName(record.process as string);
    if (!processName || processName.length > MAX_PROCESS_CHARS) return null;
    return {
      processName,
      displayName: DEFAULT_DISPLAY_BY_PROCESS.get(processName) ?? processName,
      category: inferCategory(processName),
      polishEnabled: record.polish,
      tone: mapLegacyTone(record.tone),
    };
  }

  if (typeof record.processName !== 'string') return null;
  const processName = normalizeProcessName(record.processName);
  if (!processName || processName.length > MAX_PROCESS_CHARS) return null;

  const rawDisplay = typeof record.displayName === 'string' ? record.displayName.trim() : '';
  const displayName = (rawDisplay || DEFAULT_DISPLAY_BY_PROCESS.get(processName) || processName).slice(0, MAX_DISPLAY_CHARS);

  const category =
    typeof record.category === 'string' && VALID_CATEGORIES.has(record.category as AppCategory)
      ? (record.category as AppCategory)
      : inferCategory(processName);

  const polishEnabled = typeof record.polishEnabled === 'boolean' ? record.polishEnabled : true;
  const tone =
    typeof record.tone === 'string' && VALID_TONES.has(record.tone as PolishTone)
      ? (record.tone as PolishTone)
      : 'default';

  return { processName, displayName, category, polishEnabled, tone };
}

/** Validates and deduplicates an array of v2 (or legacy v1) profiles arriving from disk or IPC. */
export function sanitizeAppProfiles(input: unknown): AppProfile[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const profiles: AppProfile[] = [];
  for (const item of input) {
    if (profiles.length >= MAX_APP_PROFILES) break;
    const cleaned = sanitizeAppProfile(item);
    if (!cleaned || seen.has(cleaned.processName)) continue;
    seen.add(cleaned.processName);
    profiles.push(cleaned);
  }
  return profiles;
}

/**
 * Migrates raw stored profiles to v2.
 * - Missing/non-array data seeds the 9 default profiles.
 * - Legacy v1 entries (`{ process, polish, tone }`) are converted to v2 and
 *   merged with defaults without overwriting any existing user profile.
 */
export function migrateAppProfiles(raw: unknown): { profiles: AppProfile[]; migrated: boolean } {
  if (!Array.isArray(raw)) {
    return { profiles: defaultAppProfiles(), migrated: true };
  }
  const hasLegacy = raw.some(
    (item) => typeof item === 'object' && item !== null && isLegacyV1Item(item as Record<string, unknown>),
  );
  const sanitized = sanitizeAppProfiles(raw);
  if (!hasLegacy) {
    return { profiles: sanitized, migrated: false };
  }

  const seen = new Set(sanitized.map((profile) => profile.processName));
  const merged = [...sanitized];
  for (const preset of defaultAppProfiles()) {
    if (merged.length >= MAX_APP_PROFILES) break;
    if (!seen.has(preset.processName)) {
      seen.add(preset.processName);
      merged.push(preset);
    }
  }
  return { profiles: merged, migrated: true };
}

export function upsertProfileInList(profiles: readonly AppProfile[], input: unknown): AppProfile[] {
  const cleaned = sanitizeAppProfile(input);
  if (!cleaned) {
    throw new Error('กรุณาระบุชื่อโปรเซสของแอป เช่น code หรือ line');
  }
  const next = [...profiles];
  const index = next.findIndex((item) => item.processName === cleaned.processName);
  if (index >= 0) {
    next[index] = cleaned;
  } else if (next.length < MAX_APP_PROFILES) {
    next.push(cleaned);
  }
  return next;
}

export function deleteProfileFromList(profiles: readonly AppProfile[], processName: unknown): AppProfile[] {
  if (typeof processName !== 'string') return [...profiles];
  const key = normalizeProcessName(processName);
  if (!key) return [...profiles];
  return profiles.filter((item) => item.processName !== key);
}

export function profileForProcess(profiles: readonly AppProfile[], processName: string): AppProfile | undefined {
  const key = normalizeProcessName(processName);
  if (!key) return undefined;
  return (
    profiles.find((profile) => profile.processName === key) ??
    profiles.find((profile) => key.includes(profile.processName))
  );
}

export function resolveAppContext(
  profiles: readonly AppProfile[],
  processName: string,
  globalPolishEnabled = true,
): ResolvedAppContext {
  const matched = profileForProcess(profiles, processName);
  if (matched) {
    return {
      category: matched.category,
      polishEnabled: matched.polishEnabled,
      tone: matched.tone,
    };
  }
  return {
    category: inferCategory(processName),
    polishEnabled: globalPolishEnabled,
    tone: 'default',
  };
}

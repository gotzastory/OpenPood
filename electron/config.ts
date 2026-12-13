import Store from 'electron-store';
import { safeStorage } from 'electron';
import { STORE_DIRECTORY } from './storage';
export { STORE_DIRECTORY };
import { RUNTIME } from '../src/lib/runtimeConfig';
import { OPENROUTER_MODELS, PROVIDER_DEFAULTS } from '../src/lib/transcriptionModels';

export interface AppSettings {
  apiKey: string;
  apiBaseUrl: string;
  model: string;
  hotkey: string;
  language: string;
  micDeviceId: string;
  launchAtStartup: boolean;
  playSound: boolean;
  maxDurationSec: number;
  onboardingCompleted: boolean;
  stripFillersEnabled: boolean;
  thaiMaiYamokEnabled: boolean;
  allowQuestionMark: boolean;
  aiPolishEnabled: boolean;
  polishCustomRules: string;
  chatModel: string;
  rawDictateHotkey: string;
  translateHotkey: string;
  translateTargetLang: string;
  saveHistory: boolean;
}

// On disk, apiKey is kept as a base64-encoded blob encrypted via Electron's
// safeStorage (DPAPI on Windows) instead of plaintext — everywhere else in
// the app still deals with the plain AppSettings shape.
type StoredSettings = Omit<AppSettings, 'apiKey'> & { apiKeyEncrypted: string };

const defaults: StoredSettings = {
  apiKeyEncrypted: '',
  // Recommended stack: OpenRouter + MAI-Transcribe 2.5 (STT) +
  // Gemini 2.5 Flash Lite (polish / translate).
  apiBaseUrl: PROVIDER_DEFAULTS.openrouter.baseUrl,
  model: OPENROUTER_MODELS[0].id,
  hotkey: 'Control+Space',
  language: '',
  micDeviceId: '',
  launchAtStartup: false,
  playSound: true,
  maxDurationSec: 120,
  onboardingCompleted: false,
  stripFillersEnabled: true,
  thaiMaiYamokEnabled: true,
  allowQuestionMark: true,
  aiPolishEnabled: false,
  polishCustomRules: '',
  chatModel: PROVIDER_DEFAULTS.openrouter.chatModel,
  rawDictateHotkey: '',
  translateHotkey: 'Control+Alt+T',
  translateTargetLang: 'en',
  saveHistory: true,
};

// Shape sent to the renderer over `settings:get` — the plaintext key never
// crosses the IPC boundary; pages only learn whether one is saved.
export type RendererSettings = Omit<AppSettings, 'apiKey'> & {
  apiKey: '';
  hasApiKey: boolean;
};

const rawStore = new Store<StoredSettings>({ defaults, cwd: STORE_DIRECTORY });
let cachedStored = rawStore.store;

function persistSettings(next: StoredSettings): void {
  try { rawStore.store = next; }
  catch { throw new Error('บันทึกการตั้งค่าไม่สำเร็จ กรุณาตรวจสอบพื้นที่และสิทธิ์เขียนไฟล์'); }
  cachedStored = next;
}

// Runtime allowlist for `settings:set` — IPC payloads come from the renderer
// and must not be able to write arbitrary keys (incl. dotted paths) into the
// store. apiKey is handled separately via encryption.
const WRITABLE_KEYS = new Set<string>(
  Object.keys(defaults).filter((k) => k !== 'apiKeyEncrypted'),
);

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
}

// Reject plain-http remote endpoints: the Bearer token/API key is attached to
// every request, so a non-TLS base URL leaks it in cleartext (and doubles as
// an SSRF vector). http:// stays allowed for loopback so local Whisper /
// LM Studio / Ollama-style servers keep working.
export function validateApiBaseUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'API Base URL ไม่ใช่ URL ที่ถูกต้อง';
  }
  if (url.protocol === 'https:') return null;
  if (url.protocol === 'http:' && isLoopbackHost(url.hostname)) return null;
  return 'API Base URL ต้องเป็น https:// (อนุญาต http:// เฉพาะ localhost)';
}

function encryptApiKey(apiKey: string): string {
  if (!apiKey) return '';
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('ระบบเข้ารหัส API key ยังไม่พร้อม จึงไม่บันทึก key — กรุณาลองใหม่');
  }
  try { return safeStorage.encryptString(apiKey).toString('base64'); }
  catch { throw new Error('เข้ารหัส API key ไม่สำเร็จ จึงไม่บันทึก key — กรุณาลองใหม่'); }
}

function decryptApiKey(stored: string): string {
  if (!stored) return '';
  if (!safeStorage.isEncryptionAvailable()) return '';
  try {
    return safeStorage.decryptString(Buffer.from(stored, 'base64'));
  } catch {
    // Blob is corrupted or from another machine/OS user — treat as unset
    // rather than crash the app.
    return '';
  }
}

// Migrate installs that still have a plaintext `apiKey` field from before
// encryption was added.
function migrateLegacyApiKey(): void {
  const legacyApiKey = (cachedStored as StoredSettings & { apiKey?: string }).apiKey;
  // safeStorage is only usable after app readiness. Never create plaintext fallback.
  if (!legacyApiKey || !safeStorage.isEncryptionAvailable()) return;
  const next = { ...cachedStored } as StoredSettings & { apiKey?: string };
  if (!next.apiKeyEncrypted) next.apiKeyEncrypted = encryptApiKey(legacyApiKey);
  delete next.apiKey;
  persistSettings(next);
}

export function sanitizePolishCustomRules(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

export function getSettings(): AppSettings {
  migrateLegacyApiKey();
  const { apiKeyEncrypted, ...rest } = cachedStored;
  const duration = rest.maxDurationSec;
  return { ...rest, maxDurationSec: Number.isFinite(duration) && duration > 0
    ? Math.min(duration, RUNTIME.maxRecordingSec) : defaults.maxDurationSec,
    thaiMaiYamokEnabled: rest.thaiMaiYamokEnabled !== false,
    allowQuestionMark: rest.allowQuestionMark !== false,
    polishCustomRules: typeof rest.polishCustomRules === 'string' ? rest.polishCustomRules : '',
    rawDictateHotkey: typeof rest.rawDictateHotkey === 'string' ? rest.rawDictateHotkey : '',
    saveHistory: rest.saveHistory !== false,
    apiKey: decryptApiKey(apiKeyEncrypted) };
}

export function getRendererSettings(): RendererSettings {
  const { apiKey, ...rest } = getSettings();
  return { ...rest, apiKey: '', hasApiKey: apiKey.length > 0 };
}

export function setSettings(partial: Partial<AppSettings>): AppSettings {
  const next = { ...cachedStored } as StoredSettings & { apiKey?: string };
  const { apiKey, ...rest } = partial;
  for (const [key, value] of Object.entries(rest)) {
    if (!WRITABLE_KEYS.has(key)) continue;
    // Value must match the default's primitive type — rejects objects, dotted
    // paths and type confusion from a compromised renderer.
    if (typeof value !== typeof (defaults as Record<string, unknown>)[key]) continue;
    if (key === 'apiBaseUrl') {
      const error = validateApiBaseUrl(value as string);
      if (error) throw new Error(error);
    }
    if (key === 'maxDurationSec' && (!Number.isFinite(value) || (value as number) < 1 || (value as number) > RUNTIME.maxRecordingSec)) {
      throw new Error(`เวลาอัดเสียงต้องอยู่ระหว่าง 1–${RUNTIME.maxRecordingSec} วินาที`);
    }
    if (key === 'polishCustomRules') {
      const cleaned = sanitizePolishCustomRules(value as string);
      if (Array.from(cleaned).length > 1000) {
        throw new Error('กฎพิเศษ AI Polish ต้องไม่เกิน 1,000 ตัวอักษร');
      }
      Object.assign(next, { polishCustomRules: cleaned });
      continue;
    }
    if (key === 'rawDictateHotkey') {
      const trimmed = (value as string).trim();
      if (trimmed.length > 64) {
        throw new Error('ปุ่มลัดยาวเกินขีดจำกัด');
      }
      Object.assign(next, { rawDictateHotkey: trimmed });
      continue;
    }
    if (typeof value === 'string' && value.length > 2048) throw new Error('ค่าการตั้งค่ายาวเกินขีดจำกัด');
    // Cast is safe: key membership and value type are checked above.
    Object.assign(next, { [key]: value });
  }
  if (typeof apiKey === 'string') {
    if (apiKey.length > 4096) throw new Error('API key ยาวเกินขีดจำกัด');
    next.apiKeyEncrypted = encryptApiKey(apiKey);
    delete next.apiKey;
  }
  // Validate/encrypt everything first, then perform one atomic store write.
  persistSettings(next);
  return getSettings();
}

export function getSetting<K extends keyof AppSettings>(key: K): AppSettings[K] {
  return getSettings()[key];
}

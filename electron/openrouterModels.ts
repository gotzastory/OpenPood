import Store from 'electron-store';
import type { AppSettings } from './config';
import { STORE_DIRECTORY, validateApiBaseUrl } from './config';
import { chatComplete } from './llm';
import {
  bindOpenRouterCatalogPersistence,
  clearCachedOpenRouterCatalog,
  getCachedOpenRouterCatalog,
  setCachedOpenRouterCatalog,
  type OpenRouterCatalog,
  type OpenRouterModelItem,
} from './openrouterCatalogCache';
import { isOpenRouterProvider, OPENROUTER_API_BASE } from './openrouterUsage';
import { providerJson, providerJsonWithLimit, ProviderRequestError } from './providerRequest';
import { isOpenRouterMultimodalAudioModel, probeTranscription } from './transcribe';
import { isElevenLabsProvider } from '../src/lib/elevenlabs';
import { RUNTIME } from '../src/lib/runtimeConfig';

export {
  clearCachedOpenRouterCatalog,
  getCachedOpenRouterCatalog,
  setCachedOpenRouterCatalog,
  type OpenRouterCatalog,
  type OpenRouterModelItem,
};

let catalogStore: Store<{ catalog: OpenRouterCatalog | null }> | null | undefined;
function getCatalogStore(): Store<{ catalog: OpenRouterCatalog | null }> | null {
  if (catalogStore !== undefined) return catalogStore;
  if (!STORE_DIRECTORY) {
    catalogStore = null;
    return null;
  }
  try {
    catalogStore = new Store<{ catalog: OpenRouterCatalog | null }>({
      name: 'openrouter-catalog',
      cwd: STORE_DIRECTORY,
      defaults: { catalog: null },
    });
  } catch {
    catalogStore = null;
  }
  return catalogStore;
}

bindOpenRouterCatalogPersistence({
  read: () => getCatalogStore()?.store?.catalog ?? null,
  write: (catalog) => {
    const store = getCatalogStore();
    if (store) store.store = { catalog };
  },
});

const MAX_MODELS_CATALOG_BYTES = 4 * 1024 * 1024;

export interface CloudTestRequest {
  apiKey?: string;
  apiBaseUrl?: string;
  model?: string;
  chatModel?: string;
  language?: string;
  testStt?: boolean;
  testChat?: boolean;
}

export interface CloudTestResult {
  ok: boolean;
  summary: string;
  sttOk?: boolean;
  sttDetail?: string;
  chatOk?: boolean;
  chatDetail?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function hasModality(arch: Record<string, unknown> | null, key: string, target: string): boolean {
  const arr = arch?.[key];
  return Array.isArray(arr) && arr.some((item) => item === target);
}

function parseModelItem(entry: unknown): OpenRouterModelItem | null {
  const obj = asRecord(entry);
  if (!obj || typeof obj.id !== 'string') return null;
  const id = obj.id.trim();
  if (!id) return null;
  const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
  return { id, name: rawName || id };
}

function isRouterAlias(id: string): boolean {
  const lower = id.toLowerCase();
  return lower.startsWith('~') || lower === 'openrouter/auto' || lower.startsWith('openrouter/auto-');
}

export function parseOpenRouterCatalog(sttJson: unknown, allJson: unknown): OpenRouterCatalog {
  const sttData = asRecord(sttJson)?.data;
  const sttModels: OpenRouterModelItem[] = [];
  const sttIds = new Set<string>();
  const sttPromptSupport: Record<string, boolean> = {};

  if (Array.isArray(sttData)) {
    for (const entry of sttData) {
      const item = parseModelItem(entry);
      if (!item) continue;
      const lowerId = item.id.toLowerCase();
      if (sttIds.has(lowerId)) continue;
      sttIds.add(lowerId);
      sttModels.push(item);

      const supportedParams = asRecord(entry)?.supported_parameters;
      if (Array.isArray(supportedParams) && supportedParams.length > 0) {
        sttPromptSupport[lowerId] = supportedParams.some((param) => param === 'prompt');
      }
    }
  }

  const multimodalAudioModels: OpenRouterModelItem[] = [];
  const chatModels: OpenRouterModelItem[] = [];
  const allData = asRecord(allJson)?.data;
  if (Array.isArray(allData)) {
    for (const entry of allData) {
      const item = parseModelItem(entry);
      if (!item) continue;
      if (item.id.endsWith(':batch') || isRouterAlias(item.id)) continue;
      const arch = asRecord(asRecord(entry)?.architecture);
      if (!hasModality(arch, 'output_modalities', 'text')) continue;
      if (
        hasModality(arch, 'input_modalities', 'audio')
        && !sttIds.has(item.id.toLowerCase())
      ) {
        multimodalAudioModels.push({ ...item });
      }
      chatModels.push(item);
    }
  }

  return {
    sttModels,
    multimodalAudioModels,
    chatModels,
    ...(Object.keys(sttPromptSupport).length > 0 ? { sttPromptSupport } : {}),
  };
}

export async function fetchOpenRouterCatalog(signal?: AbortSignal): Promise<OpenRouterCatalog> {
  const init = { headers: { Accept: 'application/json' } };
  const label = 'OpenRouter Models API';
  const [sttRes, allRes] = await Promise.allSettled([
    providerJsonWithLimit(
      `${OPENROUTER_API_BASE}/models?output_modalities=transcription`,
      init,
      label,
      RUNTIME.chatTimeoutMs,
      signal,
      MAX_MODELS_CATALOG_BYTES,
    ),
    providerJsonWithLimit(
      `${OPENROUTER_API_BASE}/models`,
      init,
      label,
      RUNTIME.chatTimeoutMs,
      signal,
      MAX_MODELS_CATALOG_BYTES,
    ),
  ]);

  const cached = getCachedOpenRouterCatalog();
  let catalog: OpenRouterCatalog | null = null;
  if (sttRes.status === 'fulfilled' && allRes.status === 'fulfilled') {
    catalog = parseOpenRouterCatalog(sttRes.value, allRes.value);
  } else if (sttRes.status === 'fulfilled') {
    const fresh = parseOpenRouterCatalog(sttRes.value, null);
    const sttIds = new Set(fresh.sttModels.map((item) => item.id.toLowerCase()));
    catalog = {
      ...fresh,
      multimodalAudioModels: (cached?.multimodalAudioModels ?? []).filter(
        (item) => !sttIds.has(item.id.toLowerCase()),
      ),
      chatModels: cached?.chatModels ?? [],
    };
  } else if (allRes.status === 'fulfilled') {
    const fresh = parseOpenRouterCatalog(null, allRes.value);
    const sttModels = cached?.sttModels ?? [];
    const sttIds = new Set(sttModels.map((item) => item.id.toLowerCase()));
    catalog = {
      sttModels,
      multimodalAudioModels: fresh.multimodalAudioModels.filter(
        (item) => !sttIds.has(item.id.toLowerCase()),
      ),
      chatModels: fresh.chatModels,
      ...(cached?.sttPromptSupport && Object.keys(cached.sttPromptSupport).length > 0
        ? { sttPromptSupport: cached.sttPromptSupport }
        : {}),
    };
  }

  if (catalog) {
    const withTimestamp: OpenRouterCatalog = { ...catalog, fetchedAt: Date.now() };
    setCachedOpenRouterCatalog(withTimestamp);
    return withTimestamp;
  }

  if (cached) {
    return { ...cached, cached: true };
  }

  const err = sttRes.status === 'rejected' ? sttRes.reason : undefined;
  throw new Error(err instanceof Error ? err.message : 'ดึงรายการโมเดลจาก OpenRouter ไม่สำเร็จ');
}

/** Generates a valid 0.5-second 16kHz mono 16-bit PCM WAV buffer for live STT probing. */
export function buildSilentWav16kMono(): Buffer {
  const sampleRate = 16_000;
  const numSamples = sampleRate / 2; // 0.5s
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buf.writeUInt16LE(2, 32); // block align
  buf.writeUInt16LE(16, 34); // bits per sample
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  return buf;
}

function sanitizeApiKey(raw: string): string {
  return raw.replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, '');
}

export async function testCloudConnection(
  settings: AppSettings,
  testStt = true,
  testChat = false,
  signal?: AbortSignal,
): Promise<CloudTestResult> {
  const baseUrlError = validateApiBaseUrl(settings.apiBaseUrl.trim());
  if (baseUrlError) {
    return { ok: false, summary: baseUrlError };
  }

  const apiKey = sanitizeApiKey(settings.apiKey);
  if (!apiKey) {
    return { ok: false, summary: 'ยังไม่ได้ใส่ API Key — กรุณากรอก API Key ก่อนทดสอบ' };
  }

  const cleanSettings: AppSettings = {
    ...settings,
    apiKey,
    apiBaseUrl: settings.apiBaseUrl.trim(),
    model: settings.model.trim(),
    chatModel: settings.chatModel.trim(),
  };

  // For OpenRouter, verify key validity first so bad keys report cleanly.
  if (isOpenRouterProvider(cleanSettings)) {
    try {
      await providerJson(
        `${OPENROUTER_API_BASE}/key`,
        {
          headers: {
            Authorization: `Bearer ${cleanSettings.apiKey}`,
            Accept: 'application/json',
          },
        },
        'OpenRouter Key API',
        RUNTIME.chatTimeoutMs,
        signal,
      );
    } catch (err) {
      const msg = err instanceof ProviderRequestError ? err.message : 'ตรวจสอบ API Key ไม่สำเร็จ';
      return { ok: false, summary: `ตรวจสอบ API Key ไม่ผ่าน: ${msg}` };
    }
  }

  let sttOk: boolean | undefined;
  let sttDetail: string | undefined;
  if (testStt) {
    if (!cleanSettings.model) {
      sttOk = false;
      sttDetail = 'ยังไม่ได้เลือกหรือระบุ STT Model';
    } else {
      try {
        await probeTranscription(buildSilentWav16kMono(), 'audio/wav', cleanSettings, signal);
        const route = isOpenRouterProvider(cleanSettings) && isOpenRouterMultimodalAudioModel(cleanSettings.model)
          ? 'Multimodal Chat (/chat/completions)'
          : isOpenRouterProvider(cleanSettings)
            ? 'Dedicated STT (/audio/transcriptions)'
            : 'STT API';
        sttOk = true;
        sttDetail = `โมเดล ${cleanSettings.model} พร้อมใช้งาน (${route})`;
      } catch (err) {
        sttOk = false;
        sttDetail = err instanceof Error ? err.message : 'ทดสอบ STT ไม่สำเร็จ';
      }
    }
  }

  let chatOk: boolean | undefined;
  let chatDetail: string | undefined;
  if (testChat && !isElevenLabsProvider(cleanSettings)) {
    if (!cleanSettings.chatModel) {
      chatOk = false;
      chatDetail = 'ยังไม่ได้เลือกหรือระบุ Chat Model';
    } else {
      try {
        await chatComplete(cleanSettings, 'Reply with OK only.', 'ping', signal);
        chatOk = true;
        chatDetail = `Chat model ${cleanSettings.chatModel} พร้อมใช้งาน`;
      } catch (err) {
        chatOk = false;
        chatDetail = err instanceof Error ? err.message : 'ทดสอบ Chat model ไม่สำเร็จ';
      }
    }
  }

  const allOk = (sttOk ?? true) && (chatOk ?? true);
  let summary: string;
  if (allOk) {
    if (sttDetail && chatDetail) summary = `เชื่อมต่อสำเร็จ · ${sttDetail} · ${chatDetail}`;
    else if (sttDetail) summary = `เชื่อมต่อสำเร็จ · ${sttDetail}`;
    else if (chatDetail) summary = `เชื่อมต่อสำเร็จ · ${chatDetail}`;
    else summary = 'ตรวจสอบ API Key สำเร็จ';
  } else {
    const errs: string[] = [];
    if (sttOk === false && sttDetail) errs.push(`STT: ${sttDetail}`);
    if (chatOk === false && chatDetail) errs.push(`Chat: ${chatDetail}`);
    summary = errs.join(' · ');
  }

  return {
    ok: allOk,
    summary,
    ...(sttOk !== undefined ? { sttOk } : {}),
    ...(sttDetail !== undefined ? { sttDetail } : {}),
    ...(chatOk !== undefined ? { chatOk } : {}),
    ...(chatDetail !== undefined ? { chatDetail } : {}),
  };
}

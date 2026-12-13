import type { AppSettings } from './config';
import { validateApiBaseUrl } from './config';
import { chatComplete } from './llm';
import { isOpenRouterProvider, OPENROUTER_API_BASE } from './openrouterUsage';
import { providerJson, providerJsonWithLimit, ProviderRequestError } from './providerRequest';
import { isOpenRouterMultimodalAudioModel, probeTranscription } from './transcribe';
import { isElevenLabsProvider } from '../src/lib/elevenlabs';
import { RUNTIME } from '../src/lib/runtimeConfig';

const MAX_MODELS_CATALOG_BYTES = 4 * 1024 * 1024;

export interface OpenRouterModelItem {
  id: string;
  name: string;
}

export interface OpenRouterCatalog {
  sttModels: OpenRouterModelItem[];
  multimodalAudioModels: OpenRouterModelItem[];
  chatModels: OpenRouterModelItem[];
}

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

export function parseOpenRouterCatalog(sttJson: unknown, allJson: unknown): OpenRouterCatalog {
  const sttData = asRecord(sttJson)?.data;
  const sttModels: OpenRouterModelItem[] = Array.isArray(sttData)
    ? sttData.map(parseModelItem).filter((item): item is OpenRouterModelItem => item !== null)
    : [];

  const multimodalAudioModels: OpenRouterModelItem[] = [];
  const chatModels: OpenRouterModelItem[] = [];
  const allData = asRecord(allJson)?.data;
  if (Array.isArray(allData)) {
    for (const entry of allData) {
      const item = parseModelItem(entry);
      if (!item) continue;
      const arch = asRecord(asRecord(entry)?.architecture);
      if (!hasModality(arch, 'output_modalities', 'text')) continue;
      if (
        hasModality(arch, 'input_modalities', 'audio')
        && !item.id.endsWith(':batch')
        && isOpenRouterMultimodalAudioModel(item.id)
      ) {
        multimodalAudioModels.push({ ...item });
      }
      if (!item.id.endsWith(':batch')) {
        chatModels.push(item);
      }
    }
  }

  return { sttModels, multimodalAudioModels, chatModels };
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

  if (sttRes.status === 'fulfilled' && allRes.status === 'fulfilled') {
    return parseOpenRouterCatalog(sttRes.value, allRes.value);
  }
  if (sttRes.status === 'fulfilled') {
    return parseOpenRouterCatalog(sttRes.value, null);
  }
  if (allRes.status === 'fulfilled') {
    return parseOpenRouterCatalog(null, allRes.value);
  }
  const err = sttRes.reason;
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

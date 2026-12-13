import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildSilentWav16kMono,
  clearCachedOpenRouterCatalog,
  fetchOpenRouterCatalog,
  getCachedOpenRouterCatalog,
  parseOpenRouterCatalog,
  setCachedOpenRouterCatalog,
  testCloudConnection,
} from './openrouterModels';
import { OPENROUTER_API_BASE } from './openrouterUsage';
import { ELEVENLABS_API_BASE } from '../src/lib/elevenlabs';
import type { AppSettings } from './config';

vi.mock('electron', () => ({
  app: { getPath: () => 'C:/tmp', setName: vi.fn(), setPath: vi.fn() },
  safeStorage: { isEncryptionAvailable: () => false },
}));
vi.mock('./storage', () => ({ STORE_DIRECTORY: 'C:/tmp/openpood-test' }));
vi.mock('electron-store', () => ({
  default: class {
    store: Record<string, unknown>;
    constructor(opts: { defaults: Record<string, unknown> }) {
      this.store = { ...opts.defaults };
    }
  },
}));

const baseSettings: AppSettings = {
  apiKey: 'sk-or-v1-test',
  apiBaseUrl: OPENROUTER_API_BASE,
  model: 'microsoft/mai-transcribe-2.5',
  language: '',
  hotkey: 'Control+Space',
  micDeviceId: '',
  launchAtStartup: false,
  playSound: false,
  maxDurationSec: 120,
  onboardingCompleted: true,
  stripFillersEnabled: true,
  thaiMaiYamokEnabled: true,
  allowQuestionMark: true,
  aiPolishEnabled: false,
  polishCustomRules: '',
  chatModel: 'google/gemini-2.5-flash-lite',
  rawDictateHotkey: '',
  translateHotkey: 'Control+Alt+T',
  translateTargetLang: 'en',
  saveHistory: true,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => {
  clearCachedOpenRouterCatalog();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('buildSilentWav16kMono', () => {
  it('generates a valid 0.5s 16kHz mono PCM16 WAV buffer', () => {
    const wav = buildSilentWav16kMono();
    expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(wav.subarray(36, 40).toString('ascii')).toBe('data');
    expect(wav.byteLength).toBe(44 + 16_000);
    expect(wav.readUInt32LE(24)).toBe(16_000);
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt16LE(34)).toBe(16);
  });
});

describe('parseOpenRouterCatalog and fetchOpenRouterCatalog', () => {
  it('classifies dedicated STT, any metadata-marked multimodal audio model, and chat models while skipping :batch and router aliases', () => {
    const stt = {
      data: [
        {
          id: 'microsoft/mai-transcribe-2.5',
          name: 'Microsoft AI: MAI-Transcribe 2.5',
          supported_parameters: ['language', 'temperature'],
        },
        {
          id: 'cohere/transcribe-2',
          name: 'Cohere: Transcribe 2',
          supported_parameters: ['language', 'prompt'],
        },
      ],
    };
    const all = {
      data: [
        {
          id: 'google/gemini-2.5-flash-lite',
          name: 'Google: Gemini 2.5 Flash Lite',
          architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
        },
        {
          id: 'xiaomi/mimo-v2.6-flash',
          name: 'Xiaomi: MiMo v2.6 Flash',
          architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
        },
        {
          id: 'thinkingmachines/inkling',
          name: 'Thinking Machines: Inkling',
          architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
        },
        {
          id: 'google/gemini-4-neon:batch',
          name: 'Google: Gemini 4 Neon (batch)',
          architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
        },
        {
          id: 'openrouter/auto',
          name: 'OpenRouter Auto',
          architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
        },
        {
          id: 'deepseek/deepseek-v3.2',
          name: 'DeepSeek: V3.2',
          architecture: { input_modalities: ['text'], output_modalities: ['text'] },
        },
      ],
    };

    const catalog = parseOpenRouterCatalog(stt, all);
    expect(catalog.sttModels).toHaveLength(2);
    expect(catalog.sttPromptSupport).toEqual({
      'microsoft/mai-transcribe-2.5': false,
      'cohere/transcribe-2': true,
    });
    expect(catalog.multimodalAudioModels.map((item) => item.id)).toEqual([
      'google/gemini-2.5-flash-lite',
      'xiaomi/mimo-v2.6-flash',
      'thinkingmachines/inkling',
    ]);
    expect(catalog.chatModels.map((item) => item.id)).toEqual([
      'google/gemini-2.5-flash-lite',
      'xiaomi/mimo-v2.6-flash',
      'thinkingmachines/inkling',
      'deepseek/deepseek-v3.2',
    ]);
  });

  it('fetches both endpoints in parallel, persists local cache, and falls back to cache when offline', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url.includes('output_modalities=transcription')) {
        return Promise.resolve(json({ data: [{ id: 'microsoft/mai-transcribe-2.5', name: 'MAI 2.5' }] }));
      }
      return Promise.resolve(json({
        data: [
          {
            id: 'thinkingmachines/inkling',
            name: 'Inkling',
            architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
          },
        ],
      }));
    }));

    const live = await fetchOpenRouterCatalog();
    expect(live.cached).toBeUndefined();
    expect(live.sttModels).toEqual([{ id: 'microsoft/mai-transcribe-2.5', name: 'MAI 2.5' }]);
    expect(live.multimodalAudioModels).toEqual([{ id: 'thinkingmachines/inkling', name: 'Inkling' }]);
    expect(getCachedOpenRouterCatalog()?.multimodalAudioModels).toEqual([
      { id: 'thinkingmachines/inkling', name: 'Inkling' },
    ]);

    // Subsequent offline failure returns the locally cached catalog with cached=true.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const fallback = await fetchOpenRouterCatalog();
    expect(fallback.cached).toBe(true);
    expect(fallback.multimodalAudioModels).toEqual([{ id: 'thinkingmachines/inkling', name: 'Inkling' }]);
  });

  it('throws when offline and no cached catalog exists', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    await expect(fetchOpenRouterCatalog()).rejects.toThrow();
  });

  it('tolerates a partial failure when one endpoint succeeds', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url.includes('output_modalities=transcription')) {
        return Promise.resolve(json({ data: [{ id: 'microsoft/mai-transcribe-2.5', name: 'MAI 2.5' }] }));
      }
      return Promise.resolve(json({ error: { message: 'temporary error' } }, 503));
    }));

    const catalog = await fetchOpenRouterCatalog();
    expect(catalog.sttModels).toEqual([{ id: 'microsoft/mai-transcribe-2.5', name: 'MAI 2.5' }]);
    expect(catalog.chatModels).toEqual([]);
  });

  it('preserves cached multimodal/chat entries when /models fails but transcription endpoint succeeds', async () => {
    setCachedOpenRouterCatalog({
      sttModels: [{ id: 'old/stt-1', name: 'Old STT' }],
      multimodalAudioModels: [
        { id: 'xiaomi/mimo-v2.6-flash', name: 'MiMo v2.6 Flash' },
        { id: 'microsoft/mai-transcribe-2.5', name: 'Duplicate STT' },
      ],
      chatModels: [
        { id: 'xiaomi/mimo-v2.6-flash', name: 'MiMo v2.6 Flash' },
        { id: 'deepseek/deepseek-v3.2', name: 'DeepSeek V3.2' },
      ],
      sttPromptSupport: { 'old/stt-1': true },
      fetchedAt: 1000,
    });

    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url.includes('output_modalities=transcription')) {
        return Promise.resolve(json({
          data: [
            {
              id: 'microsoft/mai-transcribe-2.5',
              name: 'MAI 2.5',
              supported_parameters: ['language'],
            },
          ],
        }));
      }
      return Promise.resolve(json({ error: { message: 'temporary error' } }, 503));
    }));

    const catalog = await fetchOpenRouterCatalog();
    expect(catalog.cached).toBeUndefined();
    expect(catalog.sttModels).toEqual([{ id: 'microsoft/mai-transcribe-2.5', name: 'MAI 2.5' }]);
    expect(catalog.sttPromptSupport).toEqual({ 'microsoft/mai-transcribe-2.5': false });
    expect(catalog.multimodalAudioModels).toEqual([
      { id: 'xiaomi/mimo-v2.6-flash', name: 'MiMo v2.6 Flash' },
    ]);
    expect(catalog.chatModels).toEqual([
      { id: 'xiaomi/mimo-v2.6-flash', name: 'MiMo v2.6 Flash' },
      { id: 'deepseek/deepseek-v3.2', name: 'DeepSeek V3.2' },
    ]);
    expect(getCachedOpenRouterCatalog()?.chatModels).toEqual(catalog.chatModels);
  });

  it('preserves cached STT entries and prompt metadata when transcription endpoint fails but /models succeeds', async () => {
    setCachedOpenRouterCatalog({
      sttModels: [{ id: 'microsoft/mai-transcribe-2.5', name: 'MAI 2.5' }],
      multimodalAudioModels: [{ id: 'old/audio-1', name: 'Old Audio' }],
      chatModels: [{ id: 'old/chat-1', name: 'Old Chat' }],
      sttPromptSupport: { 'microsoft/mai-transcribe-2.5': false },
      fetchedAt: 1000,
    });

    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url.includes('output_modalities=transcription')) {
        return Promise.resolve(json({ error: { message: 'stt endpoint down' } }, 503));
      }
      return Promise.resolve(json({
        data: [
          {
            id: 'microsoft/mai-transcribe-2.5',
            name: 'MAI 2.5',
            architecture: { input_modalities: ['audio'], output_modalities: ['text'] },
          },
          {
            id: 'thinkingmachines/inkling',
            name: 'Inkling',
            architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
          },
          {
            id: 'deepseek/deepseek-v3.2',
            name: 'DeepSeek V3.2',
            architecture: { input_modalities: ['text'], output_modalities: ['text'] },
          },
        ],
      }));
    }));

    const catalog = await fetchOpenRouterCatalog();
    expect(catalog.cached).toBeUndefined();
    expect(catalog.sttModels).toEqual([{ id: 'microsoft/mai-transcribe-2.5', name: 'MAI 2.5' }]);
    expect(catalog.sttPromptSupport).toEqual({ 'microsoft/mai-transcribe-2.5': false });
    expect(catalog.multimodalAudioModels).toEqual([
      { id: 'thinkingmachines/inkling', name: 'Inkling' },
    ]);
    expect(catalog.chatModels.map((item) => item.id)).toEqual([
      'microsoft/mai-transcribe-2.5',
      'thinkingmachines/inkling',
      'deepseek/deepseek-v3.2',
    ]);
    expect(getCachedOpenRouterCatalog()?.sttModels).toEqual(catalog.sttModels);
    expect(getCachedOpenRouterCatalog()?.sttPromptSupport).toEqual({
      'microsoft/mai-transcribe-2.5': false,
    });
  });
});

describe('testCloudConnection', () => {
  it('validates URL and empty API key before making network requests', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const badUrl = await testCloudConnection({ ...baseSettings, apiBaseUrl: 'http://evil.example/v1' });
    expect(badUrl.ok).toBe(false);
    expect(badUrl.summary).toContain('https://');

    const emptyKey = await testCloudConnection({ ...baseSettings, apiKey: '  \n\t ' });
    expect(emptyKey.ok).toBe(false);
    expect(emptyKey.summary).toContain('ยังไม่ได้ใส่ API Key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('verifies OpenRouter /key, probes STT, and tests chat model when requested', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url.endsWith('/key')) return Promise.resolve(json({ data: { usage: 1 } }));
      if (url.endsWith('/audio/transcriptions')) return Promise.resolve(json({ text: '' }));
      if (url.endsWith('/chat/completions')) {
        return Promise.resolve(json({ choices: [{ message: { content: 'OK' } }] }));
      }
      return Promise.resolve(json({}, 404));
    }));

    const res = await testCloudConnection(baseSettings, true, true);
    expect(res.ok).toBe(true);
    expect(res.sttOk).toBe(true);
    expect(res.chatOk).toBe(true);
    expect(res.summary).toContain('Dedicated STT (/audio/transcriptions)');
    expect(res.summary).toContain('google/gemini-2.5-flash-lite');
  });

  it('reports Multimodal Chat route for OpenRouter multimodal audio models', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url.endsWith('/key')) return Promise.resolve(json({ data: { usage: 1 } }));
      if (url.endsWith('/chat/completions')) {
        return Promise.resolve(json({ choices: [{ message: { content: '' } }] }));
      }
      return Promise.resolve(json({}, 404));
    }));

    const res = await testCloudConnection(
      { ...baseSettings, model: 'google/gemini-2.5-flash-lite' },
      true,
      false,
    );
    expect(res.ok).toBe(true);
    expect(res.summary).toContain('Multimodal Chat (/chat/completions)');
  });

  it('handles ElevenLabs silent WAV empty transcript cleanly and skips chat test', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(json({ text: '' })));
    vi.stubGlobal('fetch', fetchMock);

    const res = await testCloudConnection(
      { ...baseSettings, apiBaseUrl: ELEVENLABS_API_BASE, model: 'scribe_v2', chatModel: '' },
      true,
      true,
    );
    expect(res.ok).toBe(true);
    expect(res.sttOk).toBe(true);
    expect(res.chatOk).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('stops cleanly when OpenRouter /key fails without echoing plaintext API key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ error: { message: 'Invalid credentials' } }, 401)));

    const res = await testCloudConnection({ ...baseSettings, apiKey: 'sk-secret-do-not-leak' }, true, true);
    expect(res.ok).toBe(false);
    expect(res.summary).toContain('ตรวจสอบ API Key ไม่ผ่าน');
    expect(JSON.stringify(res)).not.toContain('sk-secret-do-not-leak');
  });
});

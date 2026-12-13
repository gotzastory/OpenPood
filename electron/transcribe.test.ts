import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearCachedOpenRouterCatalog,
  setCachedOpenRouterCatalog,
} from './openrouterCatalogCache';
import {
  buildSttMultipartPlan,
  isOpenRouterMultimodalAudioModel,
  probeTranscription,
  stripSpecialTokens,
  supportsWhisperPrompt,
  transcribeAudio,
} from './transcribe';
import { OPENROUTER_API_BASE } from './openrouterUsage';
import type { AppSettings } from './config';

const settings: AppSettings = {
  apiKey: 'test-key', apiBaseUrl: 'https://openrouter.test/api/v1', model: 'fish-audio/transcribe-2-pro:free',
  language: 'en', hotkey: 'Control+Space', micDeviceId: '', launchAtStartup: false,
  playSound: false, maxDurationSec: 120, onboardingCompleted: true,
  stripFillersEnabled: false, thaiMaiYamokEnabled: true, allowQuestionMark: true,
  aiPolishEnabled: false, polishCustomRules: '', chatModel: 'test-chat',
  rawDictateHotkey: '', translateHotkey: 'Control+Alt+T', translateTargetLang: 'en', saveHistory: true,
};
beforeEach(() => { clearCachedOpenRouterCatalog(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('stripSpecialTokens (Issue #17)', () => {
  it.each([
    ['<|speaker:0|> Hello, this is OpenPood.', 'Hello, this is OpenPood.'],
    ['<|speaker:0|>Hello', 'Hello'],
    ['<|speaker:0|> Hi there.\n<|speaker:1|> Hello back.', 'Hi there.\nHello back.'],
    ['Hello <|speaker:1|> world', 'Hello world'],
    ['<|en|><|transcribe|><|0.00|> text <|2.50|>', 'text'],
    ['<|speaker:0|> สวัสดี ครับ', 'สวัสดี ครับ'],
    ['<|speaker:0|>', ''],
  ])('strips %j', (input, expected) => {
    expect(stripSpecialTokens(input)).toBe(expected);
  });

  it.each([
    'plain text stays the same',
    'a < b and c > d',
    'x <| not closed',
    'use || or | pipes',
    '<b>html-like</b> stays',
    '  raw spacing  kept  ',
  ])('leaves %j untouched', (input) => {
    expect(stripSpecialTokens(input)).toBe(input);
  });
});

describe('transcribeAudio removes provider special tokens', () => {
  it('returns text without <|speaker:N|> tags from the API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ text: '<|speaker:0|> Hello, this is OpenPood.' }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }),
    ));
    await expect(transcribeAudio(Buffer.from('audio'), 'audio/webm', settings)).resolves.toBe('Hello, this is OpenPood.');
  });

  it('treats a tags-only transcript as empty speech', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ text: '<|speaker:0|>' }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }),
    ));
    await expect(transcribeAudio(Buffer.from('audio'), 'audio/webm', settings)).rejects.toThrow('ไม่พบข้อความ');
  });
});

describe('OpenRouter STT multipart plan, multimodal input_audio, and probeTranscription', () => {
  it('omits prompt and language and strips codecs for microsoft/mai-transcribe-2.5 when language is empty', async () => {
    const maiSettings: AppSettings = {
      ...settings,
      apiBaseUrl: OPENROUTER_API_BASE,
      model: 'microsoft/mai-transcribe-2.5',
      language: '',
    };
    expect(isOpenRouterMultimodalAudioModel(maiSettings.model)).toBe(false);
    expect(supportsWhisperPrompt(maiSettings.apiBaseUrl, maiSettings.model)).toBe(false);

    const autoPlan = buildSttMultipartPlan(maiSettings, 'audio/webm;codecs=opus', '', 'OpenPood');
    expect(autoPlan).toEqual({ cleanMime: 'audio/webm', ext: 'webm', language: null, prompt: null });

    const thPlan = buildSttMultipartPlan(maiSettings, 'audio/wav', 'th', 'OpenPood');
    expect(thPlan).toEqual({ cleanMime: 'audio/wav', ext: 'wav', language: 'th', prompt: null });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ text: 'สวัสดี OpenPood' }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(transcribeAudio(Buffer.from('audio'), 'audio/webm;codecs=opus', maiSettings, 'OpenPood'))
      .resolves.toBe('สวัสดี OpenPood');

    expect(fetchMock).toHaveBeenCalledWith(
      `${OPENROUTER_API_BASE}/audio/transcriptions`,
      expect.objectContaining({ method: 'POST' }),
    );
    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect(form.get('model')).toBe('microsoft/mai-transcribe-2.5');
    expect(form.get('language')).toBeNull();
    expect(form.get('prompt')).toBeNull();
    const file = form.get('file') as File;
    expect(file.type).toBe('audio/webm');
    expect(file.name).toBe('audio.webm');
  });

  it('keeps prompt and default th language for OpenRouter Whisper models', () => {
    const whisperSettings: AppSettings = {
      ...settings,
      apiBaseUrl: OPENROUTER_API_BASE,
      model: 'openai/whisper-large-v3-turbo',
      language: '',
    };
    expect(isOpenRouterMultimodalAudioModel(whisperSettings.model)).toBe(false);
    expect(supportsWhisperPrompt(whisperSettings.apiBaseUrl, whisperSettings.model)).toBe(true);

    const plan = buildSttMultipartPlan(whisperSettings, 'audio/wav', '', 'OpenPood');
    expect(plan.cleanMime).toBe('audio/wav');
    expect(plan.ext).toBe('wav');
    expect(plan.language).toBe('th');
    expect(plan.prompt).toContain('OpenPood');
  });

  it('classifies OpenRouter multimodal chat audio models vs dedicated STT models', () => {
    expect(isOpenRouterMultimodalAudioModel('google/gemini-2.5-flash-lite')).toBe(true);
    expect(isOpenRouterMultimodalAudioModel('google/gemini-3.5-flash-lite')).toBe(true);
    expect(isOpenRouterMultimodalAudioModel('openai/gpt-audio-mini')).toBe(true);
    expect(isOpenRouterMultimodalAudioModel('microsoft/mai-transcribe-2.5')).toBe(false);
    expect(isOpenRouterMultimodalAudioModel('google/gemini-3.5-transcribe')).toBe(false);
    expect(isOpenRouterMultimodalAudioModel('qwen/qwen-audio-3.1-asr-flash')).toBe(false);
    expect(isOpenRouterMultimodalAudioModel('cohere/transcribe-2')).toBe(false);
  });

  it('routes OpenRouter multimodal audio models to /chat/completions with input_audio', async () => {
    const multimodalSettings: AppSettings = {
      ...settings,
      apiBaseUrl: OPENROUTER_API_BASE,
      model: 'google/gemini-2.5-flash-lite',
      language: 'th',
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: 'สวัสดีครับ' } }] }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const audio = Buffer.from('wav-bytes');
    await expect(transcribeAudio(audio, 'audio/wav', multimodalSettings, 'OpenPood')).resolves.toBe('สวัสดีครับ');

    expect(fetchMock).toHaveBeenCalledWith(
      `${OPENROUTER_API_BASE}/chat/completions`,
      expect.objectContaining({ method: 'POST' }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
      model: string;
      messages: Array<{ role: string; content: Array<{ type: string; input_audio?: { data: string; format: string } }> }>;
    };
    expect(body.model).toBe('google/gemini-2.5-flash-lite');
    expect(body.messages[0].content[1]).toEqual({
      type: 'input_audio',
      input_audio: { data: audio.toString('base64'), format: 'wav' },
    });
  });

  it('treats empty HTTP 200 transcripts as success in probeTranscription', async () => {
    const maiSettings: AppSettings = {
      ...settings,
      apiBaseUrl: OPENROUTER_API_BASE,
      model: 'microsoft/mai-transcribe-2.5',
      language: '',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ text: '' }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }),
    ));
    await expect(probeTranscription(Buffer.from('silent-wav'), 'audio/wav', maiSettings)).resolves.toBe('');

    const multimodalSettings: AppSettings = {
      ...settings,
      apiBaseUrl: OPENROUTER_API_BASE,
      model: 'openai/gpt-audio-mini',
      language: '',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: '  ' } }] }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }),
    ));
    await expect(probeTranscription(Buffer.from('silent-wav'), 'audio/wav', multimodalSettings)).resolves.toBe('');
  });

  it('routes non-prefixed multimodal models via cached OpenRouter catalog to /chat/completions', async () => {
    setCachedOpenRouterCatalog({
      sttModels: [{ id: 'microsoft/mai-transcribe-2.5', name: 'MAI 2.5' }],
      multimodalAudioModels: [
        { id: 'thinkingmachines/inkling', name: 'Inkling' },
        { id: 'xiaomi/mimo-v2.6-flash', name: 'MiMo v2.6 Flash' },
      ],
      chatModels: [],
      sttPromptSupport: {
        'custom-vendor/custom-stt': true,
        'openai/whisper-large-v3-turbo': false,
      },
    });

    expect(isOpenRouterMultimodalAudioModel('thinkingmachines/inkling')).toBe(true);
    expect(isOpenRouterMultimodalAudioModel('xiaomi/mimo-v2.6-flash')).toBe(true);
    expect(isOpenRouterMultimodalAudioModel('microsoft/mai-transcribe-2.5')).toBe(false);

    // supportsWhisperPrompt prefers cached supported_parameters over prefix heuristic.
    expect(supportsWhisperPrompt(OPENROUTER_API_BASE, 'custom-vendor/custom-stt')).toBe(true);
    expect(supportsWhisperPrompt(OPENROUTER_API_BASE, 'openai/whisper-large-v3-turbo')).toBe(false);
    const customPlan = buildSttMultipartPlan(
      { apiBaseUrl: OPENROUTER_API_BASE, model: 'custom-vendor/custom-stt' },
      'audio/wav',
      '',
      'OpenPood',
    );
    expect(customPlan.prompt).toContain('OpenPood');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: 'ทดสอบแคชโมเดล' } }] }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      transcribeAudio(
        Buffer.from('wav-bytes'),
        'audio/wav',
        { ...settings, apiBaseUrl: OPENROUTER_API_BASE, model: 'thinkingmachines/inkling', language: '' },
      ),
    ).resolves.toBe('ทดสอบแคชโมเดล');

    expect(fetchMock).toHaveBeenCalledWith(
      `${OPENROUTER_API_BASE}/chat/completions`,
      expect.objectContaining({ method: 'POST' }),
    );
  });
});

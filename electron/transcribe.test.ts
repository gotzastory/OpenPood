import { afterEach, describe, expect, it, vi } from 'vitest';
import { stripSpecialTokens, transcribeAudio } from './transcribe';
import type { AppSettings } from './config';

const settings: AppSettings = {
  apiKey: 'test-key', apiBaseUrl: 'https://openrouter.test/api/v1', model: 'fish-audio/transcribe-2-pro:free',
  language: 'en', hotkey: 'Control+Space', micDeviceId: '', launchAtStartup: false,
  playSound: false, maxDurationSec: 120, onboardingCompleted: true,
  stripFillersEnabled: false, aiPolishEnabled: false, chatModel: 'test-chat',
  translateHotkey: 'Control+Alt+T', translateTargetLang: 'en', saveHistory: true,
};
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

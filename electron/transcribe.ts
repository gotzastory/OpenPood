import type { AppSettings } from './config';
import { geminiTranscribe, isGeminiProvider } from './gemini';
import { elevenLabsTranscribe } from './elevenlabs';
import { isElevenLabsProvider } from '../src/lib/elevenlabs';
import { getCachedOpenRouterCatalog, type OpenRouterCatalog } from './openrouterCatalogCache';
import { isOpenRouterProvider } from './openrouterUsage';
import { providerJson, responseText, ProviderRequestError } from './providerRequest';
import { RUNTIME } from '../src/lib/runtimeConfig';

export class TranscriptionError extends Error {}

// Whisper's `prompt` is preceding-context bias, not an instruction. A short
// Thai+English sample steers output toward mixed TH/EN even when the API
// `language` is locked to Thai (so English loanwords are less likely to be
// force-transliterated into Thai phonetics).
const TH_EN_PROMPT_BIAS =
  'สวัสดีครับ วันนี้คุยกันเป็นภาษาไทยและภาษาอังกฤษ เช่น hello world project API';

// Non-Latin scripts that should never appear in TH+EN dictation.
// Hangul, Devanagari, Arabic, Cyrillic, Hiragana/Katakana, CJK, Lao.
const UNEXPECTED_SCRIPT =
  /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u0E80-\u0EFF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/u;

// Vietnamese (and similar) uses Latin letters with diacritics English never has.
// Whisper often mis-labels Thai speech as Vietnamese — e.g. "Chưa chị, hãy nảy…"
const VIETNAMESE_LATIN =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]/u;

// Whisper tends to insert a space between every Thai word/syllable, unlike
// normal Thai orthography which runs words together with no spaces. Collapse
// spaces that sit between two Thai characters, but keep spaces around
// non-Thai segments (English words, numbers) since Thai writing does put a
// space around embedded foreign text.
//
// Exported and called by the pipeline (electron/main.ts) AFTER stripFillers —
// the raw spacing is what stripFillers uses to bound filler tokens, so
// collapsing here before returning would reintroduce the eaten-word bug.
export function normalizeThaiSpacing(text: string): string {
  return text
    .replace(/([\u0E00-\u0E45\u0E47-\u0E7F])\s+(?=[\u0E00-\u0E7F])/gu, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

// Some STT models emit special tokens such as `<|speaker:0|>` (Fish Audio
// Transcribe 2 Pro) or Whisper-style `<|en|>` / `<|0.00|>`. They are never
// part of what the user said, so drop them (plus the space after each) before
// anything else sees the text. Raw spacing elsewhere is kept for stripFillers.
const SPECIAL_TOKEN = /<\|[^|<>\r\n]{0,64}\|>[ \t]*/g;

export function stripSpecialTokens(text: string): string {
  if (!text.includes('<|')) return text;
  return text.replace(SPECIAL_TOKEN, '').trim();
}

function looksWrongLanguage(text: string): boolean {
  const letters = text.replace(/[\s\d\p{P}\p{S}]/gu, '');
  if (letters.length < 4) return false;

  let unexpected = 0;
  let vietnamese = 0;
  for (const ch of letters) {
    if (UNEXPECTED_SCRIPT.test(ch)) unexpected++;
    if (VIETNAMESE_LATIN.test(ch)) vietnamese++;
  }

  // A couple of Vietnamese-specific letters is enough — English doesn't use ư/ơ/đ.
  if (vietnamese >= 2 || vietnamese / letters.length >= 0.08) return true;

  return unexpected >= 3 || unexpected / letters.length >= 0.2;
}

function buildPrompt(promptBias: string): string {
  const extra = promptBias.trim();
  return extra ? `${TH_EN_PROMPT_BIAS} ${extra}` : TH_EN_PROMPT_BIAS;
}

// Gemini has no Whisper-style `language`/`prompt` fields — steer via instruction text.
function buildGeminiPrompt(promptBias: string, language: string): string {
  const langHint =
    language === 'en'
      ? 'Transcribe in English only.'
      : language === 'th'
        ? 'Transcribe primarily in Thai. Keep English words the speaker says in Latin script (do not transliterate them into Thai).'
        : 'The speaker mixes Thai and English. Write Thai in Thai script and English loanwords in Latin script.';
  const terms = promptBias.trim();
  return [
    'Transcribe the speech to plain text.',
    langHint,
    'Output ONLY the transcript — no titles, timestamps, speaker labels, or commentary.',
    `Language sample / spelling bias: ${TH_EN_PROMPT_BIAS}`,
    terms ? `Preferred spellings / terms: ${terms}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export interface SttMultipartPlan {
  cleanMime: string;
  ext: 'webm' | 'wav';
  language: string | null;
  prompt: string | null;
}

/**
 * True when an OpenRouter model expects `/chat/completions` with `input_audio`
 * rather than the dedicated `/audio/transcriptions` endpoint.
 * Consults the live/cached OpenRouter catalog first so newly added multimodal
 * models route automatically without hardcoded prefix updates.
 */
export function isOpenRouterMultimodalAudioModel(
  model: string,
  catalog: OpenRouterCatalog | null = getCachedOpenRouterCatalog(),
): boolean {
  const id = model.trim().toLowerCase();
  if (!id) return false;
  if (catalog) {
    if (catalog.sttModels.some((item) => item.id.trim().toLowerCase() === id)) {
      return false;
    }
    if (catalog.multimodalAudioModels.some((item) => item.id.trim().toLowerCase() === id)) {
      return true;
    }
  }
  if (
    id.includes('transcribe')
    || id.includes('whisper')
    || id.includes('scribe')
    || id.includes('asr')
    || id.includes('-stt')
    || id.includes('stt-')
    || id.includes('parakeet')
    || id.includes('chirp')
    || id.includes('nova-')
    || id.includes('azure-llm-speech')
    || id.includes('universal-')
  ) {
    return false;
  }
  return (
    id.startsWith('google/gemini-')
    || id.startsWith('openai/gpt-audio')
    || id.startsWith('openai/gpt-6')
    || id.startsWith('mistralai/voxtral-small-24b-2507')
    || id.startsWith('qwen/qwen3.8-omni')
    || id.startsWith('meta/muse-')
    || id.startsWith('xiaomi/mimo-')
    || id.startsWith('nvidia/nemotron-3-nano-omni')
  );
}

/**
 * Whisper-compatible `prompt` biasing is rejected or unsupported by several
 * OpenRouter dedicated STT providers (e.g., Microsoft MAI-Transcribe 2.5 via Azure).
 * Prefers `supported_parameters` from the cached OpenRouter catalog when present,
 * falling back to known provider-family heuristics.
 */
export function supportsWhisperPrompt(
  apiBaseUrl: string,
  model: string,
  catalog: OpenRouterCatalog | null = getCachedOpenRouterCatalog(),
): boolean {
  if (!isOpenRouterProvider({ apiBaseUrl })) return true;
  const id = model.trim().toLowerCase();
  const cachedSupport = catalog?.sttPromptSupport?.[id];
  if (typeof cachedSupport === 'boolean') return cachedSupport;
  return (
    id.startsWith('openai/whisper')
    || id.startsWith('openai/gpt-')
    || id.startsWith('google/gemini-')
    || id.startsWith('mistralai/voxtral-')
  );
}

function cleanAudioMime(mimeType: string): string {
  const base = mimeType.split(';')[0]?.trim();
  return base || 'audio/wav';
}

function audioFormatFromMime(cleanMime: string): string {
  const lower = cleanMime.toLowerCase();
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'mp4';
  if (lower.includes('flac')) return 'flac';
  return 'wav';
}

export function buildSttMultipartPlan(
  settings: Pick<AppSettings, 'apiBaseUrl' | 'model'>,
  mimeType: string,
  requestedLanguage: string,
  promptBias: string,
): SttMultipartPlan {
  const cleanMime = cleanAudioMime(mimeType);
  const ext = cleanMime.toLowerCase().includes('webm') ? 'webm' : 'wav';
  const usePrompt = supportsWhisperPrompt(settings.apiBaseUrl, settings.model);
  const trimmedLang = requestedLanguage.trim();
  const language = trimmedLang
    ? trimmedLang
    : isOpenRouterProvider(settings) && !usePrompt
      // Let multilingual models with built-in language ID / code-switching auto-detect.
      ? null
      : 'th';
  const prompt = usePrompt ? buildPrompt(promptBias) : null;
  return { cleanMime, ext, language, prompt };
}

async function openRouterChatAudioTranscribe(
  audioBuffer: Buffer,
  mimeType: string,
  settings: AppSettings,
  promptBias: string,
  language: string,
  signal: AbortSignal | undefined,
  allowEmpty: boolean,
): Promise<string> {
  const cleanMime = cleanAudioMime(mimeType);
  const format = audioFormatFromMime(cleanMime);
  const prompt = buildGeminiPrompt(promptBias, language);
  const url = `${settings.apiBaseUrl.replace(/\/$/, '')}/chat/completions`;
  const data = await providerJson(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: settings.model,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'input_audio',
              input_audio: {
                data: audioBuffer.toString('base64'),
                format,
              },
            },
          ],
        },
      ],
      temperature: 0.1,
    }),
  }, 'OpenRouter Audio API', RUNTIME.sttTimeoutMs, signal);

  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> } | null)
    ?.choices?.[0]?.message?.content;
  if (allowEmpty && typeof content === 'string') return content.trim();
  return responseText(content, 'OpenRouter Audio API');
}

async function requestTranscription(
  audioBuffer: Buffer,
  mimeType: string,
  settings: AppSettings,
  promptBias: string,
  language: string,
  signal: AbortSignal | undefined,
  allowEmpty: boolean,
): Promise<string> {
  return stripSpecialTokens(
    await requestProviderTranscription(audioBuffer, mimeType, settings, promptBias, language, signal, allowEmpty),
  );
}

async function requestProviderTranscription(
  audioBuffer: Buffer,
  mimeType: string,
  settings: AppSettings,
  promptBias: string,
  language: string,
  signal: AbortSignal | undefined,
  allowEmpty: boolean,
): Promise<string> {
  if (isElevenLabsProvider(settings)) {
    try {
      return await elevenLabsTranscribe(audioBuffer, mimeType, settings, language || 'th', signal);
    } catch (err) {
      throw new TranscriptionError(err instanceof ProviderRequestError ? err.message : 'ElevenLabs ถอดเสียงไม่สำเร็จ');
    }
  }
  if (isGeminiProvider(settings)) {
    try {
      return await geminiTranscribe(
        audioBuffer,
        mimeType,
        settings,
        buildGeminiPrompt(promptBias, language),
        signal,
      );
    } catch (err) {
      if (allowEmpty && err instanceof ProviderRequestError && err.message.includes('ไม่พบข้อความ')) {
        return '';
      }
      throw new TranscriptionError(err instanceof ProviderRequestError ? err.message : 'Gemini ถอดเสียงไม่สำเร็จ');
    }
  }
  if (isOpenRouterProvider(settings) && isOpenRouterMultimodalAudioModel(settings.model)) {
    try {
      return await openRouterChatAudioTranscribe(
        audioBuffer,
        mimeType,
        settings,
        promptBias,
        language,
        signal,
        allowEmpty,
      );
    } catch (err) {
      throw new TranscriptionError(err instanceof ProviderRequestError ? err.message : 'OpenRouter ถอดเสียงไม่สำเร็จ');
    }
  }

  const plan = buildSttMultipartPlan(settings, mimeType, language, promptBias);
  const blob = new Blob([new Uint8Array(audioBuffer)], { type: plan.cleanMime });
  const form = new FormData();
  form.append('file', blob, `audio.${plan.ext}`);
  form.append('model', settings.model || 'openai/whisper-large-v3-turbo');
  if (plan.language !== null) form.append('language', plan.language);
  if (plan.prompt !== null) form.append('prompt', plan.prompt);

  const data = await providerJson(`${settings.apiBaseUrl.replace(/\/$/, '')}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${settings.apiKey}` },
    body: form,
  }, 'Transcription API', RUNTIME.sttTimeoutMs, signal);
  const rawText = data && typeof data === 'object' && 'text' in data ? data.text : undefined;
  if (allowEmpty && typeof rawText === 'string') return rawText.trim();
  return responseText(rawText, 'Transcription API');
}

export async function transcribeAudio(
  audioBuffer: Buffer,
  mimeType: string,
  settings: AppSettings,
  promptBias = '',
  signal?: AbortSignal,
): Promise<string> {
  if (!settings.apiKey) {
    throw new TranscriptionError('ยังไม่ได้ตั้งค่า API key ในหน้า Settings');
  }

  try {
    const language = settings.language.trim();
    let text = await requestTranscription(
      audioBuffer,
      mimeType,
      settings,
      promptBias,
      language,
      signal,
      false,
    );

    // Safety net if a provider ignores `language` or still emits VN/JP/KR.
    if (looksWrongLanguage(text) && language !== 'en') {
      console.log('[transcribe] unexpected language detected, retrying with language=th + stronger bias');
      text = await requestTranscription(
        audioBuffer,
        mimeType,
        settings,
        // Repeat the bias so it sits at the end of the prompt (stronger influence).
        `${promptBias} ${TH_EN_PROMPT_BIAS}`,
        'th',
        signal,
        false,
      );
    }

    if (!text.trim()) throw new TranscriptionError('ไม่พบข้อความจากเสียง — ลองพูดใหม่อีกครั้ง');
    return text;
  } catch (err) {
    throw new TranscriptionError(err instanceof TranscriptionError || err instanceof ProviderRequestError ? err.message : 'ถอดเสียงไม่สำเร็จ');
  }
}

/**
 * Runs a single live probe against the configured STT model using a short WAV sample.
 * An empty transcript on HTTP 200 is treated as success because the probe audio is silent.
 */
export async function probeTranscription(
  audioBuffer: Buffer,
  mimeType: string,
  settings: AppSettings,
  signal?: AbortSignal,
): Promise<string> {
  if (!settings.apiKey) {
    throw new TranscriptionError('ยังไม่ได้ตั้งค่า API key ในหน้า Settings');
  }
  try {
    return await requestTranscription(
      audioBuffer,
      mimeType,
      settings,
      '',
      settings.language.trim(),
      signal,
      true,
    );
  } catch (err) {
    throw new TranscriptionError(err instanceof TranscriptionError || err instanceof ProviderRequestError ? err.message : 'ถอดเสียงไม่สำเร็จ');
  }
}

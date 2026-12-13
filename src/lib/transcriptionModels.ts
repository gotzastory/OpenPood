import { ELEVENLABS_API_BASE, ELEVENLABS_DEFAULT_MODEL } from './elevenlabs';

/** Base URL and polish/translate chat model per built-in provider (Onboarding + Settings). */
export const PROVIDER_DEFAULTS = {
  openai: { baseUrl: "https://api.openai.com/v1", chatModel: "gpt-4o-mini" },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", chatModel: "google/gemini-2.5-flash-lite" },
  gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta", chatModel: "gemini-3.5-flash-lite" },
  elevenlabs: { baseUrl: ELEVENLABS_API_BASE, chatModel: "" },
} as const;

export const ELEVENLABS_MODELS: TranscriptionModel[] = [
  { id: ELEVENLABS_DEFAULT_MODEL, name: 'Scribe v2' },
  { id: 'scribe_v1', name: 'Scribe v1' },
];

export interface TranscriptionModel {
  id: string;
  name: string;
}

export const OPENAI_MODELS: TranscriptionModel[] = [
  { id: "whisper-1", name: "Whisper 1" },
  { id: "gpt-transcribe", name: "GPT Transcribe" },
  { id: "gpt-4o-transcribe", name: "GPT-4o Transcribe" },
  { id: "gpt-4o-mini-transcribe", name: "GPT-4o Mini Transcribe" },
  {
    id: "gpt-4o-mini-transcribe-2025-12-15",
    name: "GPT-4o Mini Transcribe (2025-12-15)",
  },
];

// Google AI Studio / Gemini multimodal models used as STT via generateContent + audio.
// First entry is the app default when switching the Settings provider to Gemini.
export const GEMINI_MODELS: TranscriptionModel[] = [
  { id: "gemini-3.5-flash", name: "Gemini 3.5 Flash (แนะนำ)" },
  { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash" },
  { id: "gemini-3.7-flash", name: "Gemini 3.7 Flash" },
  { id: "gemini-3.6-flash", name: "Gemini 3.6 Flash" },
  { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash Lite" },
  { id: "gemini-3.1-flash-lite", name: "Gemini 3.1 Flash Lite" },
  { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro" },
  { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" },
  { id: "gemini-2.5-flash-lite", name: "Gemini 2.5 Flash Lite" },
];
  
// Minimal offline/cold-start fallback defaults for OpenRouter.
// Full lists are fetched dynamically from OpenRouter's live API and cached locally.
export const OPENROUTER_MODELS: TranscriptionModel[] = [
  {
    id: "microsoft/mai-transcribe-2.5",
    name: "Microsoft — MAI-Transcribe 2.5 (แนะนำ · ไทยแม่น)",
  },
];

// Minimal offline fallback for OpenRouter Multimodal Chat models (input_audio via /chat/completions).
export const OPENROUTER_MULTIMODAL_AUDIO_MODELS: TranscriptionModel[] = [
  {
    id: PROVIDER_DEFAULTS.openrouter.chatModel,
    name: "Google — Gemini 2.5 Flash Lite (input_audio · ประหยัด)",
  },
];

// Minimal offline fallback for OpenRouter Chat LLMs (AI Polish & Translate).
export const OPENROUTER_CHAT_MODELS: TranscriptionModel[] = [
  {
    id: PROVIDER_DEFAULTS.openrouter.chatModel,
    name: "Google — Gemini 2.5 Flash Lite (แนะนำ · คุ้มสุด)",
  },
];

export interface OpenRouterCatalogLookup {
  sttModels?: readonly TranscriptionModel[];
  multimodalAudioModels?: readonly TranscriptionModel[];
}

/**
 * Mirrors backend `isOpenRouterMultimodalAudioModel` so UI route hints stay in sync.
 * Prefers live/cached OpenRouter catalog metadata; falls back to prefix heuristic only
 * when the catalog has not been fetched yet or the user entered an unlisted custom ID.
 */
export function isOpenRouterMultimodalAudioModel(
  modelId: string,
  catalog?: OpenRouterCatalogLookup | null,
): boolean {
  const id = modelId.trim().toLowerCase();
  if (!id) return false;
  if (catalog) {
    if (catalog.sttModels?.some((item) => item.id.trim().toLowerCase() === id)) {
      return false;
    }
    if (catalog.multimodalAudioModels?.some((item) => item.id.trim().toLowerCase() === id)) {
      return true;
    }
  }
  if (
    id.includes("transcribe") ||
    id.includes("whisper") ||
    id.includes("scribe") ||
    id.includes("asr") ||
    id.includes("-stt") ||
    id.includes("stt-") ||
    id.includes("parakeet") ||
    id.includes("chirp") ||
    id.includes("nova-") ||
    id.includes("azure-llm-speech") ||
    id.includes("universal-")
  ) {
    return false;
  }
  return (
    id.startsWith("google/gemini-") ||
    id.startsWith("openai/gpt-audio") ||
    id.startsWith("openai/gpt-6") ||
    id.startsWith("mistralai/voxtral-small-24b-2507") ||
    id.startsWith("qwen/qwen3.8-omni") ||
    id.startsWith("meta/muse-") ||
    id.startsWith("xiaomi/mimo-") ||
    id.startsWith("nvidia/nemotron-3-nano-omni")
  );
}

/** Merges curated presets with live OpenRouter models while preserving preset order & labels. */
export function mergeModelOptions(
  presets: TranscriptionModel[],
  live: TranscriptionModel[] | undefined,
): TranscriptionModel[] {
  const seen = new Set<string>();
  const merged: TranscriptionModel[] = [];
  for (const item of presets) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  if (live) {
    for (const item of live) {
      if (item.id && !seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
  }
  return merged;
}

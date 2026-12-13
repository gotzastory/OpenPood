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

// OpenRouter Dedicated STT models (/api/v1/audio/transcriptions).
// Re-checked against OpenRouter's /api/v1/models?output_modalities=transcription on 2026-12-13.
// First entry is the app default when switching the Settings provider to OpenRouter.
export const OPENROUTER_MODELS: TranscriptionModel[] = [
  {
    id: "microsoft/mai-transcribe-2.5",
    name: "Microsoft — MAI-Transcribe 2.5 (แนะนำ · ไทยแม่น)",
  },
  {
    id: "qwen/qwen-audio-3.1-asr-flash",
    name: "Qwen — Qwen-Audio 3.1 ASR Flash (ประหยัด)",
  },
  {
    id: "qwen/qwen-audio-3.1-asr-flash-filetrans",
    name: "Qwen — Qwen-Audio 3.1 ASR Flash Filetrans",
  },
  { id: "cohere/transcribe-2", name: "Cohere — Transcribe 2" },
  { id: "cohere/transcribe-2-nano", name: "Cohere — Transcribe 2 Nano" },
  { id: "elevenlabs/scribe-v2", name: "ElevenLabs — Scribe v2" },
  {
    id: "elevenlabs/scribe-v2-medical",
    name: "ElevenLabs — Scribe v2 Medical",
  },
  {
    id: "google/gemini-3.5-transcribe",
    name: "Google — Gemini 3.5 Transcribe",
  },
  {
    id: "openai/whisper-large-v3-turbo",
    name: "OpenAI — Whisper Large V3 Turbo",
  },
  { id: "openai/whisper-large-v3", name: "OpenAI — Whisper Large V3" },
  { id: "openai/whisper-1", name: "OpenAI — Whisper 1" },
  {
    id: "openai/gpt-4o-mini-transcribe",
    name: "OpenAI — GPT-4o Mini Transcribe",
  },
  { id: "openai/gpt-4o-transcribe", name: "OpenAI — GPT-4o Transcribe" },
  { id: "openai/gpt-transcribe", name: "OpenAI — GPT Transcribe" },
  {
    id: "fish-audio/transcribe-2-pro:free",
    name: "Fish Audio — Transcribe 2 Pro (free)",
  },
  {
    id: "fish-audio/transcribe-1-pro",
    name: "Fish Audio — Transcribe 1 Pro",
  },
  { id: "fish-audio/transcribe-1", name: "Fish Audio — Transcribe 1" },
  {
    id: "assemblyai/universal-3-6-pro",
    name: "AssemblyAI — Universal 3.6 Pro",
  },
  {
    id: "assemblyai/universal-3-5-pro",
    name: "AssemblyAI — Universal 3.5 Pro",
  },
  {
    id: "meta/muse-voice-transcribe-1.0",
    name: "Meta — Muse Voice Transcribe 1.0",
  },
  { id: "deepgram/nova-3", name: "Deepgram — Nova-3" },
  { id: "google/chirp-3", name: "Google — Chirp 3" },
  {
    id: "mistralai/voxtral-small-transcribe-3-0",
    name: "Mistral — Voxtral Small Transcribe 3",
  },
  {
    id: "mistralai/voxtral-small-transcribe-3-0:batch",
    name: "Mistral — Voxtral Small Transcribe 3 (batch)",
  },
  {
    id: "mistralai/voxtral-mini-transcribe-3-0",
    name: "Mistral — Voxtral Mini Transcribe 3",
  },
  {
    id: "mistralai/voxtral-mini-transcribe-3-0:batch",
    name: "Mistral — Voxtral Mini Transcribe 3 (batch)",
  },
  {
    id: "mistralai/voxtral-mini-transcribe",
    name: "Mistral — Voxtral Mini Transcribe",
  },
  {
    id: "mistralai/voxtral-small-24b-2507-stt",
    name: "Mistral — Voxtral Small 24B 2507 STT",
  },
  {
    id: "mistralai/voxtral-mini-3b-2507",
    name: "Mistral — Voxtral Mini 3B 2507",
  },
  { id: "moondream/parakeet-ultra", name: "Moondream — Parakeet Ultra" },
  { id: "nvidia/parakeet-tdt-0.6b-v3", name: "NVIDIA — Parakeet TDT 0.6B v3" },
  {
    id: "nvidia/nemotron-3.5-transcribe",
    name: "NVIDIA — Nemotron 3.5 Transcribe",
  },
  {
    id: "nvidia/nemotron-3.5-asr-streaming-multilingual-0.6b",
    name: "NVIDIA — Nemotron 3.5 ASR Streaming Multilingual 0.6B",
  },
  { id: "qwen/qwen3-asr-1.7b", name: "Qwen — Qwen3 ASR 1.7B" },
  { id: "qwen/qwen3-asr-0.6b", name: "Qwen — Qwen3 ASR 0.6B" },
  { id: "microsoft/mai-transcribe-2", name: "Microsoft — MAI-Transcribe 2" },
  { id: "microsoft/mai-transcribe-1.5", name: "Microsoft — MAI-Transcribe 1.5" },
  { id: "microsoft/azure-llm-speech", name: "Microsoft — Azure LLM Speech" },
  { id: "x-ai/grok-stt-2.0", name: "xAI — Grok STT 2.0" },
];

// OpenRouter Multimodal Chat models that accept input_audio via /api/v1/chat/completions.
export const OPENROUTER_MULTIMODAL_AUDIO_MODELS: TranscriptionModel[] = [
  {
    id: "google/gemini-2.5-flash-lite",
    name: "Google — Gemini 2.5 Flash Lite (input_audio · ประหยัด)",
  },
  {
    id: "google/gemini-3.5-flash-lite",
    name: "Google — Gemini 3.5 Flash Lite (input_audio)",
  },
  {
    id: "google/gemini-3-flash-preview",
    name: "Google — Gemini 3 Flash Preview (input_audio)",
  },
  {
    id: "google/gemini-4-hydrogen",
    name: "Google — Gemini 4 Hydrogen (input_audio)",
  },
  {
    id: "google/gemini-4-neon",
    name: "Google — Gemini 4 Neon (input_audio)",
  },
  {
    id: "openai/gpt-audio-mini",
    name: "OpenAI — GPT Audio Mini (input_audio)",
  },
  {
    id: "openai/gpt-audio",
    name: "OpenAI — GPT Audio (input_audio)",
  },
];

// Recommended OpenRouter Chat LLMs for AI Polish & Translate (/api/v1/chat/completions).
export const OPENROUTER_CHAT_MODELS: TranscriptionModel[] = [
  {
    id: "google/gemini-2.5-flash-lite",
    name: "Google — Gemini 2.5 Flash Lite (แนะนำ · คุ้มสุด)",
  },
  {
    id: "qwen/qwen3.5-flash-02-23",
    name: "Qwen — Qwen3.5 Flash (ถูกและเร็ว)",
  },
  {
    id: "openai/gpt-5-nano",
    name: "OpenAI — GPT-5 Nano (Latency ต่ำ)",
  },
  {
    id: "openai/gpt-4o-mini",
    name: "OpenAI — GPT-4o Mini (เสถียร)",
  },
  {
    id: "google/gemini-3.5-flash-lite",
    name: "Google — Gemini 3.5 Flash Lite",
  },
  {
    id: "deepseek/deepseek-v3.2",
    name: "DeepSeek — DeepSeek V3.2 (แปลไทย-อังกฤษดี)",
  },
  {
    id: "openai/gpt-5-mini",
    name: "OpenAI — GPT-5 Mini (แม่นยำสูง)",
  },
];

/** Mirrors backend `isOpenRouterMultimodalAudioModel` so UI badges stay in sync. */
export function isOpenRouterMultimodalAudioModel(modelId: string): boolean {
  const id = modelId.trim().toLowerCase();
  if (!id) return false;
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

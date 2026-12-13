import { isElevenLabsProvider } from "./elevenlabs";
import type { AppSettings, HistoryEntry } from "../types";

/** Rows shown in the Home "recent transcripts" card (Figma: 4 rows). */
export const HOME_RECENT_LIMIT = 4;

const PROVIDER_NAMES: [baseUrl: string, name: string][] = [
  ["https://api.openai.com/v1", "OpenAI"],
  ["https://openrouter.ai/api/v1", "OpenRouter"],
  ["https://generativelanguage.googleapis.com/v1beta", "Gemini"],
];

/** Provider name for the Home hero, from the saved base URL. */
export function providerName(apiBaseUrl: string): string {
  if (isElevenLabsProvider({ apiBaseUrl })) return "ElevenLabs";
  const normalized = apiBaseUrl.replace(/\/+$/, "");
  const match = PROVIDER_NAMES.find(([url]) => url === normalized);
  return match ? match[1] : "กำหนดเอง";
}

/** Same wording as the language select in Settings. */
export function languageName(language: string): string {
  if (language === "th") return "ไทยเท่านั้น";
  if (language === "en") return "อังกฤษเท่านั้น";
  return "ไทย + อังกฤษ";
}

export interface HomeMeta {
  provider: string;
  model: string;
  language: string;
}

export function homeMeta(settings: Pick<AppSettings, "apiBaseUrl" | "model" | "language">): HomeMeta {
  return {
    provider: providerName(settings.apiBaseUrl),
    model: settings.model || "ยังไม่ได้เลือกโมเดล",
    language: languageName(settings.language),
  };
}

/** Newest first, at most `limit` rows. */
export function recentEntries(entries: readonly HistoryEntry[], limit = HOME_RECENT_LIMIT): HistoryEntry[] {
  return [...entries].sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
}

/** "14:32" for today, "6 ธ.ค." style short date otherwise. */
export function recentTimeLabel(timestamp: number, now: number = Date.now()): string {
  const date = new Date(timestamp);
  const today = new Date(now);
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  return sameDay
    ? date.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("th-TH", { day: "numeric", month: "short" });
}

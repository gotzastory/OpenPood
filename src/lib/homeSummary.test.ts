import { describe, expect, it } from "vitest";
import {
  HOME_RECENT_LIMIT,
  homeMeta,
  languageName,
  providerName,
  recentEntries,
  recentTimeLabel,
} from "./homeSummary";
import type { HistoryEntry } from "../types";

function entry(id: string, timestamp: number): HistoryEntry {
  return { id, text: id, model: "m", timestamp, durationMs: 1000, wordCount: 1 };
}

describe("homeSummary", () => {
  it("names the provider from the saved base URL", () => {
    expect(providerName("https://openrouter.ai/api/v1")).toBe("OpenRouter");
    expect(providerName("https://openrouter.ai/api/v1/")).toBe("OpenRouter");
    expect(providerName("https://api.openai.com/v1")).toBe("OpenAI");
    expect(providerName("https://generativelanguage.googleapis.com/v1beta")).toBe("Gemini");
    expect(providerName("https://api.elevenlabs.io/v1")).toBe("ElevenLabs");
    expect(providerName("http://localhost:8000/v1")).toBe("กำหนดเอง");
  });

  it("uses the Settings wording for language", () => {
    expect(languageName("")).toBe("ไทย + อังกฤษ");
    expect(languageName("th")).toBe("ไทยเท่านั้น");
    expect(languageName("en")).toBe("อังกฤษเท่านั้น");
  });

  it("builds the hero meta row and handles an empty model", () => {
    expect(homeMeta({ apiBaseUrl: "https://openrouter.ai/api/v1", model: "openai/whisper-1", language: "" })).toEqual({
      provider: "OpenRouter",
      model: "openai/whisper-1",
      language: "ไทย + อังกฤษ",
    });
    expect(homeMeta({ apiBaseUrl: "", model: "", language: "th" }).model).toBe("ยังไม่ได้เลือกโมเดล");
  });

  it("keeps the newest entries first, capped at the Home limit", () => {
    const list = [1, 5, 3, 2, 4, 6].map((n) => entry(`e${n}`, n * 1000));
    const recent = recentEntries(list);
    expect(recent).toHaveLength(HOME_RECENT_LIMIT);
    expect(recent.map((e) => e.id)).toEqual(["e6", "e5", "e4", "e3"]);
    expect(list[0].id).toBe("e1"); // input not mutated
  });

  it("shows a time for today and a short date for older entries", () => {
    const now = new Date(2026, 11, 7, 18, 0).getTime();
    expect(recentTimeLabel(new Date(2026, 11, 7, 9, 5).getTime(), now)).toMatch(/09:05/);
    expect(recentTimeLabel(new Date(2026, 11, 6, 9, 5).getTime(), now)).not.toMatch(/09:05/);
  });
});

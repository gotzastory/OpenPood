import { describe, expect, it } from "vitest";
import { filterHistory, pageWindow } from "./historyFilter";
import type { HistoryEntry } from "../types";

const entry = (id: string, text: string, model = "openai/whisper-large-v3-turbo"): HistoryEntry => ({
  id, text, model, timestamp: 0, durationMs: 1000, wordCount: 1,
});

const entries = [
  entry("a", "พรุ่งนี้ประชุมสิบโมงครับ"),
  entry("b", "Please review the pull request", "google/gemini-3.5-transcribe"),
  entry("c", "ช่วยเขียน prompt ให้หน่อย"),
];

describe("filterHistory", () => {
  it("keeps every entry for an empty or blank query", () => {
    expect(filterHistory(entries, "").map((e) => e.id)).toEqual(["a", "b", "c"]);
    expect(filterHistory(entries, "   ").map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("matches text and model name, ignoring case", () => {
    expect(filterHistory(entries, "REVIEW").map((e) => e.id)).toEqual(["b"]);
    expect(filterHistory(entries, "gemini").map((e) => e.id)).toEqual(["b"]);
    expect(filterHistory(entries, "ประชุม").map((e) => e.id)).toEqual(["a"]);
  });

  it("needs every term to match", () => {
    expect(filterHistory(entries, "prompt whisper").map((e) => e.id)).toEqual(["c"]);
    expect(filterHistory(entries, "prompt gemini")).toEqual([]);
  });
});

describe("pageWindow", () => {
  it("always has one page, even with no items", () => {
    expect(pageWindow(0, 3, 30)).toEqual({ pageCount: 1, currentPage: 0, start: 0, end: 0 });
  });

  it("clamps the page into range and slices the last page short", () => {
    expect(pageWindow(65, 9, 30)).toEqual({ pageCount: 3, currentPage: 2, start: 60, end: 65 });
    expect(pageWindow(65, -1, 30)).toEqual({ pageCount: 3, currentPage: 0, start: 0, end: 30 });
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HistoryEntryCard, pickQuickFixText } from "../components/HistoryEntryCard";
import type { HistoryEntry } from "../types";
import { canClearHistory, deleteConfirmDescription } from "./history";

const sampleEntry: HistoryEntry = {
  id: "entry-1",
  text: "สวัสดีครับวันนี้สบายดีไหม",
  model: "microsoft/mai-transcribe-2.5",
  timestamp: Date.UTC(2026, 11, 13, 8, 30),
  durationMs: 3200,
  wordCount: 5,
};

describe("HistoryPage helpers", () => {
  it("enables clear action when history file is unreadable even if entries are empty", () => {
    expect(canClearHistory(null, false)).toBe(false);
    expect(canClearHistory([], false)).toBe(false);
    expect(canClearHistory([], true)).toBe(true);
    expect(canClearHistory(null, true)).toBe(true);
    expect(canClearHistory([sampleEntry], false)).toBe(true);
  });

  it("formats single-entry delete confirmation text with truncation and empty fallback", () => {
    expect(deleteConfirmDescription("สวัสดีครับ")).toContain("“สวัสดีครับ”");
    const longText = "ก".repeat(120);
    const desc = deleteConfirmDescription(longText);
    expect(desc).toContain(`${"ก".repeat(80)}…`);
    expect(deleteConfirmDescription("   ")).toBe("รายการนี้จะถูกลบออกจากประวัติ และกู้คืนไม่ได้");
  });

  it("renders copy, quick-fix, and single-entry delete actions on HistoryEntryCard", () => {
    const html = renderToStaticMarkup(
      createElement(HistoryEntryCard, {
        entry: sampleEntry,
        dayLabel: "วันนี้",
        copied: false,
        onCopy: vi.fn(),
        onDelete: vi.fn(),
        onQuickFix: vi.fn(),
      }),
    );
    expect(html).toContain("แก้คำนี้ / เพิ่มคำศัพท์");
    expect(html).toContain('aria-label="คัดลอกข้อความ"');
    expect(html).toContain('aria-label="ลบรายการนี้"');
    expect(html).toContain("5 คำ");
  });

  it("picks highlighted substring for quick-fix when inside entry text, otherwise falls back to full text", () => {
    expect(pickQuickFixText("เดี๋ยวพรุ่งนี้เราจะเดโมตัว โอเพ่นพูด เวอร์ชันใหม่", "โอเพ่นพูด")).toBe(
      "โอเพ่นพูด",
    );
    expect(pickQuickFixText("เดี๋ยวพรุ่งนี้เราจะเดโมตัว โอเพ่นพูด เวอร์ชันใหม่", "คำอื่น")).toBe(
      "เดี๋ยวพรุ่งนี้เราจะเดโมตัว โอเพ่นพูด เวอร์ชันใหม่",
    );
    expect(pickQuickFixText("  โอเพ่นพูด  ", "")).toBe("โอเพ่นพูด");
  });
});

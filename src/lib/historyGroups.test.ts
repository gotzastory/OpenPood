import { describe, expect, it } from "vitest";
import { dayLabel, groupByDay } from "./historyGroups";
import type { HistoryEntry } from "../types";

const now = new Date(2026, 11, 7, 18, 0).getTime();
const at = (d: number, h: number) => new Date(2026, 11, d, h, 0).getTime();
const entry = (id: string, timestamp: number): HistoryEntry => ({
  id, text: id, model: "m", timestamp, durationMs: 1000, wordCount: 1,
});

describe("historyGroups", () => {
  it("labels today, yesterday and older days", () => {
    expect(dayLabel(at(7, 9), now)).toBe("วันนี้");
    expect(dayLabel(at(6, 23), now)).toBe("เมื่อวาน");
    expect(dayLabel(at(1, 9), now)).not.toMatch(/วันนี้|เมื่อวาน/);
  });

  it("treats the first of the month correctly for yesterday", () => {
    const first = new Date(2026, 11, 1, 8).getTime();
    expect(dayLabel(new Date(2026, 10, 30, 22).getTime(), first)).toBe("เมื่อวาน");
  });

  it("groups consecutive entries by day and keeps their order", () => {
    const groups = groupByDay([entry("a", at(7, 12)), entry("b", at(7, 9)), entry("c", at(6, 20)), entry("d", at(5, 8))], now);
    expect(groups).toHaveLength(3);
    expect(groups[0].label).toBe("วันนี้");
    expect(groups[1].label).toBe("เมื่อวาน");
    expect(groups.map((g) => g.entries.map((e) => e.id))).toEqual([["a", "b"], ["c"], ["d"]]);
  });

  it("returns no groups for no entries", () => {
    expect(groupByDay([], now)).toEqual([]);
  });
});

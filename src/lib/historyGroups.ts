import type { HistoryEntry } from "../types";

export interface HistoryDayGroup {
  key: string;
  label: string;
  entries: HistoryEntry[];
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** "วันนี้", "เมื่อวาน", or a Thai date for older days. */
export function dayLabel(timestamp: number, now: number = Date.now()): string {
  const date = new Date(timestamp);
  const today = new Date(now);
  if (dayKey(date) === dayKey(today)) return "วันนี้";
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return "เมื่อวาน";
  return date.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
}

/** Split an already-ordered page of entries into consecutive day groups (order kept). */
export function groupByDay(entries: readonly HistoryEntry[], now: number = Date.now()): HistoryDayGroup[] {
  const groups: HistoryDayGroup[] = [];
  for (const entry of entries) {
    const key = dayKey(new Date(entry.timestamp));
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.entries.push(entry);
    else groups.push({ key, label: dayLabel(entry.timestamp, now), entries: [entry] });
  }
  return groups;
}

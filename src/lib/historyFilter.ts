import type { HistoryEntry } from "../types";

/**
 * History search (Figma Desktop 02 · History, search row).
 * Every whitespace-separated term must appear in the text or the model name,
 * ignoring case. An empty query keeps all entries in their order.
 */
export function filterHistory(entries: readonly HistoryEntry[], query: string): HistoryEntry[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...entries];
  return entries.filter((entry) => {
    const haystack = `${entry.text}\n${entry.model ?? ""}`.toLocaleLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export interface PageWindow {
  pageCount: number;
  /** Zero-based page, clamped into range. */
  currentPage: number;
  start: number;
  end: number;
}

/** Which slice of `total` items one page shows; there is always at least one page. */
export function pageWindow(total: number, page: number, pageSize: number): PageWindow {
  const size = Math.max(1, Math.floor(pageSize));
  const pageCount = Math.max(1, Math.ceil(Math.max(0, total) / size));
  const currentPage = Math.min(Math.max(0, Math.floor(page)), pageCount - 1);
  const start = currentPage * size;
  return { pageCount, currentPage, start, end: Math.min(start + size, Math.max(0, total)) };
}

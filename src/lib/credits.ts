import type { OpenRouterUsage, UsageResult } from "../types";

// Dictation costs fractions of a cent, so small amounts keep more decimals.
export function formatCredits(value: number): string {
  return `$${value.toFixed(value < 1 ? 4 : 2)}`;
}

/** Card headline: the account balance needs /credits; otherwise this key's lifetime spend. */
export function creditHeadline(usage: OpenRouterUsage): { label: string; value: number } {
  return usage.balance !== null
    ? { label: "เครดิตคงเหลือ", value: usage.balance }
    : { label: "ใช้ทั้งหมด (key นี้)", value: usage.total };
}

/** The sidebar card is fetched at app start, then reused for this long across page switches. */
export const USAGE_CACHE_MS = 5 * 60 * 1000;

export interface CachedUsage {
  result: UsageResult | null;
  at: number;
}

export function isUsageFresh(cached: CachedUsage | null, now: number, ttl = USAGE_CACHE_MS): cached is CachedUsage {
  return cached !== null && now - cached.at >= 0 && now - cached.at < ttl;
}

import { describe, expect, it } from "vitest";
import { creditHeadline, formatCredits, isUsageFresh, USAGE_CACHE_MS } from "./credits";

const usage = { daily: 0, weekly: 0, monthly: 0, total: 3.5, keyLimitRemaining: null, balance: null };

describe("formatCredits", () => {
  it("keeps 4 decimals below one dollar and 2 above", () => {
    expect(formatCredits(0.0123)).toBe("$0.0123");
    expect(formatCredits(4.825)).toBe("$4.83");
  });
});

describe("creditHeadline", () => {
  it("shows the balance when the account endpoint answered", () => {
    expect(creditHeadline({ ...usage, balance: 7.5 })).toEqual({ label: "เครดิตคงเหลือ", value: 7.5 });
  });

  it("falls back to this key's spend, labelled as spend, when the balance is unknown", () => {
    expect(creditHeadline(usage)).toEqual({ label: "ใช้ทั้งหมด (key นี้)", value: 3.5 });
  });
});

describe("isUsageFresh", () => {
  const cached = { result: null, at: 1_000 };

  it("reuses a result younger than the cache window", () => {
    expect(isUsageFresh(cached, 1_000 + USAGE_CACHE_MS - 1)).toBe(true);
  });

  it("refetches once the window has passed, with no cache, or after a clock jump back", () => {
    expect(isUsageFresh(cached, 1_000 + USAGE_CACHE_MS)).toBe(false);
    expect(isUsageFresh(null, 1_000)).toBe(false);
    expect(isUsageFresh(cached, 500)).toBe(false);
  });
});

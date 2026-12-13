import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isSidebarCollapsed,
  readSidebarCollapsed,
  SIDEBAR_STORAGE_KEY,
  toggleSidebar,
  writeSidebarCollapsed,
} from "./sidebar";

describe("sidebar collapse", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("follows the remembered choice in a wide window", () => {
    expect(isSidebarCollapsed({ stored: false, narrow: false, narrowOpen: false })).toBe(false);
    expect(isSidebarCollapsed({ stored: true, narrow: false, narrowOpen: false })).toBe(true);
  });

  it("collapses by itself in a narrow window until the menu button opens it", () => {
    expect(isSidebarCollapsed({ stored: false, narrow: true, narrowOpen: false })).toBe(true);
    expect(isSidebarCollapsed({ stored: false, narrow: true, narrowOpen: true })).toBe(false);
  });

  it("toggles the remembered choice only in a wide window", () => {
    expect(toggleSidebar({ stored: false, narrow: false, narrowOpen: false })).toEqual({ stored: true, narrow: false, narrowOpen: false });
    expect(toggleSidebar({ stored: false, narrow: true, narrowOpen: false })).toEqual({ stored: false, narrow: true, narrowOpen: true });
  });

  it("stores the choice and survives blocked storage", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
    expect(readSidebarCollapsed()).toBe(false);
    writeSidebarCollapsed(true);
    expect(store.get(SIDEBAR_STORAGE_KEY)).toBe("1");
    expect(readSidebarCollapsed()).toBe(true);

    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    });
    expect(readSidebarCollapsed()).toBe(false);
    expect(() => writeSidebarCollapsed(true)).not.toThrow();
  });
});

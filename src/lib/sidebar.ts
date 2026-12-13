// Sidebar width state for the title-bar toggle & View → "ยุบ/ขยายแถบด้านข้าง".
// Wide windows: the command toggles a remembered choice (240px ↔ 72px rail).
// Narrow windows: the sidebar starts as a rail; the command opens it until the
// window gets wide again, without changing the remembered choice.

export const SIDEBAR_STORAGE_KEY = "openpood-sidebar-collapsed";
/** At this width and below the sidebar collapses on its own (min window is 760px). */
export const SIDEBAR_AUTO_COLLAPSE_MAX_PX = 879;
export const SIDEBAR_NARROW_QUERY = `(max-width: ${SIDEBAR_AUTO_COLLAPSE_MAX_PX}px)`;

export function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "1" : "0");
  } catch {
    // Best effort, like the theme: the choice still applies for this session.
  }
}

export function isNarrowWindow(): boolean {
  try {
    return window.matchMedia?.(SIDEBAR_NARROW_QUERY).matches ?? false;
  } catch {
    return false;
  }
}

export interface SidebarState {
  /** Remembered choice for wide windows. */
  stored: boolean;
  narrow: boolean;
  /** Opened with the menu button while the window is narrow. */
  narrowOpen: boolean;
}

export function isSidebarCollapsed({ stored, narrow, narrowOpen }: SidebarState): boolean {
  return narrow ? !narrowOpen : stored;
}

/** What the menu button does in the current state. */
export function toggleSidebar(state: SidebarState): SidebarState {
  if (state.narrow) return { ...state, narrowOpen: !state.narrowOpen };
  return { ...state, stored: !state.stored };
}

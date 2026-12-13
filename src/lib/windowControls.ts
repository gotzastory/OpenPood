import type { WindowEditAction } from "../types";

// Buttons of the custom title bar (the main window has no system frame).
// Close goes through the normal window close, which leaves the tray + widget running.

function controls() {
  if (typeof window === "undefined") return null;
  return window.typeless?.windowControls ?? null;
}

function run(
  action: (api: NonNullable<ReturnType<typeof controls>>) => Promise<unknown>,
): void {
  const api = controls();
  if (api) void action(api).catch(() => {});
}

export const windowControls = {
  minimize: () => run((api) => api.minimize()),
  toggleMaximize: () => run((api) => api.toggleMaximize()),
  close: () => run((api) => api.close()),
  isMaximized: async (): Promise<boolean> => {
    const api = controls();
    if (!api) return false;
    return api.isMaximized().catch(() => false);
  },
  edit: (action: WindowEditAction) => run((api) => api.edit(action)),
  onMaximizedChanged: (callback: (maximized: boolean) => void): (() => void) => {
    const api = controls();
    if (!api) return () => {};
    return api.onMaximizedChanged(callback);
  },
};

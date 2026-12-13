import { describe, expect, it } from "vitest";
import { buildAppMenu, moveIndex, type AppMenuContext } from "./appMenu";

const ctx: AppMenuContext = {
  sidebarCollapsed: false,
  theme: "dark",
  route: "/history",
  maximized: false,
  editable: false,
  hasSelection: false,
};

describe("buildAppMenu", () => {
  it("has the Figma top level in order", () => {
    expect(buildAppMenu(ctx).map((group) => group.label)).toEqual(["File", "Edit", "View", "Go", "Help"]);
  });

  it("marks the current page in Go", () => {
    const go = buildAppMenu(ctx).find((group) => group.id === "go")!;
    expect(go.items.filter((item) => item.current).map((item) => item.action)).toEqual(["go:/history"]);
  });

  it("labels View and File commands from the current state", () => {
    const labels = (c: AppMenuContext) =>
      buildAppMenu(c).flatMap((group) => group.items.map((item) => item.label));
    expect(labels(ctx)).toEqual(expect.arrayContaining(["ยุบแถบด้านข้าง", "ใช้ธีมสว่าง", "ขยายเต็มจอ"]));
    expect(labels({ ...ctx, sidebarCollapsed: true, theme: "light", maximized: true })).toEqual(
      expect.arrayContaining(["ขยายแถบด้านข้าง", "ใช้ธีมมืด", "คืนขนาดหน้าต่าง"]),
    );
  });

  it("disables Edit commands that cannot act", () => {
    const edit = (c: AppMenuContext) =>
      Object.fromEntries(buildAppMenu(c).find((g) => g.id === "edit")!.items.map((i) => [i.action, !!i.disabled]));
    expect(edit(ctx)).toEqual({ undo: true, redo: true, cut: true, copy: true, paste: true, selectAll: false });
    expect(edit({ ...ctx, editable: true, hasSelection: true })).toEqual({
      undo: false, redo: false, cut: false, copy: false, paste: false, selectAll: false,
    });
    // Selected page text (not in a field) can be copied but not cut.
    expect(edit({ ...ctx, hasSelection: true })).toMatchObject({ cut: true, copy: false });
  });
});

describe("moveIndex", () => {
  const items = [{}, { disabled: true }, {}, {}];

  it("wraps and skips disabled rows", () => {
    expect(moveIndex(items, 0, "next")).toBe(2);
    expect(moveIndex(items, 3, "next")).toBe(0);
    expect(moveIndex(items, 0, "prev")).toBe(3);
    expect(moveIndex(items, 2, "prev")).toBe(0);
  });

  it("finds the first and last enabled rows", () => {
    expect(moveIndex([{ disabled: true }, {}, {}], 0, "first")).toBe(1);
    expect(moveIndex([{}, {}, { disabled: true }], 0, "last")).toBe(1);
  });

  it("returns -1 when nothing can take focus", () => {
    expect(moveIndex([], 0, "next")).toBe(-1);
    expect(moveIndex([{ disabled: true }], 0, "first")).toBe(-1);
  });
});

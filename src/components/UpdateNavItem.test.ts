import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  getSidebarUpdateView,
  isActionableUpdate,
  UpdateNavItem,
} from "./UpdateNavItem";
import type { UpdateStatus } from "../lib/updateTypes";

function makeStatus(overrides: Partial<UpdateStatus> = {}): UpdateStatus {
  return {
    phase: "available",
    currentVersion: "1.1.0",
    version: "1.1.1",
    busy: false,
    ...overrides,
  };
}

describe("isActionableUpdate", () => {
  it("hides non-actionable phases (idle, checking, current, disabled, null)", () => {
    expect(isActionableUpdate(null)).toBe(false);
    expect(isActionableUpdate(makeStatus({ phase: "idle", version: undefined }))).toBe(false);
    expect(isActionableUpdate(makeStatus({ phase: "checking", version: undefined }))).toBe(false);
    expect(isActionableUpdate(makeStatus({ phase: "current", version: undefined }))).toBe(false);
    expect(isActionableUpdate(makeStatus({ phase: "disabled", version: undefined }))).toBe(false);
    expect(isActionableUpdate(makeStatus({ phase: "error", version: undefined }))).toBe(false);
  });

  it("shows actionable phases (available, downloading, downloaded, installing, error with version)", () => {
    expect(isActionableUpdate(makeStatus({ phase: "available" }))).toBe(true);
    expect(isActionableUpdate(makeStatus({ phase: "downloading", percent: 42 }))).toBe(true);
    expect(isActionableUpdate(makeStatus({ phase: "downloaded" }))).toBe(true);
    expect(isActionableUpdate(makeStatus({ phase: "installing" }))).toBe(true);
    expect(isActionableUpdate(makeStatus({ phase: "error", version: "1.1.1" }))).toBe(true);
  });
});

describe("getSidebarUpdateView", () => {
  it("returns download copy and tooltip for available updates", () => {
    const view = getSidebarUpdateView(makeStatus({ phase: "available", version: "1.1.1" }), false);
    expect(view.title).toBe("มีเวอร์ชันใหม่");
    expect(view.ver).toBe("v1.1.1");
    expect(view.buttonLabel).toBe("ดาวน์โหลดและอัปเดต");
    expect(view.actionKind).toBe("download");
    expect(view.buttonDisabled).toBe(false);
    expect(view.dotClass).toBe("status-success");
    expect(view.tooltip).toBe("มีเวอร์ชันใหม่ v1.1.1 · คลิกเพื่ออัปเดต");
  });

  it("returns progress state for downloading", () => {
    const view = getSidebarUpdateView(makeStatus({ phase: "downloading", percent: 63.6 }), false);
    expect(view.percent).toBe(64);
    expect(view.buttonLabel).toBeNull();
    expect(view.actionKind).toBeNull();
    expect(view.actionDisabled).toBe(true);
    expect(view.tooltip).toBe("กำลังดาวน์โหลด v1.1.1 (64%)");
  });

  it("returns install action for downloaded and disables while busy", () => {
    const ready = getSidebarUpdateView(makeStatus({ phase: "downloaded", busy: false }), false);
    expect(ready.buttonLabel).toBe("ติดตั้งและเปิดใหม่");
    expect(ready.actionKind).toBe("install");
    expect(ready.buttonDisabled).toBe(false);
    expect(ready.dotClass).toBe("status-success");

    const busy = getSidebarUpdateView(makeStatus({ phase: "downloaded", busy: true }), false);
    expect(busy.buttonDisabled).toBe(true);
    expect(busy.actionDisabled).toBe(true);
  });

  it("returns retry action for download error with target version", () => {
    const view = getSidebarUpdateView(makeStatus({ phase: "error", version: "1.1.1" }), false);
    expect(view.title).toBe("ดาวน์โหลดไม่สำเร็จ");
    expect(view.buttonLabel).toBe("ลองดาวน์โหลดใหม่");
    expect(view.actionKind).toBe("download");
    expect(view.dotClass).toBe("status-error");
  });
});

describe("UpdateNavItem SSR", () => {
  it("renders nothing when window.typeless is unavailable (initial null state)", () => {
    const html = renderToStaticMarkup(createElement(UpdateNavItem, { collapsed: false }));
    expect(html).toBe("");
  });
});

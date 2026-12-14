import { describe, expect, it, vi } from "vitest";
import pkg from "../../package.json";
import { parseReleaseNotes, releaseNotesFor, resolvePendingWhatsNew } from "./releaseNotes";

describe("releaseNotes", () => {
  it("parses Electron v1.1.3.md with 1 section, 3 items, and strips การติดตั้งและอัปเดต (AC-W3-2)", () => {
    const notes = releaseNotesFor("1.1.3");
    expect(notes).not.toBeNull();
    expect(notes!.sections).toHaveLength(1);
    expect(notes!.sections[0].title).toBe("แก้ไขและปรับปรุง");
    expect(notes!.sections[0].items).toHaveLength(3);
    expect(notes!.sections[0].items[0].label).toBe("AI Polish ปรับโทนภาษาชัดเจนขึ้น");
    expect(notes!.sections.some((s) => s.title.includes("การติดตั้ง"))).toBe(false);
  });

  it("handles missing versions and accepts optional v prefix (AC-W3-3)", () => {
    expect(releaseNotesFor("9.9.9")).toBeNull();
    expect(releaseNotesFor("v1.1.3")).toEqual(releaseNotesFor("1.1.3"));
  });

  it("ensures current package.json version has bundled release notes (AC-W3-4)", () => {
    const notes = releaseNotesFor(pkg.version);
    expect(notes).not.toBeNull();
    expect(notes!.sections.some((s) => s.items.length > 0)).toBe(true);
  });

  it("skips empty or header-only markdown", () => {
    expect(parseReleaseNotes("# OpenPood v1.1.3\n\n## การติดตั้ง\n- `setup.exe`\n").sections).toEqual([]);
  });

  it("acks silently when getWhatsNew returns a version without notes (AC-W3-8)", async () => {
    const ackWhatsNew = vi.fn().mockResolvedValue(undefined);
    const result = await resolvePendingWhatsNew({
      getWhatsNew: async () => ({ version: "9.9.9" }),
      ackWhatsNew,
    });
    expect(result).toBeNull();
    expect(ackWhatsNew).toHaveBeenCalledWith("9.9.9");
  });

  it("returns null without throwing when getWhatsNew rejects (AC-W3-9)", async () => {
    const ackWhatsNew = vi.fn().mockResolvedValue(undefined);
    const result = await resolvePendingWhatsNew({
      getWhatsNew: async () => {
        throw new Error("bridge error");
      },
      ackWhatsNew,
    });
    expect(result).toBeNull();
    expect(ackWhatsNew).not.toHaveBeenCalled();
  });
});

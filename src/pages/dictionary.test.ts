import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DictionaryPage } from "./dictionary";

describe("DictionaryPage", () => {
  it("renders unified progressive-disclosure UI without the legacy 2-tab split", () => {
    const html = renderToStaticMarkup(createElement(DictionaryPage));
    expect(html).toContain("เพิ่มคำศัพท์เฉพาะ หรือคำที่มักพิมพ์ผิด");
    expect(html).toContain("+ มักเพี้ยนเป็น... (ไม่บังคับ)");
    expect(html).toContain("เพิ่มคำศัพท์");
    expect(html).toContain("ทั้งหมด (0)");
    expect(html).toContain("มีกฎแก้คำ (0)");
    expect(html).toContain("คำใบ้เสียง (0)");
    expect(html).toContain("dictionary-search");
    expect(html).toContain("dictionary-filter-pill");
    expect(html).toContain('<input id="dict-input" type="text"');
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain('id="dictionary-tab-words"');
    expect(html).not.toContain('id="dictionary-tab-rules"');
  });
});

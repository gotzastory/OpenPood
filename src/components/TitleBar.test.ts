import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TitleBar } from "./TitleBar";

describe("TitleBar", () => {
  it("renders brand, window controls, and solo brand spacing without menuSlot", () => {
    const html = renderToStaticMarkup(createElement(TitleBar));
    expect(html).toContain('class="titlebar"');
    expect(html).toContain('aria-label="แถบชื่อหน้าต่าง"');
    expect(html).toContain("titlebar-brand-solo");
    expect(html).toContain("OpenPood");
    expect(html).toContain('aria-label="ย่อหน้าต่าง"');
    expect(html).toContain('aria-label="ขยายหน้าต่าง"');
    expect(html).toContain('class="titlebar-btn titlebar-ctl titlebar-close"');
  });

  it("renders optional menuSlot and sidebar toggle without solo brand spacing", () => {
    const html = renderToStaticMarkup(
      createElement(TitleBar, {
        menuSlot: createElement("button", { type: "button", className: "titlebar-btn titlebar-menu" }, "M"),
        sidebar: { collapsed: false, controls: "sidebar", onToggle: () => {} },
      }),
    );
    expect(html).not.toContain("titlebar-brand-solo");
    expect(html).toContain('aria-controls="sidebar"');
    expect(html).toContain('aria-expanded="true"');
  });
});

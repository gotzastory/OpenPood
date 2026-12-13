import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AboutDialog } from "./AboutDialog";
import { TitleBar } from "./TitleBar";

describe("TitleBar", () => {
  it("renders brand, window controls, and solo brand spacing without menu", () => {
    const html = renderToStaticMarkup(createElement(TitleBar));
    expect(html).toContain('class="titlebar"');
    expect(html).toContain('aria-label="แถบชื่อหน้าต่าง"');
    expect(html).toContain("titlebar-brand-solo");
    expect(html).toContain("OpenPood");
    expect(html).toContain('aria-label="ย่อหน้าต่าง"');
    expect(html).toContain('aria-label="ขยายหน้าต่าง"');
    expect(html).toContain('class="titlebar-btn titlebar-ctl titlebar-close"');
  });

  it("renders AppMenu button and sidebar toggle without solo brand spacing", () => {
    const html = renderToStaticMarkup(
      createElement(TitleBar, {
        menu: {
          context: { sidebarCollapsed: false, theme: "light", route: "/" },
          onAction: () => {},
        },
        sidebar: { collapsed: false, controls: "sidebar", onToggle: () => {} },
      }),
    );
    expect(html).not.toContain("titlebar-brand-solo");
    expect(html).toContain('aria-label="เมนูโปรแกรม"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-controls="sidebar"');
    expect(html).toContain('aria-expanded="true"');
  });
});

describe("AboutDialog", () => {
  it("renders dialog with OpenPood title and brand logo", () => {
    const html = renderToStaticMarkup(createElement(AboutDialog, { onClose: () => {} }));
    expect(html).toContain('aria-labelledby="about-title"');
    expect(html).toContain("OpenPood");
    expect(html).toContain("./brand/openpood-symbol.png");
    expect(html).toContain("ปิด");
  });
});

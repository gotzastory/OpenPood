import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WhatsNewDialog } from "./WhatsNewDialog";

describe("WhatsNewDialog (AC-W3-6)", () => {
  it("renders title, modal semantics, close button, inline code, and escapes HTML", () => {
    const html = renderToStaticMarkup(
      createElement(WhatsNewDialog, {
        version: "1.1.3",
        notes: {
          sections: [
            {
              title: "แก้ไขและปรับปรุง",
              items: [
                {
                  label: "ตัวอย่าง",
                  text: "ทดสอบ `Esc` และ <script>alert(1)</script>",
                },
              ],
            },
          ],
        },
        onShown: vi.fn(),
        onClose: vi.fn(),
      }),
    );

    expect(html).toContain('class="modal"');
    expect(html).toContain('aria-labelledby="whats-new-title"');
    expect(html).toContain("อัปเดตเป็น v1.1.3 แล้ว — มีอะไรใหม่");
    expect(html).toContain(">ปิด</button>");
    expect(html).toContain("<code");
    expect(html).toContain(">Esc</code>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});

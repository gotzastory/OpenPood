import { describe, expect, it } from "vitest";
import { saveErrorMessage } from "./settings";

describe("saveErrorMessage", () => {
  it("keeps a Thai validation message from the main process", () => {
    const error = new Error(
      "Error invoking remote method 'settings:set': Error: ค่าการตั้งค่ายาวเกินขีดจำกัด",
    );
    expect(saveErrorMessage(error)).toBe("ค่าการตั้งค่ายาวเกินขีดจำกัด");
  });

  it("replaces an English IPC or system error with a Thai message", () => {
    const error = new Error("Error invoking remote method 'settings:set': Error: EPERM: operation not permitted");
    expect(saveErrorMessage(error)).toBe("บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
  });

  it("falls back to the Thai message for non-Error values", () => {
    expect(saveErrorMessage("boom")).toBe("บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    expect(saveErrorMessage(undefined)).toBe("บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
  });
});

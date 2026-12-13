import { describe, expect, it } from "vitest";
import { updateSubtitle, versionLabel } from "../components/UpdatePanel";
import { isSettingsDirty, saveErrorMessage, type SettingsForm } from "./settings";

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

describe("isSettingsDirty", () => {
  const base: SettingsForm = {
    apiKey: "",
    hasApiKey: true,
    apiBaseUrl: "https://openrouter.ai/api/v1",
    model: "openai/whisper-large-v3-turbo",
    language: "",
    translateTargetLang: "en",
    stripFillersEnabled: true,
    aiPolishEnabled: false,
    chatModel: "google/gemini-3.5-flash-lite",
    micDeviceId: "",
    maxDurationSec: 120,
    playSound: true,
    launchAtStartup: false,
    saveHistory: true,
  };

  it("is clean when nothing changed or before load", () => {
    expect(isSettingsDirty(base, { ...base })).toBe(false);
    expect(isSettingsDirty(null, base)).toBe(false);
    expect(isSettingsDirty(base, null)).toBe(false);
  });

  it("is dirty after a field change or a typed API key", () => {
    expect(isSettingsDirty({ ...base, maxDurationSec: 60 }, base)).toBe(true);
    expect(isSettingsDirty({ ...base, playSound: false }, base)).toBe(true);
    expect(isSettingsDirty({ ...base, apiKey: "sk-x" }, base)).toBe(true);
    expect(isSettingsDirty({ ...base, apiKey: "   " }, base)).toBe(false);
  });
});

describe("UpdatePanel helpers", () => {
  it("formats version strings with a single leading v", () => {
    expect(versionLabel("1.0.3")).toBe("v1.0.3");
    expect(versionLabel("v1.0.3")).toBe("v1.0.3");
  });

  it("returns the matching subtitle for disabled vs active updater phases", () => {
    expect(updateSubtitle("disabled")).toContain("ตัวติดตั้ง");
    expect(updateSubtitle("idle")).toContain("6 ชั่วโมง");
    expect(updateSubtitle(undefined)).toContain("6 ชั่วโมง");
  });
});

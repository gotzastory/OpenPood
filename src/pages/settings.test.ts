import { describe, expect, it } from "vitest";
import { updateSubtitle, versionLabel } from "../components/UpdatePanel";
import {
  isSettingsDirty,
  saveErrorMessage,
  shouldShowApiBaseUrl,
  type SettingsForm,
} from "./settings";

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
    thaiMaiYamokEnabled: true,
    allowQuestionMark: true,
    aiPolishEnabled: false,
    polishCustomRules: "",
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
    expect(isSettingsDirty({ ...base, thaiMaiYamokEnabled: false }, base)).toBe(true);
    expect(isSettingsDirty({ ...base, allowQuestionMark: false }, base)).toBe(true);
    expect(isSettingsDirty({ ...base, polishCustomRules: "ห้ามแก้ชื่อ" }, base)).toBe(true);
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

describe("OpenRouter model presets and mergeModelOptions", async () => {
  const {
    OPENROUTER_MODELS,
    PROVIDER_DEFAULTS,
    isOpenRouterMultimodalAudioModel,
    mergeModelOptions,
  } = await import("../lib/transcriptionModels");

  it("defaults OpenRouter STT to microsoft/mai-transcribe-2.5 and chat to gemini-2.5-flash-lite", () => {
    expect(OPENROUTER_MODELS[0].id).toBe("microsoft/mai-transcribe-2.5");
    expect(PROVIDER_DEFAULTS.openrouter.chatModel).toBe("google/gemini-2.5-flash-lite");
    expect(isOpenRouterMultimodalAudioModel("google/gemini-2.5-flash-lite")).toBe(true);
    expect(isOpenRouterMultimodalAudioModel("microsoft/mai-transcribe-2.5")).toBe(false);
    expect(
      isOpenRouterMultimodalAudioModel("thinkingmachines/inkling", {
        sttModels: [{ id: "microsoft/mai-transcribe-2.5", name: "MAI" }],
        multimodalAudioModels: [{ id: "thinkingmachines/inkling", name: "Inkling" }],
      }),
    ).toBe(true);
  });

  it("hides API Base URL for preset providers and shows it only for custom", () => {
    expect(shouldShowApiBaseUrl("openrouter")).toBe(false);
    expect(shouldShowApiBaseUrl("openai")).toBe(false);
    expect(shouldShowApiBaseUrl("gemini")).toBe(false);
    expect(shouldShowApiBaseUrl("elevenlabs")).toBe(false);
    expect(shouldShowApiBaseUrl("custom")).toBe(true);
  });

  it("merges live OpenRouter models without duplicating presets or overriding labels", () => {
    const merged = mergeModelOptions(
      [{ id: "microsoft/mai-transcribe-2.5", name: "Preset Label" }],
      [
        { id: "microsoft/mai-transcribe-2.5", name: "Live Label" },
        { id: "new/stt-model", name: "New STT Model" },
      ],
    );
    expect(merged).toEqual([
      { id: "microsoft/mai-transcribe-2.5", name: "Preset Label" },
      { id: "new/stt-model", name: "New STT Model" },
    ]);
  });
});

import { describe, expect, it } from "vitest";
import {
  buildUnifiedDictionary,
  filterUnifiedDictionary,
  mergeUniqueWords,
  parseBulkWords,
  promptBiasNotice,
  removeDictionaryItem,
  supportsPromptBias,
  upsertCorrectionVariants,
} from "./dictionaryHelpers";
import { ELEVENLABS_API_BASE } from "./elevenlabs";
import { PROVIDER_DEFAULTS } from "./transcriptionModels";

describe("dictionaryHelpers", () => {
  it("parses comma- and newline-separated bulk words with deduplication", () => {
    expect(parseBulkWords("OpenPood, Supabase,\nVercel\r\nOpenPood ,  , TypeScript")).toEqual([
      "OpenPood",
      "Supabase",
      "Vercel",
      "TypeScript",
    ]);
    expect(parseBulkWords("   , \n ")).toEqual([]);
  });

  it("merges unique words while preserving order", () => {
    expect(mergeUniqueWords(["OpenPood", "Vercel"], ["Supabase", "OpenPood", "Next.js"])).toEqual([
      "OpenPood",
      "Vercel",
      "Supabase",
      "Next.js",
    ]);
  });

  it("groups multi-alias corrections and vocabulary hints into one unified list", () => {
    const items = buildUnifiedDictionary(
      ["OpenPood", "Vercel"],
      [
        { from: "โอเพ่นพูด", to: "OpenPood" },
        { from: "open put", to: "OpenPood" },
        { from: "ซุปเปอร์เบส", to: "Supabase" },
      ],
    );
    expect(items).toEqual([
      { word: "OpenPood", inWords: true, variants: ["โอเพ่นพูด", "open put"], spaceBetween: true },
      { word: "Supabase", inWords: false, variants: ["ซุปเปอร์เบส"], spaceBetween: true },
      { word: "Vercel", inWords: true, variants: [], spaceBetween: true },
    ]);

    expect(filterUnifiedDictionary(items, "rules", "").map((i) => i.word)).toEqual([
      "OpenPood",
      "Supabase",
    ]);
    expect(filterUnifiedDictionary(items, "hints", "").map((i) => i.word)).toEqual(["Vercel"]);
    expect(filterUnifiedDictionary(items, "all", "open put").map((i) => i.word)).toEqual([
      "OpenPood",
    ]);
  });

  it("upserts multi-alias correction rules and supports target renaming", () => {
    const initial = [
      { from: "โอเพ่นพูด", to: "OpenPood" },
      { from: "ซุปเปอร์เบส", to: "Supabase" },
    ];
    const updated = upsertCorrectionVariants(
      initial,
      "OpenPood",
      ["โอเพ่นพูด", "โอเพนพุด", "open put", "OpenPood"],
    );
    expect(updated).toEqual([
      { from: "ซุปเปอร์เบส", to: "Supabase" },
      { from: "โอเพ่นพูด", to: "OpenPood", spaceBetween: true },
      { from: "โอเพนพุด", to: "OpenPood", spaceBetween: true },
      { from: "open put", to: "OpenPood", spaceBetween: true },
    ]);

    const renamed = upsertCorrectionVariants(updated, "OpenPood App", ["open put"], "OpenPood", false);
    expect(renamed).toEqual([
      { from: "ซุปเปอร์เบส", to: "Supabase" },
      { from: "open put", to: "OpenPood App", spaceBetween: false },
    ]);
  });

  it("removes a unified item from both words and corrections", () => {
    const result = removeDictionaryItem(
      ["OpenPood", "Vercel"],
      [
        { from: "โอเพ่นพูด", to: "OpenPood" },
        { from: "open put", to: "OpenPood" },
        { from: "ซุปเปอร์เบส", to: "Supabase" },
      ],
      "OpenPood",
    );
    expect(result.words).toEqual(["Vercel"]);
    expect(result.corrections).toEqual([{ from: "ซุปเปอร์เบส", to: "Supabase" }]);
  });

  it("detects when the active provider/model ignores promptBias and produces a generic Thai notice", () => {
    const expectedNotice =
      "หมายเหตุ: โมเดลที่เลือกอยู่ไม่รองรับคำใบ้เสียง แนะนำให้ใส่ช่อง “มักเพี้ยนเป็น...” เพื่อให้ระบบแก้คำอัตโนมัติหลังถอดเสียงได้ 100%";

    // ElevenLabs does not support promptBias
    expect(
      supportsPromptBias({ apiBaseUrl: ELEVENLABS_API_BASE, model: "scribe_v2" }),
    ).toBe(false);
    expect(
      promptBiasNotice({ apiBaseUrl: ELEVENLABS_API_BASE, model: "scribe_v2" }),
    ).toBe(expectedNotice);

    // OpenRouter MAI-Transcribe 2.5 does not support promptBias
    expect(
      supportsPromptBias({
        apiBaseUrl: PROVIDER_DEFAULTS.openrouter.baseUrl,
        model: "microsoft/mai-transcribe-2.5",
      }),
    ).toBe(false);
    expect(
      promptBiasNotice({
        apiBaseUrl: PROVIDER_DEFAULTS.openrouter.baseUrl,
        model: "microsoft/mai-transcribe-2.5",
      }),
    ).toBe(expectedNotice);

    // OpenRouter live catalog sttPromptSupport overrides heuristic
    expect(
      supportsPromptBias(
        { apiBaseUrl: PROVIDER_DEFAULTS.openrouter.baseUrl, model: "cohere/transcribe-2" },
        {
          sttModels: [{ id: "cohere/transcribe-2", name: "Cohere" }],
          multimodalAudioModels: [],
          chatModels: [],
          sttPromptSupport: { "cohere/transcribe-2": true },
        },
      ),
    ).toBe(true);

    // OpenRouter Multimodal Audio, OpenAI, and Gemini support promptBias
    expect(
      promptBiasNotice({
        apiBaseUrl: PROVIDER_DEFAULTS.openrouter.baseUrl,
        model: "google/gemini-2.5-flash-lite",
      }),
    ).toBeNull();
    expect(
      promptBiasNotice({
        apiBaseUrl: PROVIDER_DEFAULTS.openai.baseUrl,
        model: "whisper-1",
      }),
    ).toBeNull();
    expect(
      promptBiasNotice({
        apiBaseUrl: PROVIDER_DEFAULTS.gemini.baseUrl,
        model: "gemini-3.5-flash",
      }),
    ).toBeNull();
  });
});

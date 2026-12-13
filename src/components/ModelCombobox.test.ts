import { describe, expect, it } from "vitest";
import { filterComboboxGroups, type ComboboxGroup } from "./ModelCombobox";

const GROUPS: ComboboxGroup[] = [
  {
    label: "Dedicated STT",
    options: [
      { id: "microsoft/mai-transcribe-2.5", name: "Microsoft — MAI-Transcribe 2.5" },
      { id: "cohere/transcribe-2", name: "Cohere — Transcribe 2" },
    ],
  },
  {
    label: "Multimodal Chat",
    options: [
      { id: "google/gemini-2.5-flash-lite", name: "Google — Gemini 2.5 Flash Lite" },
    ],
  },
];

describe("filterComboboxGroups", () => {
  it("returns all non-empty groups when query is empty or matches the exact selected id", () => {
    expect(filterComboboxGroups(GROUPS, "")).toHaveLength(2);
    expect(
      filterComboboxGroups(GROUPS, "microsoft/mai-transcribe-2.5", "microsoft/mai-transcribe-2.5"),
    ).toHaveLength(2);
  });

  it("filters by model id or display name case-insensitively and drops empty groups", () => {
    const byId = filterComboboxGroups(GROUPS, "cohere");
    expect(byId).toEqual([
      {
        label: "Dedicated STT",
        options: [{ id: "cohere/transcribe-2", name: "Cohere — Transcribe 2" }],
      },
    ]);

    const byName = filterComboboxGroups(GROUPS, "GEMINI 2.5");
    expect(byName).toEqual([
      {
        label: "Multimodal Chat",
        options: [{ id: "google/gemini-2.5-flash-lite", name: "Google — Gemini 2.5 Flash Lite" }],
      },
    ]);
  });

  it("returns an empty array when a custom model id has no preset match", () => {
    expect(filterComboboxGroups(GROUPS, "custom/my-finetuned-asr")).toEqual([]);
  });
});

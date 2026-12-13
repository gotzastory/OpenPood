import { isElevenLabsProvider } from "./elevenlabs";
import { isOpenRouterMultimodalAudioModel } from "./transcriptionModels";
import type { AppSettings, CorrectionRule, OpenRouterCatalog } from "../types";

export interface DictionaryPrefill {
  text: string;
  mode: "fix" | "word";
}

export interface UnifiedDictionaryItem {
  /** Target (correct) word shown as the primary row title. */
  word: string;
  /** True when stored in `words` as an STT prompt-bias hint. */
  inWords: boolean;
  /** Misheard `from` variants mapped to `word` in `corrections`. */
  variants: string[];
  /** Default `true`. When true, insert space if adjacent to ASCII alnum text/rule. */
  spaceBetween: boolean;
}

export type DictionaryFilter = "all" | "rules" | "hints";

/** Splits comma- or newline-separated vocabulary input into trimmed, unique terms. */
export function parseBulkWords(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,\r\n]+/)) {
    const trimmed = part.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

/** Splits comma- or newline-separated misheard variants into trimmed, unique strings. */
export function parseMisheardVariants(raw: string): string[] {
  return parseBulkWords(raw);
}

/** Appends new words to an existing list while preserving order and deduplicating. */
export function mergeUniqueWords(existing: readonly string[], incoming: readonly string[]): string[] {
  const seen = new Set(existing.map((w) => w.trim()).filter(Boolean));
  const out = [...seen];
  for (const raw of incoming) {
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

/**
 * Merges `words` (prompt hints) and `corrections` (from -> to rules) into one
 * unified list grouped by target word so multi-alias rules appear as a single row.
 */
export function buildUnifiedDictionary(
  words: readonly string[],
  corrections: readonly CorrectionRule[],
): UnifiedDictionaryItem[] {
  const byWord = new Map<string, UnifiedDictionaryItem>();

  const ensure = (target: string): UnifiedDictionaryItem => {
    let item = byWord.get(target);
    if (!item) {
      item = { word: target, inWords: false, variants: [], spaceBetween: true };
      byWord.set(target, item);
    }
    return item;
  };

  for (const rule of corrections) {
    const from = rule.from.trim();
    const to = rule.to.trim();
    if (!from || !to) continue;
    const item = ensure(to);
    if (!item.variants.includes(from)) item.variants.push(from);
    if (rule.spaceBetween === false) item.spaceBetween = false;
  }

  for (const rawWord of words) {
    const word = rawWord.trim();
    if (!word) continue;
    ensure(word).inWords = true;
  }

  return Array.from(byWord.values());
}

/** Filters unified dictionary rows by category pill and search query (matches word or any variant). */
export function filterUnifiedDictionary(
  items: readonly UnifiedDictionaryItem[],
  filter: DictionaryFilter,
  query: string,
): UnifiedDictionaryItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (filter === "rules" && item.variants.length === 0) return false;
    if (filter === "hints" && item.variants.length > 0) return false;
    if (!q) return true;
    return (
      item.word.toLowerCase().includes(q) ||
      item.variants.some((variant) => variant.toLowerCase().includes(q))
    );
  });
}

/**
 * Replaces all correction rules for `previousTargetWord ?? targetWord` with the
 * given `variants`, keeping `dictionary.json` (`CorrectionRule[]`) 100% compatible.
 */
export function upsertCorrectionVariants(
  existing: readonly CorrectionRule[],
  targetWord: string,
  variants: readonly string[],
  previousTargetWord?: string,
  spaceBetween = true,
): CorrectionRule[] {
  const nextTarget = targetWord.trim();
  const prevTarget = (previousTargetWord ?? targetWord).trim();
  if (!nextTarget) return [...existing];

  const cleanedVariants = parseMisheardVariants(variants.join(",")).filter(
    (variant) => variant !== nextTarget,
  );
  const cleanedSet = new Set(cleanedVariants);

  // Drop rules previously owned by prevTarget (or exact duplicate rules for nextTarget).
  const remaining = existing.filter((rule) => {
    const to = rule.to.trim();
    const from = rule.from.trim();
    if (to === prevTarget) return false;
    if (to === nextTarget && cleanedSet.has(from)) return false;
    return true;
  });

  const added: CorrectionRule[] = cleanedVariants.map((from) => ({
    from,
    to: nextTarget,
    spaceBetween,
  }));
  return [...remaining, ...added];
}

/** Removes a unified dictionary entry from both `words` and `corrections`. */
export function removeDictionaryItem(
  words: readonly string[],
  corrections: readonly CorrectionRule[],
  targetWord: string,
): { words: string[]; corrections: CorrectionRule[] } {
  const target = targetWord.trim();
  return {
    words: words.filter((w) => w.trim() !== target),
    corrections: corrections.filter((rule) => rule.to.trim() !== target),
  };
}

function isOpenRouterUrl(apiBaseUrl: string): boolean {
  try {
    return new URL(apiBaseUrl).hostname.toLowerCase().includes("openrouter.ai");
  } catch {
    return apiBaseUrl.toLowerCase().includes("openrouter.ai");
  }
}

/**
 * Mirrors backend `supportsWhisperPrompt` + ElevenLabs check so Dictionary can warn
 * clearly when the active STT provider/model ignores prompt-bias hints.
 */
export function supportsPromptBias(
  settings: Pick<AppSettings, "apiBaseUrl" | "model">,
  catalog?: OpenRouterCatalog | null,
): boolean {
  if (isElevenLabsProvider(settings)) return false;
  if (!isOpenRouterUrl(settings.apiBaseUrl)) return true;

  const id = settings.model.trim().toLowerCase();
  if (!id) return true;
  if (isOpenRouterMultimodalAudioModel(id, catalog)) return true;

  const cachedSupport = catalog?.sttPromptSupport?.[id];
  if (typeof cachedSupport === "boolean") return cachedSupport;

  return (
    id.startsWith("openai/whisper") ||
    id.startsWith("openai/gpt-") ||
    id.startsWith("google/gemini-") ||
    id.startsWith("mistralai/voxtral-")
  );
}

/** Returns a subtle Thai notice when the active STT provider/model does not support prompt bias. */
export function promptBiasNotice(
  settings: Pick<AppSettings, "apiBaseUrl" | "model">,
  catalog?: OpenRouterCatalog | null,
): string | null {
  if (supportsPromptBias(settings, catalog)) return null;
  return "หมายเหตุ: โมเดลที่เลือกอยู่ไม่รองรับคำใบ้เสียง แนะนำให้ใส่ช่อง “มักเพี้ยนเป็น...” เพื่อให้ระบบแก้คำอัตโนมัติหลังถอดเสียงได้ 100%";
}

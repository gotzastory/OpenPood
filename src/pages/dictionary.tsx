import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { StatusToast } from "../components/StatusToast";
import {
  buildUnifiedDictionary,
  filterUnifiedDictionary,
  mergeUniqueWords,
  parseBulkWords,
  parseMisheardVariants,
  promptBiasNotice,
  removeDictionaryItem,
  upsertCorrectionVariants,
  type DictionaryFilter,
  type DictionaryPrefill,
  type UnifiedDictionaryItem,
} from "../lib/dictionaryHelpers";
import { icons } from "../lib/icons";
import { PAGE_TITLE } from "../lib/uiClasses";
import type { AppSettings, CorrectionRule, OpenRouterCatalog } from "../types";

// User-facing messages stay in Thai; the raw error (often an English IPC
// message) only goes to the console.
const LOAD_ERROR = "โหลดคำศัพท์ไม่สำเร็จ กรุณาลองอีกครั้ง";
const SAVE_ERROR = "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง";
const RECOMMENDED_MAX_WORDS = 50;

export function DictionaryPage({
  prefill = null,
  onConsumePrefill,
}: {
  prefill?: DictionaryPrefill | null;
  onConsumePrefill?: () => void;
} = {}) {
  const [words, setWords] = useState<string[] | null>(null);
  const [corrections, setCorrections] = useState<CorrectionRule[] | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [catalog, setCatalog] = useState<OpenRouterCatalog | null>(null);

  const [wordInput, setWordInput] = useState("");
  const [showVariants, setShowVariants] = useState(false);
  const [variantsInput, setVariantsInput] = useState("");
  const [prefillSourceText, setPrefillSourceText] = useState<string | null>(null);

  const [filter, setFilter] = useState<DictionaryFilter>("all");
  const [query, setQuery] = useState("");

  const [editingWord, setEditingWord] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState("");
  const [editVariants, setEditVariants] = useState("");
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const wordInputRef = useRef<HTMLTextAreaElement>(null);
  const statusTimer = useRef<number | null>(null);

  const showStatus = (text: string) => {
    setStatus(text);
    if (statusTimer.current !== null) window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => {
      setStatus("");
      statusTimer.current = null;
    }, 2500);
  };

  useEffect(() => {
    let active = true;
    setLoadFailed(false);
    void Promise.all([
      window.typeless.listDictionary(),
      window.typeless.listCorrections(),
    ])
      .then(([nextWords, nextCorrections]) => {
        if (!active) return;
        setWords(nextWords);
        setCorrections(nextCorrections);
        setError("");
      })
      .catch((err: unknown) => {
        console.error(err);
        if (!active) return;
        setLoadFailed(true);
        setError(LOAD_ERROR);
      });

    void window.typeless
      .getSettings()
      .then((nextSettings) => {
        if (!active) return;
        setSettings(nextSettings);
        if (
          nextSettings.apiBaseUrl.toLowerCase().includes("openrouter.ai") &&
          typeof window.typeless.fetchOpenRouterModels === "function"
        ) {
          void window.typeless
            .fetchOpenRouterModels()
            .then((nextCatalog) => {
              if (active) setCatalog(nextCatalog);
            })
            .catch(() => undefined);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.mode === "fix") {
      setShowVariants(true);
      setVariantsInput(prefill.text);
      setWordInput("");
      setPrefillSourceText(prefill.text);
    } else {
      setShowVariants(false);
      setVariantsInput("");
      setWordInput(prefill.text);
      setPrefillSourceText(null);
    }
    onConsumePrefill?.();
    window.setTimeout(() => wordInputRef.current?.focus(), 0);
  }, [prefill, onConsumePrefill]);

  useEffect(() => {
    if (!prefill) {
      document.getElementById("content")?.focus({ preventScroll: true });
    }
    return () => {
      if (statusTimer.current !== null) window.clearTimeout(statusTimer.current);
    };
  }, []);

  const unifiedItems = useMemo(
    () => buildUnifiedDictionary(words ?? [], corrections ?? []),
    [words, corrections],
  );
  const rulesCount = useMemo(
    () => unifiedItems.filter((item) => item.variants.length > 0).length,
    [unifiedItems],
  );
  const hintsCount = unifiedItems.length - rulesCount;
  const visibleItems = useMemo(
    () => filterUnifiedDictionary(unifiedItems, filter, query),
    [unifiedItems, filter, query],
  );
  const parsedPrimaryWords = useMemo(() => parseBulkWords(wordInput), [wordInput]);
  const biasNotice = useMemo(
    () => (settings ? promptBiasNotice(settings, catalog) : null),
    [settings, catalog],
  );

  const retryLoad = () => {
    setError("");
    setLoadAttempt((attempt) => attempt + 1);
  };

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    if (!words || !corrections || saving) return;

    const incomingWords = parseBulkWords(wordInput);
    const incomingVariants = showVariants ? parseMisheardVariants(variantsInput) : [];

    if (incomingWords.length === 0) {
      setError("กรุณากรอกคำศัพท์ที่ต้องการเพิ่ม");
      return;
    }

    if (incomingVariants.length > 0 && incomingWords.length > 1) {
      setError("เมื่อระบุคำที่มักเพี้ยน กรุณาใส่คำที่ถูกต้องเพียง 1 คำ");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const nextWords = mergeUniqueWords(words, incomingWords);
      const wordsChanged = nextWords.length !== words.length;
      if (wordsChanged) {
        setWords(await window.typeless.setDictionary(nextWords));
      }

      if (incomingVariants.length > 0) {
        const target = incomingWords[0];
        const existingForTarget = unifiedItems.find((item) => item.word === target)?.variants ?? [];
        const mergedVariants = [...existingForTarget, ...incomingVariants];
        const nextCorrections = upsertCorrectionVariants(corrections, target, mergedVariants);
        setCorrections(await window.typeless.setCorrections(nextCorrections));
      }

      setWordInput("");
      setVariantsInput("");
      setPrefillSourceText(null);
      if (incomingVariants.length > 0) setShowVariants(false);
      showStatus(
        incomingWords.length > 1
          ? `เพิ่มคำศัพท์แล้ว ${incomingWords.length} คำ`
          : incomingVariants.length > 0
            ? `บันทึกกฎแก้คำ “${incomingWords[0]}” แล้ว`
            : `เพิ่มคำ “${incomingWords[0]}” แล้ว`,
      );
    } catch (err) {
      console.error(err);
      setError(SAVE_ERROR);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: UnifiedDictionaryItem) => {
    setEditingWord(item.word);
    setEditTarget(item.word);
    setEditVariants(item.variants.join(", "));
    setError("");
  };

  const cancelEdit = () => {
    setEditingWord(null);
    setEditTarget("");
    setEditVariants("");
  };

  const saveEdit = async (item: UnifiedDictionaryItem) => {
    if (!words || !corrections || saving) return;
    const nextTarget = editTarget.trim();
    if (!nextTarget) {
      setError("คำที่ถูกต้องห้ามเว้นว่าง");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const nextVariants = parseMisheardVariants(editVariants).filter((v) => v !== nextTarget);
      const nextCorrections = upsertCorrectionVariants(corrections, nextTarget, nextVariants, item.word);
      setCorrections(await window.typeless.setCorrections(nextCorrections));

      // Keep the word in `words` if it was already there, or if all variants were removed
      // so the entry stays visible as a vocabulary hint instead of disappearing.
      if (item.inWords || nextVariants.length === 0) {
        const withoutOld = item.word !== nextTarget ? words.filter((w) => w.trim() !== item.word) : words;
        const nextWords = mergeUniqueWords(withoutOld, [nextTarget]);
        setWords(await window.typeless.setDictionary(nextWords));
      }

      cancelEdit();
      showStatus("บันทึกการแก้ไขแล้ว");
    } catch (err) {
      console.error(err);
      setError(SAVE_ERROR);
    } finally {
      setSaving(false);
    }
  };

  const removeItem = async (item: UnifiedDictionaryItem) => {
    if (!words || !corrections || saving) return;
    setSaving(true);
    setError("");
    try {
      const next = removeDictionaryItem(words, corrections, item.word);
      if (next.words.length !== words.length) {
        setWords(await window.typeless.setDictionary(next.words));
      }
      if (next.corrections.length !== corrections.length) {
        setCorrections(await window.typeless.setCorrections(next.corrections));
      }
      if (editingWord === item.word) cancelEdit();
      showStatus(`ลบ “${item.word}” แล้ว`);
    } catch (err) {
      console.error(err);
      setError(SAVE_ERROR);
    } finally {
      setSaving(false);
    }
  };

  const wordCount = words?.length ?? 0;
  const overRecommendedWords = wordCount > RECOMMENDED_MAX_WORDS;

  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-4">
        <h1 className={PAGE_TITLE}>คำศัพท์</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-secondary">
          เพิ่มชื่อคน แบรนด์ หรือศัพท์เฉพาะ เพื่อให้ระบบรู้จักและแก้คำเพี้ยนให้อัตโนมัติ
        </p>
      </header>

      <StatusToast text={status} kind={status.includes("ไม่สำเร็จ") ? "error" : "success"} align="center" />

      {error && (
        <div role="alert" className="alert alert-error alert-soft mb-4 text-sm">
          <span>{error}</span>
          {loadFailed && (
            <button type="button" className="btn btn-sm" onClick={retryLoad}>
              <Icon svg={icons.refresh} />
              <span>ลองอีกครั้ง</span>
            </button>
          )}
        </div>
      )}

      {biasNotice && (
        <div role="status" className="alert alert-info alert-soft mb-4 text-xs sm:text-sm">
          <span>{biasNotice}</span>
        </div>
      )}

      {prefillSourceText && (
        <div role="status" className="alert alert-soft mb-4 flex flex-wrap items-center justify-between gap-2 border border-primary/25 bg-primary/5 text-xs sm:text-sm">
          <span>
            ดึงข้อความจากหน้าประวัติใส่ช่องคำที่มักเพี้ยนแล้ว — พิมพ์คำที่ถูกต้องด้านบนแล้วกดเพิ่มคำศัพท์
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-xs text-primary"
            onClick={() => {
              setWordInput(prefillSourceText);
              setVariantsInput("");
              setShowVariants(false);
              setPrefillSourceText(null);
              wordInputRef.current?.focus();
            }}
          >
            เก็บเป็นคำใบ้แทน
          </button>
        </div>
      )}

      <section className="card card-border mb-5 bg-base-100" aria-labelledby="dictionary-add-title">
        <form className="card-body gap-3 p-5" onSubmit={(event) => void handleAdd(event)}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label htmlFor="dict-input" className="label min-w-0 flex-1 flex-col items-stretch gap-1 px-0">
              <span id="dictionary-add-title" className="text-sm font-medium text-base-content">
                เพิ่มคำศัพท์เฉพาะ หรือคำที่มักพิมพ์ผิด
              </span>
              <textarea
                ref={wordInputRef}
                id="dict-input"
                rows={2}
                value={wordInput}
                onChange={(event) => {
                  setWordInput(event.target.value);
                  if (error) setError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="เช่น OpenPood, Supabase, Vercel (วางหลายคำคั่นด้วย , หรือขึ้นบรรทัดใหม่ได้)"
                className="textarea textarea-sm w-full resize-y leading-relaxed"
              />
            </label>
            <button
              type="submit"
              className="dictionary-add-button btn btn-primary btn-sm shrink-0 sm:h-10"
              disabled={!words || !corrections || saving}
            >
              <Icon svg={icons.plus} />
              <span>เพิ่มคำศัพท์</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              className="btn btn-ghost btn-xs gap-1 px-1.5 font-medium text-primary"
              aria-expanded={showVariants}
              aria-controls="dict-variants-panel"
              onClick={() => setShowVariants((open) => !open)}
            >
              <span>
                {showVariants
                  ? "− มักเพี้ยนเป็น... (ไม่บังคับ · เปิดใช้งานอยู่)"
                  : "+ มักเพี้ยนเป็น... (ไม่บังคับ)"}
              </span>
            </button>
            <span className={overRecommendedWords ? "font-medium text-warning" : "text-secondary"}>
              {parsedPrimaryWords.length > 1
                ? `พร้อมเพิ่ม ${parsedPrimaryWords.length} คำ · `
                : ""}
              แนะนำไม่เกิน ~{RECOMMENDED_MAX_WORDS} คำสำคัญ (ตอนนี้ {wordCount}/{RECOMMENDED_MAX_WORDS} คำ)
            </span>
          </div>

          {showVariants && (
            <div
              id="dict-variants-panel"
              className="rounded-box border border-dashed border-base-300 bg-base-200/40 p-3.5"
            >
              <label htmlFor="dict-variants-input" className="label flex-col items-stretch gap-1.5 px-0 pt-0">
                <span className="text-xs font-medium text-secondary">
                  ระบุคำที่ระบบมักฟังเพี้ยนได้หลายแบบในแถวเดียว (คั่นด้วย ,)
                </span>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    id="dict-variants-input"
                    type="text"
                    value={variantsInput}
                    onChange={(event) => {
                      setVariantsInput(event.target.value);
                      if (error) setError("");
                    }}
                    placeholder="เช่น โอเพ่นพูด, โอเพนพุด, open put"
                    className="input input-sm min-w-0 flex-1 bg-base-100"
                  />
                  <span className="hidden text-secondary sm:inline" aria-hidden="true">→</span>
                  <span className="badge badge-success badge-soft h-8 shrink-0 px-3 text-xs font-medium">
                    {parsedPrimaryWords[0] || "คำที่ถูกต้อง"}
                  </span>
                </div>
              </label>
            </div>
          )}
        </form>
      </section>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="กรองรายการคำศัพท์">
          {(
            [
              { key: "all", label: `ทั้งหมด (${unifiedItems.length})` },
              { key: "rules", label: `มีกฎแก้คำ (${rulesCount})` },
              { key: "hints", label: `คำใบ้เสียง (${hintsCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={filter === item.key}
              className={`btn btn-xs rounded-full px-3 ${
                filter === item.key ? "btn-neutral" : "btn-ghost border border-base-300 bg-base-100"
              }`}
              onClick={() => setFilter(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <label className="input input-sm w-full sm:w-64">
          <span className="flex text-secondary [&_svg]:h-3.5 [&_svg]:w-3.5" aria-hidden="true">
            <Icon svg={icons.search} />
          </span>
          <input
            type="search"
            className="grow"
            value={query}
            aria-label="ค้นหาคำศัพท์"
            placeholder="ค้นหาคำศัพท์..."
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>

      {words === null || corrections === null ? (
        <div className="flex items-center justify-center gap-2 rounded-box border border-base-300 bg-base-100 py-12 text-sm text-secondary" role="status">
          {loadFailed ? (
            <span>โหลดรายการไม่สำเร็จ</span>
          ) : (
            <>
              <span className="loading loading-spinner loading-sm" aria-hidden="true" />
              <span>กำลังโหลด...</span>
            </>
          )}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-box border border-base-300 bg-base-100 py-12 text-center text-sm text-secondary">
          {unifiedItems.length === 0
            ? "ยังไม่มีคำศัพท์ในคลัง — พิมพ์คำเฉพาะด้านบนเพื่อเริ่มต้น"
            : "ไม่พบคำศัพท์ที่ตรงกับเงื่อนไข"}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {visibleItems.map((item) => {
            const isEditing = editingWord === item.word;
            const hasRules = item.variants.length > 0;
            return (
              <li
                key={item.word}
                className={`rounded-xl border bg-base-100 px-4 py-3.5 transition-colors ${
                  isEditing ? "border-primary ring-1 ring-primary/25" : "border-base-300"
                }`}
              >
                {isEditing ? (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{item.word}</span>
                        <span className="badge badge-info badge-soft badge-xs">กำลังแก้ไข...</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          disabled={saving}
                          onClick={() => void saveEdit(item)}
                        >
                          บันทึก
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          disabled={saving}
                          onClick={cancelEdit}
                        >
                          ยกเลิก
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_auto_minmax(0,1fr)] sm:items-center">
                      <input
                        type="text"
                        aria-label="คำที่มักเพี้ยน (คั่นด้วยจุลภาค)"
                        className="input input-sm w-full"
                        value={editVariants}
                        placeholder="คำที่มักเพี้ยน คั่นด้วย , (เว้นว่างเพื่อเก็บเป็นคำใบ้เสียง)"
                        onChange={(event) => setEditVariants(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void saveEdit(item);
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            cancelEdit();
                          }
                        }}
                      />
                      <span className="hidden text-center text-secondary sm:inline" aria-hidden="true">→</span>
                      <input
                        type="text"
                        aria-label="คำที่ถูกต้อง"
                        className="input input-sm w-full font-medium"
                        value={editTarget}
                        placeholder="คำที่ถูกต้อง"
                        onChange={(event) => setEditTarget(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void saveEdit(item);
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            cancelEdit();
                          }
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-base-content">{item.word}</span>
                        {hasRules ? (
                          <span className="badge badge-success badge-soft badge-xs">
                            แก้ไขอัตโนมัติ · {item.variants.length} รูปแบบ
                          </span>
                        ) : (
                          <span className="badge badge-info badge-soft badge-xs">คำใบ้เสียง</span>
                        )}
                      </div>
                      {hasRules ? (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="text-secondary">แทนที่คำเพี้ยน:</span>
                          {item.variants.map((variant) => (
                            <span
                              key={variant}
                              className="rounded-md border border-base-300 bg-base-200/70 px-2 py-0.5 text-base-content"
                            >
                              {variant}
                            </span>
                          ))}
                          <span className="text-secondary" aria-hidden="true">→</span>
                          <span className="font-medium text-success">{item.word}</span>
                        </div>
                      ) : (
                        <p className="mt-1 text-xs text-secondary">
                          ช่วยให้โมเดลที่รองรับสะกดคำนี้ได้แม่นขึ้น
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        className={`btn btn-xs ${
                          hasRules
                            ? "btn-ghost border border-base-300"
                            : "btn-ghost border border-primary/30 text-primary hover:bg-primary/10"
                        }`}
                        disabled={saving}
                        onClick={() => startEdit(item)}
                      >
                        {hasRules ? "แก้ไข" : "+ เพิ่มคำเพี้ยน"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs border border-error/25 text-error hover:bg-error/10"
                        disabled={saving}
                        aria-label={`ลบ ${item.word}`}
                        onClick={() => void removeItem(item)}
                      >
                        ลบ
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

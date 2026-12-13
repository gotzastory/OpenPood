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
import { BTN_PRIMARY, EMPTY_STATE, PAGE_TITLE } from "../lib/uiClasses";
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
  const [spaceBetween, setSpaceBetween] = useState(true);
  const [prefillSourceText, setPrefillSourceText] = useState<string | null>(null);

  const [filter, setFilter] = useState<DictionaryFilter>("all");
  const [query, setQuery] = useState("");

  const [editingWord, setEditingWord] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState("");
  const [editVariants, setEditVariants] = useState("");
  const [editSpaceBetween, setEditSpaceBetween] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const wordInputRef = useRef<HTMLInputElement>(null);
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
        const nextCorrections = upsertCorrectionVariants(
          corrections,
          target,
          mergedVariants,
          undefined,
          spaceBetween,
        );
        setCorrections(await window.typeless.setCorrections(nextCorrections));
      }

      setWordInput("");
      setVariantsInput("");
      setSpaceBetween(true);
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
    setEditSpaceBetween(item.spaceBetween);
    setError("");
  };

  const cancelEdit = () => {
    setEditingWord(null);
    setEditTarget("");
    setEditVariants("");
    setEditSpaceBetween(true);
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
      const nextCorrections = upsertCorrectionVariants(
        corrections,
        nextTarget,
        nextVariants,
        item.word,
        editSpaceBetween,
      );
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
  const hasActiveFilter = filter !== "all" || query.trim().length > 0;

  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-6">
        <h1 className={PAGE_TITLE}>คำศัพท์</h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-secondary">
          เพิ่มชื่อคน แบรนด์ หรือศัพท์เฉพาะ เพื่อให้ระบบรู้จักและแก้คำเพี้ยนให้อัตโนมัติ
        </p>
      </header>

      <StatusToast text={status} kind={status.includes("ไม่สำเร็จ") ? "error" : "success"} align="center" />

      {error && (
        <div role="alert" className="alert alert-error alert-soft mb-4 rounded-xl text-sm leading-relaxed">
          <span>{error}</span>
          {loadFailed && (
            <button type="button" className="btn btn-sm rounded-lg" onClick={retryLoad}>
              <Icon svg={icons.refresh} />
              <span>ลองอีกครั้ง</span>
            </button>
          )}
        </div>
      )}

      {biasNotice && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-base-300 bg-base-100/80 px-4 py-3 text-xs leading-relaxed text-secondary"
        >
          <span className="mt-0.5 flex shrink-0 text-primary [&_svg]:h-4 [&_svg]:w-4" aria-hidden="true">
            <Icon svg={icons.sparkles} />
          </span>
          <span>{biasNotice}</span>
        </div>
      )}

      {prefillSourceText && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-primary/30 bg-primary/8 px-4 py-3 text-xs leading-relaxed text-base-content"
        >
          <span>
            ดึงข้อความจากหน้าประวัติใส่ช่องคำที่มักเพี้ยนแล้ว พิมพ์คำที่ถูกต้องด้านบนแล้วกดเพิ่มคำศัพท์
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-xs h-7 rounded-lg px-2.5 font-medium text-primary hover:bg-primary/10"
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

      <section
        className="card card-border mb-6 rounded-xl border-base-300 bg-base-100 shadow-sm"
        aria-labelledby="dictionary-add-title"
      >
        <form className="card-body gap-4 p-5 sm:p-6" onSubmit={(event) => void handleAdd(event)}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label htmlFor="dict-input" className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span id="dictionary-add-title" className="text-sm font-semibold leading-relaxed text-base-content">
                  เพิ่มคำศัพท์เฉพาะ หรือคำที่มักพิมพ์ผิด
                </span>
                <span className="text-xs leading-relaxed text-secondary">
                  คั่นหลายคำด้วย , · Enter เพื่อเพิ่ม
                </span>
              </div>
              <input
                ref={wordInputRef}
                id="dict-input"
                type="text"
                value={wordInput}
                onChange={(event) => {
                  setWordInput(event.target.value);
                  if (error) setError("");
                }}
                onPaste={(event) => {
                  const pasted = event.clipboardData.getData("text");
                  if (!/[\r\n]/.test(pasted)) return;
                  event.preventDefault();
                  const normalized = pasted
                    .split(/\r?\n+/)
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .join(", ");
                  const target = event.currentTarget;
                  const start = target.selectionStart ?? wordInput.length;
                  const end = target.selectionEnd ?? wordInput.length;
                  const next = `${wordInput.slice(0, start)}${normalized}${wordInput.slice(end)}`;
                  setWordInput(next);
                  if (error) setError("");
                }}
                placeholder="เช่น OpenPood, Supabase, Vercel"
                className="input input-bordered input-sm h-11 w-full rounded-lg border-base-300 bg-base-100 px-3.5 text-sm leading-relaxed"
              />
            </label>
            <button
              type="submit"
              className={`${BTN_PRIMARY} dictionary-add-button shrink-0 rounded-lg px-4 sm:h-11`}
              disabled={!words || !corrections || saving}
            >
              <Icon svg={icons.plus} />
              <span>เพิ่มคำศัพท์</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-base-300/70 pt-3 text-xs leading-relaxed">
            <button
              type="button"
              className="btn btn-ghost btn-xs h-8 gap-1.5 rounded-lg px-2.5 font-medium text-primary hover:bg-primary/10"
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
            <div className="flex flex-wrap items-center gap-2 tabular-nums">
              {parsedPrimaryWords.length > 1 && (
                <span className="badge badge-primary badge-soft badge-xs font-medium">
                  พร้อมเพิ่ม {parsedPrimaryWords.length} คำ
                </span>
              )}
              <span className={overRecommendedWords ? "font-medium text-warning" : "text-secondary"}>
                แนะนำไม่เกิน ~{RECOMMENDED_MAX_WORDS} คำสำคัญ ({wordCount}/{RECOMMENDED_MAX_WORDS})
              </span>
            </div>
          </div>

          {showVariants && (
            <div
              id="dict-variants-panel"
              className="rounded-xl border border-base-300 bg-base-200/50 p-4"
            >
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,11rem)] sm:items-end">
                <label htmlFor="dict-variants-input" className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-xs font-medium leading-relaxed text-base-content">
                    คำที่ระบบมักฟังเพี้ยน (หลายคำคั่นด้วย ,)
                  </span>
                  <input
                    id="dict-variants-input"
                    type="text"
                    value={variantsInput}
                    onChange={(event) => {
                      setVariantsInput(event.target.value);
                      if (error) setError("");
                    }}
                    placeholder="เช่น โอเพ่นพูด, โอเพนพุด, open put"
                    className="input input-sm w-full rounded-lg border-base-300 bg-base-100 leading-relaxed"
                  />
                </label>
                <span
                  className="hidden h-11 items-center justify-center text-secondary sm:flex [&_svg]:h-4 [&_svg]:w-4"
                  aria-hidden="true"
                >
                  <Icon svg={icons.arrowRight} />
                </span>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-xs font-medium leading-relaxed text-secondary">
                    แก้เป็นคำที่ถูกต้อง
                  </span>
                  <div className="flex min-h-11 items-center rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm font-medium leading-relaxed text-success">
                    <span className="truncate">{parsedPrimaryWords[0] || "คำที่ถูกต้อง"}</span>
                  </div>
                </div>
              </div>
              <label
                htmlFor="dict-space-between"
                className="mt-3 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed"
              >
                <input
                  id="dict-space-between"
                  type="checkbox"
                  className="checkbox checkbox-primary checkbox-xs mt-0.5 shrink-0"
                  checked={spaceBetween}
                  onChange={(event) => setSpaceBetween(event.target.checked)}
                />
                <span>
                  <span className="font-medium text-base-content">เว้นวรรคเมื่อติดคำอังกฤษอื่น</span>
                  <span className="block text-secondary">
                    เช่น Claude + Code → Claude Code · ปิดหากต้องการให้ติดกัน (เช่น OpenPood)
                  </span>
                </span>
              </label>
            </div>
          )}
        </form>
      </section>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="กรองรายการคำศัพท์"
        >
          {(
            [
              { key: "all", label: `ทั้งหมด (${unifiedItems.length})` },
              { key: "rules", label: `มีกฎแก้คำ (${rulesCount})` },
              { key: "hints", label: `คำใบ้เสียง (${hintsCount})` },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                className={`dictionary-filter-pill btn btn-xs h-8 rounded-lg px-3 text-xs font-medium tabular-nums transition-colors motion-reduce:transition-none ${
                  active
                    ? "btn-primary border-primary"
                    : "btn-ghost border border-base-300 bg-base-100 text-secondary hover:border-primary/40 hover:text-base-content"
                }`}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <label className="input input-sm dictionary-search w-full sm:w-64">
          <span className="flex text-secondary [&_svg]:h-4 [&_svg]:w-4" aria-hidden="true">
            <Icon svg={icons.search} />
          </span>
          <input
            type="search"
            className="grow text-sm"
            value={query}
            aria-label="ค้นหาคำศัพท์"
            placeholder="ค้นหาคำศัพท์..."
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="btn btn-ghost btn-xs btn-square h-6 w-6 rounded-md text-secondary hover:text-base-content"
              aria-label="ล้างคำค้นหา"
              onClick={() => setQuery("")}
            >
              <Icon svg={icons.x} />
            </button>
          )}
        </label>
      </div>

      {words === null || corrections === null ? (
        <div
          className="flex items-center justify-center gap-2.5 rounded-xl border border-base-300 bg-base-100 py-14 text-sm text-secondary"
          role="status"
        >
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
        <div className={`${EMPTY_STATE} flex flex-col items-center justify-center gap-2.5 rounded-xl`}>
          <span className="flex text-secondary/70 [&_svg]:h-6 [&_svg]:w-6" aria-hidden="true">
            <Icon svg={hasActiveFilter ? icons.search : icons.book} />
          </span>
          <p className="max-w-md leading-relaxed">
            {unifiedItems.length === 0
              ? "ยังไม่มีคำศัพท์ในคลัง พิมพ์ชื่อเฉพาะหรือคำที่มักเพี้ยนด้านบนเพื่อเริ่มต้น"
              : "ไม่พบคำศัพท์ที่ตรงกับเงื่อนไขการค้นหา"}
          </p>
          {hasActiveFilter && unifiedItems.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-xs mt-1 h-8 rounded-lg border border-base-300 bg-base-100 px-3 text-xs font-medium"
              onClick={() => {
                setFilter("all");
                setQuery("");
              }}
            >
              แสดงทั้งหมด
            </button>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {visibleItems.map((item) => {
            const isEditing = editingWord === item.word;
            const hasRules = item.variants.length > 0;
            return (
              <li
                key={item.word}
                className={`dictionary-entry rounded-xl border bg-base-100 px-4 py-3.5 transition-colors motion-reduce:transition-none sm:px-5 sm:py-4 ${
                  isEditing
                    ? "border-primary ring-2 ring-primary/20"
                    : "border-base-300"
                }`}
              >
                {isEditing ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold leading-relaxed text-base-content">
                          {item.word}
                        </span>
                        <span className="badge badge-info badge-soft badge-xs font-medium">
                          กำลังแก้ไข
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className="btn btn-primary btn-xs h-8 rounded-lg px-3 font-medium"
                          disabled={saving}
                          onClick={() => void saveEdit(item)}
                        >
                          บันทึก
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs h-8 rounded-lg px-2.5 text-secondary hover:text-base-content"
                          disabled={saving}
                          onClick={cancelEdit}
                        >
                          ยกเลิก
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1.35fr)_auto_minmax(0,1fr)] sm:items-end">
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className="text-xs font-medium leading-relaxed text-secondary">
                          คำที่มักเพี้ยน (คั่นด้วย ,)
                        </span>
                        <input
                          type="text"
                          aria-label="คำที่มักเพี้ยน (คั่นด้วยจุลภาค)"
                          className="input input-sm w-full rounded-lg border-base-300 bg-base-100 leading-relaxed"
                          value={editVariants}
                          placeholder="เว้นว่างเพื่อเก็บเป็นคำใบ้เสียง"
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
                      </label>
                      <span
                        className="hidden h-11 items-center justify-center text-secondary sm:flex [&_svg]:h-4 [&_svg]:w-4"
                        aria-hidden="true"
                      >
                        <Icon svg={icons.arrowRight} />
                      </span>
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className="text-xs font-medium leading-relaxed text-secondary">
                          คำที่ถูกต้อง
                        </span>
                        <input
                          type="text"
                          aria-label="คำที่ถูกต้อง"
                          className="input input-sm w-full rounded-lg border-base-300 bg-base-100 font-medium leading-relaxed"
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
                      </label>
                    </div>
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed">
                      <input
                        type="checkbox"
                        className="checkbox checkbox-primary checkbox-xs mt-0.5 shrink-0"
                        checked={editSpaceBetween}
                        onChange={(event) => setEditSpaceBetween(event.target.checked)}
                      />
                      <span>
                        <span className="font-medium text-base-content">เว้นวรรคเมื่อติดคำอังกฤษอื่น</span>
                        <span className="block text-secondary">
                          เช่น Claude + Code → Claude Code · ปิดหากต้องการให้ติดกัน (เช่น OpenPood)
                        </span>
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-words text-sm font-semibold leading-relaxed text-base-content">
                          {item.word}
                        </span>
                        {hasRules ? (
                          <>
                            <span className="badge badge-success badge-soft badge-xs font-medium tabular-nums">
                              แก้ไขอัตโนมัติ · {item.variants.length} รูปแบบ
                            </span>
                            {!item.spaceBetween && (
                              <span className="badge badge-neutral badge-soft badge-xs font-medium">
                                ติดกัน
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="badge badge-info badge-soft badge-xs font-medium">
                            คำใบ้เสียง
                          </span>
                        )}
                      </div>
                      {hasRules ? (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs leading-relaxed">
                          <span className="text-secondary">แทนที่:</span>
                          {item.variants.map((variant) => (
                            <span
                              key={variant}
                              className="rounded-md border border-base-300 bg-base-200/70 px-2 py-0.5 text-base-content"
                            >
                              {variant}
                            </span>
                          ))}
                          <span
                            className="inline-flex items-center text-secondary [&_svg]:h-3.5 [&_svg]:w-3.5"
                            aria-hidden="true"
                          >
                            <Icon svg={icons.arrowRight} />
                          </span>
                          <span className="font-semibold text-success">{item.word}</span>
                        </div>
                      ) : (
                        <p className="mt-1 text-xs leading-relaxed text-secondary">
                          ช่วยให้โมเดลที่รองรับสะกดคำนี้ได้แม่นขึ้น
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        className={`btn btn-ghost btn-xs h-8 gap-1.5 rounded-lg px-2.5 text-xs font-medium [&_svg]:h-3.5 [&_svg]:w-3.5 ${
                          hasRules
                            ? "border border-base-300 text-base-content hover:border-primary/40 hover:bg-base-200/60"
                            : "border border-primary/30 text-primary hover:bg-primary/10"
                        }`}
                        disabled={saving}
                        onClick={() => startEdit(item)}
                      >
                        <Icon svg={hasRules ? icons.edit : icons.plus} />
                        <span>{hasRules ? "แก้ไข" : "เพิ่มคำเพี้ยน"}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs h-8 gap-1 rounded-lg px-2 text-secondary hover:bg-error/10 hover:text-error [&_svg]:h-3.5 [&_svg]:w-3.5"
                        disabled={saving}
                        aria-label={`ลบ ${item.word}`}
                        title="ลบ"
                        onClick={() => void removeItem(item)}
                      >
                        <Icon svg={icons.trash} />
                        <span className="hidden sm:inline">ลบ</span>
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

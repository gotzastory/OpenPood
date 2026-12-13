import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { icons } from "../lib/icons";
import type { HistoryEntry } from "../types";
import { BTN, EMPTY_STATE } from "../lib/uiClasses";
import { StatusToast } from "../components/StatusToast";
import { HistoryEntryCard } from "../components/HistoryEntryCard";
import { ConfirmModal } from "../components/ConfirmModal";
import { RUNTIME } from "../lib/runtimeConfig";
import { groupByDay } from "../lib/historyGroups";
import { filterHistory, pageWindow } from "../lib/historyFilter";
import { keycapLabel } from "../lib/hotkey";

export function HistoryPage() {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [status, setStatus] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyResetTimer = useRef<number | null>(null);
  const statusTimer = useRef<number | null>(null);
  const [page, setPage] = useState(0);
  const [hotkey, setHotkey] = useState("");
  const [saveHistory, setSaveHistory] = useState(true);
  const [query, setQuery] = useState("");
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const filtered = useMemo(() => filterHistory(entries ?? [], query), [entries, query]);
  const { pageCount, currentPage, start, end } = pageWindow(filtered.length, page, RUNTIME.historyPageSize);
  const visibleEntries = filtered.slice(start, end);
  const searching = query.trim() !== "";

  // Ctrl+F focuses the search box (Figma keycap hint), like a browser find.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "f") {
        if (!searchRef.current) return;
        event.preventDefault();
        searchRef.current.focus();
        searchRef.current.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Toasts dismiss themselves so they never linger over the page.
  useEffect(() => {
    if (!status) return;
    if (statusTimer.current !== null) window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => {
      setStatus("");
      statusTimer.current = null;
    }, 2500);
  }, [status]);

  useEffect(() => {
    let active = true;
    let loadSequence = 0;

    const loadHistory = async () => {
      const sequence = ++loadSequence;
      try {
        const nextEntries = await window.typeless.listHistory();
        if (!active || sequence !== loadSequence) return;
        setEntries(nextEntries);
        setLoadError(false);
      } catch (err) {
        console.error(err);
        if (active && sequence === loadSequence) setLoadError(true);
      }
    };

    const unsubscribe = window.typeless.onHistoryUpdated(() => {
      void loadHistory();
    });
    void loadHistory();
    void window.typeless.getSettings().then((settings) => {
      if (!active) return;
      setSaveHistory(settings.saveHistory);
      setHotkey(settings.hotkey);
    }).catch(() => undefined);
    document.getElementById("content")?.focus({ preventScroll: true });

    return () => {
      active = false;
      unsubscribe();
      if (copyResetTimer.current !== null) {
        window.clearTimeout(copyResetTimer.current);
      }
      if (statusTimer.current !== null) {
        window.clearTimeout(statusTimer.current);
      }
    };
  }, []);

  const clearHistory = async () => {
    setClearing(true);
    try {
      setEntries(await window.typeless.clearHistory());
      setPage(0);
      setQuery("");
      setConfirmClearOpen(false);
      setStatus("ล้างประวัติแล้ว");
    } catch (err) {
      console.error(err);
      setStatus("ล้างประวัติไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setClearing(false);
    }
  };

  const copyEntry = async (entry: HistoryEntry) => {
    try {
      await navigator.clipboard.writeText(entry.text);
      setCopiedId(entry.id);
      setStatus("คัดลอกข้อความแล้ว");
      if (copyResetTimer.current !== null) {
        window.clearTimeout(copyResetTimer.current);
      }
      copyResetTimer.current = window.setTimeout(() => {
        setCopiedId(null);
        copyResetTimer.current = null;
      }, 1200);
    } catch (err) {
      console.error(err);
      setStatus("คัดลอกไม่สำเร็จ กรุณาลองอีกครั้ง");
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">ประวัติการถอดเสียง</h1>
          <p className="mt-1 text-sm text-secondary">
            เก็บสูงสุด 500 รายการ เข้ารหัสในเครื่องด้วย Windows DPAPI · ปิดการบันทึกได้ที่ Settings
          </p>
        </div>
        <button
          type="button"
          className={`${BTN} history-clear-btn shrink-0`}
          disabled={!entries?.length}
          onClick={() => setConfirmClearOpen(true)}
        >
          <Icon svg={icons.trash} />
          <span>ล้างประวัติ</span>
        </button>
      </header>

      {!saveHistory && (
        <div role="status" className="alert alert-warning alert-soft mb-4 text-sm">
          การบันทึกประวัติถูกปิดอยู่ในการตั้งค่า
        </div>
      )}

      <ConfirmModal
        open={confirmClearOpen}
        title="ล้างประวัติทั้งหมด?"
        description={`ข้อความที่ถอดเสียงไว้ทั้ง ${entries?.length ?? 0} รายการจะถูกลบออกจากเครื่องนี้ และกู้คืนไม่ได้`}
        confirmLabel="ลบทั้งหมด"
        cancelLabel="ยกเลิก"
        tone="danger"
        busy={clearing}
        onConfirm={() => void clearHistory()}
        onCancel={() => {
          if (!clearing) setConfirmClearOpen(false);
        }}
      />

      <StatusToast text={status} kind={status.includes("ไม่สำเร็จ") ? "error" : "success"} align="center" />

      {!loadError && entries !== null && entries.length > 0 && (
        <div className="mb-5 flex items-center gap-4" role="search">
          <label className="input history-search min-w-0 flex-1">
            <span className="flex text-secondary [&_svg]:h-4 [&_svg]:w-4" aria-hidden="true">
              <Icon svg={icons.search} />
            </span>
            <input
              ref={searchRef}
              type="search"
              className="grow"
              value={query}
              aria-label="ค้นหาประวัติ"
              aria-keyshortcuts="Control+F"
              placeholder="ค้นหาข้อความ คำ หรือโมเดล..."
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  setQuery("");
                  setPage(0);
                }
              }}
            />
            <kbd className="kbd kbd-sm" aria-hidden="true">Ctrl F</kbd>
          </label>
          <p aria-live="polite" className="shrink-0 text-xs tabular-nums text-secondary">
            {searching ? `พบ ${filtered.length} จาก ${entries.length} รายการ` : `${entries.length} รายการ`}
          </p>
        </div>
      )}

      {loadError ? (
        <div role="alert" className="alert alert-error alert-soft text-sm">
          โหลดประวัติไม่สำเร็จ กรุณาลองเปิดหน้านี้ใหม่อีกครั้ง
        </div>
      ) : entries === null ? (
        <div className={EMPTY_STATE} role="status">
          <span className="loading loading-spinner loading-sm mr-2 align-middle" aria-hidden="true" />
          กำลังโหลดประวัติ...
        </div>
      ) : entries.length === 0 ? (
        <div className={`${EMPTY_STATE} flex flex-col items-center gap-3`}>
          <span
            className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary [&_svg]:h-6 [&_svg]:w-6"
            aria-hidden="true"
          >
            <Icon svg={icons.mic} />
          </span>
          <h2 className="text-base font-semibold text-base-content">ยังไม่มีประวัติการถอดเสียง</h2>
          <p className="max-w-md leading-relaxed text-secondary">
            {hotkey ? (
              <>
                กด <kbd className="kbd kbd-sm">{hotkey.split("+").map(keycapLabel).join("+")}</kbd> ค้างไว้แล้วพูด
              </>
            ) : (
              "กดปุ่มลัดค้างไว้แล้วพูด"
            )}{" "}
            ข้อความที่ถอดเสียงจะแสดงที่นี่
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className={EMPTY_STATE} role="status">
          <p>ไม่พบรายการที่ตรงกับ “{query.trim()}”</p>
          <button
            type="button"
            className={`${BTN} mt-3`}
            onClick={() => {
              setQuery("");
              setPage(0);
              searchRef.current?.focus();
            }}
          >
            ล้างคำค้นหา
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {groupByDay(visibleEntries).map((group) => (
            <section key={group.key} aria-label={group.label}>
              <h2 className="mb-2 text-xs font-medium text-secondary">{group.label}</h2>
              <ul className="flex flex-col gap-2.5">
                {group.entries.map((entry) => (
                  <HistoryEntryCard
                    key={entry.id}
                    entry={entry}
                    dayLabel={group.label}
                    copied={copiedId === entry.id}
                    onCopy={() => void copyEntry(entry)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {!loadError && pageCount > 1 && (
        // Sits right under the last card (in flow, not pinned to the window bottom).
        <nav aria-label="หน้าประวัติ" className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite" className="text-xs tabular-nums text-secondary">
            หน้า {currentPage + 1} จาก {pageCount}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className={`${BTN} quiet-outline-btn`}
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              <Icon svg={icons.chevronLeft} />
              <span>ก่อนหน้า</span>
            </button>
            <button
              type="button"
              className={`${BTN} quiet-outline-btn`}
              disabled={currentPage + 1 >= pageCount}
              onClick={() => setPage(currentPage + 1)}
            >
              <span>ถัดไป</span>
              <Icon svg={icons.chevronRight} />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

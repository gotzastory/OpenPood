import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { icons } from "../lib/icons";
import type { AppSettings, HistoryEntry, HistoryStats } from "../types";
import { HotkeyBadges, HotkeyModal } from "../components/HotkeyModal";
import { homeMeta, recentEntries, recentTimeLabel } from "../lib/homeSummary";
import { micOptions, useMicDevices } from "../lib/micDevices";

type HotkeySettingsKey = "hotkey" | "translateHotkey";

const MODES: {
  name: string;
  desc: string;
  icon: string;
  settingsKey: HotkeySettingsKey;
}[] = [
  {
    name: "Dictate",
    desc: "พูดไทยหรืออังกฤษ แล้ววางข้อความตรง cursor",
    icon: icons.mic,
    settingsKey: "hotkey",
  },
  {
    name: "Translate",
    desc: "พูดภาษาไหนก็ได้ → แปลเป็นภาษาที่ตั้งไว้ใน Settings",
    icon: icons.languages,
    settingsKey: "translateHotkey",
  },
];

const CARD = "rounded-2xl border border-base-300 bg-base-100";

function MetaItem({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-secondary">{label}</dt>
      <dd
        className={`mt-0.5 truncate ${mono ? "font-mono text-xs font-medium text-primary" : "text-sm font-medium"}`}
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}

function StatCard({ label, value, unit }: { label: string; value: number; unit?: string }) {
  return (
    <div className={`${CARD} flex flex-col justify-center rounded-xl px-5 py-4`}>
      <p className="text-xs text-secondary">{label}</p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tabular-nums">{value.toLocaleString("th-TH")}</span>
        {unit && <span className="text-xs text-secondary">{unit}</span>}
      </p>
    </div>
  );
}

export function HomePage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [stats, setStats] = useState<HistoryStats | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [editingMode, setEditingMode] = useState<(typeof MODES)[number] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);
  const micList = useMicDevices();

  useEffect(() => {
    let active = true;
    let loadSequence = 0;
    const refreshHistory = () => {
      const sequence = ++loadSequence;
      return Promise.all([window.typeless.historyStats(), window.typeless.listHistory()]).then(
        ([nextStats, nextHistory]) => {
          if (!active || sequence !== loadSequence) return;
          setStats(nextStats);
          setHistory(nextHistory);
        },
        (err: unknown) => {
          if (!active || sequence !== loadSequence) return;
          throw err;
        },
      );
    };
    const unsubscribe = window.typeless.onHistoryUpdated(() => {
      void refreshHistory().catch(() => { if (active) setLoadError(true); });
    });
    void Promise.all([window.typeless.getSettings(), refreshHistory()])
      .then(([nextSettings]) => {
        if (active) setSettings(nextSettings);
      })
      .catch((err: unknown) => {
        console.error(err);
        if (active) setLoadError(true);
      });
    document.getElementById("content")?.focus({ preventScroll: true });
    return () => {
      active = false;
      unsubscribe();
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const saveHotkey = async (key: HotkeySettingsKey, hotkey: string) => {
    const nextSettings = await window.typeless.setSettings({ [key]: hotkey });
    setSettings(nextSettings);
  };

  const copyEntry = async (entry: HistoryEntry) => {
    try {
      await navigator.clipboard.writeText(entry.text);
      setCopiedId(entry.id);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopiedId(null), 1200);
    } catch (err) {
      console.error(err);
    }
  };

  if (loadError) {
    return (
      <div role="alert" className="alert alert-error alert-soft mx-auto max-w-xl text-sm">
        โหลดหน้า Home ไม่สำเร็จ กรุณาลองเปิดหน้านี้ใหม่อีกครั้ง
      </div>
    );
  }

  if (!settings || !stats) {
    return (
      <div className="flex items-center gap-2 text-sm text-secondary" role="status">
        <span className="loading loading-spinner loading-sm" aria-hidden="true" />
        กำลังโหลด...
      </div>
    );
  }

  const meta = homeMeta(settings);
  const micName = settings.micDeviceId
    ? (micOptions(micList?.devices ?? null, settings.micDeviceId).find(
        (option) => option.value === settings.micDeviceId,
      )?.label ?? "อุปกรณ์ที่เลือกไว้")
    : "ค่าเริ่มต้นของระบบ";
  const recent = recentEntries(history);

  return (
    <div className="home-page mx-auto flex max-w-5xl flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">พูดไปเลย ไม่ต้องพิมพ์</h1>
          <p className="mt-1 text-sm leading-relaxed text-secondary">
            กดปุ่มลัดเพื่อเริ่มพูด กดอีกครั้งเพื่อจบ แล้ว OpenPood จะวางข้อความให้ตรง cursor
          </p>
        </div>
        {settings.hasApiKey ? (
          <span className="badge badge-soft badge-success gap-1.5 text-xs" role="status">
            <span className="status status-success" aria-hidden="true" />
            พร้อมใช้งาน
          </span>
        ) : (
          <button
            type="button"
            className="badge badge-soft badge-warning gap-1.5 text-xs"
            onClick={() => { location.hash = "/settings"; }}
          >
            <span className="status status-warning" aria-hidden="true" />
            ยังไม่ได้ใส่ API Key
          </button>
        )}
      </header>

      <section aria-labelledby="hero-title" className="home-hero flex flex-col gap-6 rounded-[1.25rem] border border-base-300 bg-base-100 p-6 sm:flex-row sm:items-center">
        <div className="home-orb" aria-hidden="true">
          <Icon svg={icons.mic} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="text-[11px] font-semibold tracking-wide text-primary uppercase">สถานะ Dictate</p>
          <h2 id="hero-title" className="flex flex-wrap items-center gap-2 text-xl font-medium">
            <span>พร้อมฟัง — กด</span>
            <span className="flex gap-1.5"><HotkeyBadges hotkey={settings.hotkey} /></span>
            <span>แล้วพูดได้เลย</span>
          </h2>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-2 pt-1 xl:grid-cols-4">
            <MetaItem label="ผู้ให้บริการ" value={meta.provider} />
            <MetaItem label="โมเดลถอดเสียง" value={meta.model} mono />
            <MetaItem label="ภาษา" value={meta.language} />
            <MetaItem label="ไมโครโฟน" value={micName} />
          </dl>
          <p className="flex items-center gap-1.5 text-xs text-secondary [&_svg]:h-3.5 [&_svg]:w-3.5">
            <Icon svg={icons.lock} />
            เสียงส่งไปยังผู้ให้บริการที่คุณเลือก ประวัติถูกเข้ารหัสเก็บในเครื่อง
          </p>
        </div>
      </section>

      <section aria-labelledby="modes-title">
        <h2 id="modes-title" className="sr-only">ปุ่มลัด</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {MODES.map((mode) => {
            // Both modes are always available (each has its own hotkey), so the cards
            // look the same at rest; only hover / keyboard focus highlights one.
            return (
              <div key={mode.settingsKey} className={`${CARD} home-mode-card flex flex-col gap-4 p-5`}>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:h-5 [&_svg]:w-5">
                    <Icon svg={mode.icon} />
                  </div>
                  <h3 className="min-w-0 flex-1 text-base font-medium">{mode.name}</h3>
                  <button
                    type="button"
                    onClick={() => setEditingMode(mode)}
                    className="btn btn-ghost btn-sm shrink-0 gap-2"
                    aria-label={`ตั้งค่าคีย์ลัด ${mode.name}`}
                  >
                    <Icon svg={icons.keyboard} />
                    <span>เปลี่ยน</span>
                  </button>
                </div>
                <p className="text-sm leading-relaxed text-secondary">{mode.desc}</p>
                <div className="flex flex-wrap gap-1.5">
                  <HotkeyBadges hotkey={settings[mode.settingsKey]} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.58fr)_minmax(0,1fr)]">
        <section aria-labelledby="recent-title" className={`${CARD} flex flex-col gap-1 p-3`}>
          <div className="flex items-center justify-between gap-2 pl-3">
            <h2 id="recent-title" className="text-base font-medium">การถอดเสียงล่าสุด</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm gap-1.5"
              onClick={() => { location.hash = "/history"; }}
            >
              ดูทั้งหมด
              <Icon svg={icons.arrowRight} />
            </button>
          </div>
          {recent.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-secondary">
              ยังไม่มีการถอดเสียง กด <HotkeyBadges hotkey={settings.hotkey} /> แล้วลองพูดดู
            </p>
          ) : (
            <ul aria-label="รายการล่าสุด">
              {recent.map((entry) => {
                const copied = copiedId === entry.id;
                return (
                  <li key={entry.id} className="home-recent-row flex h-11 items-center gap-3 rounded-lg py-0 pr-1 pl-3">
                    <time className="w-12 shrink-0 text-xs tabular-nums text-secondary" dateTime={new Date(entry.timestamp).toISOString()}>
                      {recentTimeLabel(entry.timestamp)}
                    </time>
                    <p className="min-w-0 flex-1 truncate text-sm" title={entry.text}>{entry.text || "(ว่าง)"}</p>
                    <button
                      type="button"
                      className={`btn btn-ghost btn-sm btn-square h-9 min-h-0 w-9 ${copied ? "text-success" : ""}`}
                      aria-label={copied ? "คัดลอกข้อความแล้ว" : "คัดลอกข้อความ"}
                      onClick={() => void copyEntry(entry)}
                    >
                      <Icon svg={copied ? icons.check : icons.copy} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="stats-title" className="grid auto-rows-fr grid-cols-2 gap-3">
          <h2 id="stats-title" className="sr-only">การใช้งานของคุณ</h2>
          <StatCard label="เวลาที่ใช้พูด" value={stats.totalMinutes} unit="นาที" />
          <StatCard label="จำนวนคำ" value={stats.totalWords} unit="คำ" />
          <StatCard label="ความเร็ว" value={stats.wpm} unit="คำ/นาที" />
          <StatCard label="ครั้งที่ใช้งาน" value={stats.sessions} unit="ครั้ง" />
        </section>
      </div>

      {editingMode && (
        <HotkeyModal
          modeName={editingMode.name}
          currentHotkey={settings[editingMode.settingsKey]}
          onClose={() => setEditingMode(null)}
          onSave={(hotkey) => saveHotkey(editingMode.settingsKey, hotkey)}
        />
      )}
    </div>
  );
}

import { type FormEvent, useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { isElevenLabsProvider } from "../lib/elevenlabs";
import { icons } from "../lib/icons";
import { PAGE_TITLE } from "../lib/uiClasses";
import type { AppCategory, AppProfile, PolishTone } from "../types";

const LOAD_ERROR = "โหลดโปรไฟล์แอปไม่สำเร็จ กรุณาลองอีกครั้ง";
const SAVE_ERROR = "บันทึกโปรไฟล์แอปไม่สำเร็จ กรุณาลองอีกครั้ง";

const CATEGORY_OPTIONS: { value: AppCategory; label: string }[] = [
  { value: "email", label: "อีเมล" },
  { value: "chat", label: "แชต" },
  { value: "code", label: "โค้ด / เทอร์มินัล" },
  { value: "docs", label: "เอกสาร" },
  { value: "general", label: "ทั่วไป" },
];

const TONE_OPTIONS: { value: PolishTone; label: string }[] = [
  { value: "default", label: "ปกติ" },
  { value: "formal", label: "ทางการ" },
  { value: "casual", label: "เป็นกันเอง" },
  { value: "concise", label: "กระชับ" },
];

export function AppsPage() {
  const [profiles, setProfiles] = useState<AppProfile[] | null>(null);
  const [sttOnly, setSttOnly] = useState(false);
  const [globalPolish, setGlobalPolish] = useState(true);
  const [processInput, setProcessInput] = useState("");
  const [displayInput, setDisplayInput] = useState("");
  const [categoryInput, setCategoryInput] = useState<AppCategory>("general");
  const [toneInput, setToneInput] = useState<PolishTone>("default");
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoadFailed(false);
    void Promise.all([window.typeless.listAppProfiles(), window.typeless.getSettings()])
      .then(([next, settings]) => {
        if (!active) return;
        setProfiles(next);
        setSttOnly(isElevenLabsProvider(settings));
        setGlobalPolish(settings.aiPolishEnabled);
        setError("");
      })
      .catch((err: unknown) => {
        console.error(err);
        if (!active) return;
        setLoadFailed(true);
        setError(LOAD_ERROR);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  useEffect(() => {
    document.getElementById("content")?.focus({ preventScroll: true });
  }, []);

  const retryLoad = () => {
    setError("");
    setLoadAttempt((attempt) => attempt + 1);
  };

  const addProfile = async (event: FormEvent) => {
    event.preventDefault();
    const processName = processInput.trim();
    if (!processName || !profiles) return;
    try {
      const next = await window.typeless.upsertAppProfile({
        processName,
        displayName: displayInput.trim() || processName,
        category: categoryInput,
        polishEnabled: true,
        tone: toneInput,
      });
      setProfiles(next);
      setProcessInput("");
      setDisplayInput("");
      setCategoryInput("general");
      setToneInput("default");
      setError("");
    } catch (err) {
      console.error(err);
      setError(SAVE_ERROR);
    }
  };

  const updateProfile = async (profile: AppProfile) => {
    try {
      setProfiles(await window.typeless.upsertAppProfile(profile));
      setError("");
    } catch (err) {
      console.error(err);
      setError(SAVE_ERROR);
    }
  };

  const removeProfile = async (processName: string) => {
    try {
      setProfiles(await window.typeless.deleteAppProfile(processName));
      setError("");
    } catch (err) {
      console.error(err);
      setError(SAVE_ERROR);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-4">
        <h1 className={PAGE_TITLE}>แอป</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-secondary">
          กำหนดบริบทและโทนภาษาของ AI Polish แยกตามแอปที่กำลังใช้งานอยู่ (จับจากชื่อไฟล์โปรเซสของหน้าต่างปลายทาง)
        </p>
      </header>

      {sttOnly && (
        <div role="status" className="alert alert-warning alert-soft mb-4 text-sm">
          ผู้ให้บริการปัจจุบันถอดเสียงอย่างเดียว โปรไฟล์ AI Polish จะยังไม่มีผลจนกว่าจะเปลี่ยนผู้ให้บริการ
        </div>
      )}

      {!sttOnly && !globalPolish && (
        <div role="status" className="alert alert-warning alert-soft mb-4 text-sm">
          เปิด AI Polish ใน Settings ก่อน
        </div>
      )}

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

      <section className="card card-border mb-4 bg-base-100" aria-labelledby="add-app-title">
        <div className="card-body gap-3 p-5">
          <div>
            <h2 id="add-app-title" className="text-sm font-semibold">เพิ่มโปรไฟล์แอป</h2>
            <p className="mt-0.5 text-xs text-secondary">
              ใส่ชื่อโปรเซส (ไม่ต้องมี .exe) เช่น code, line, outlook หรือ notion
            </p>
          </div>
          <form
            className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto_auto] sm:items-end"
            onSubmit={(event) => void addProfile(event)}
          >
            <label htmlFor="app-process-input" className="label min-w-0 flex-col items-stretch px-0">
              ชื่อโปรเซส
              <input
                id="app-process-input"
                type="text"
                maxLength={64}
                value={processInput}
                onChange={(event) => setProcessInput(event.target.value)}
                placeholder="เช่น cursor"
                className="input input-sm w-full font-mono"
              />
            </label>
            <label htmlFor="app-display-input" className="label min-w-0 flex-col items-stretch px-0">
              ชื่อแสดง
              <input
                id="app-display-input"
                type="text"
                maxLength={80}
                value={displayInput}
                onChange={(event) => setDisplayInput(event.target.value)}
                placeholder="เช่น Cursor"
                className="input input-sm w-full"
              />
            </label>
            <label htmlFor="app-category-input" className="label flex-col items-stretch px-0">
              หมวดหมู่
              <select
                id="app-category-input"
                value={categoryInput}
                onChange={(event) => setCategoryInput(event.target.value as AppCategory)}
                className="select select-sm"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="app-tone-input" className="label flex-col items-stretch px-0">
              โทนภาษา
              <select
                id="app-tone-input"
                value={toneInput}
                onChange={(event) => setToneInput(event.target.value as PolishTone)}
                className="select select-sm"
              >
                {TONE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!profiles}>
              <Icon svg={icons.plus} />
              <span>เพิ่ม</span>
            </button>
          </form>
        </div>
      </section>

      <ul className="list rounded-box border border-base-300 bg-base-100" aria-label="รายการโปรไฟล์แอป">
        {profiles === null ? (
          <li className="flex items-center justify-center gap-2 py-10 text-sm text-secondary" role="status">
            {loadFailed ? (
              <span className="text-secondary">โหลดรายการไม่สำเร็จ</span>
            ) : (
              <>
                <span className="loading loading-spinner loading-sm" aria-hidden="true" />
                กำลังโหลด...
              </>
            )}
          </li>
        ) : profiles.length === 0 ? (
          <li className="py-10 text-center text-sm text-secondary">ยังไม่มีโปรไฟล์แอป</li>
        ) : (
          profiles.map((profile) => (
            <li
              key={profile.processName}
              className="list-row flex flex-wrap items-center gap-3 px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <div className="font-medium text-base-content">{profile.displayName}</div>
                <div className="font-mono text-xs text-secondary">{profile.processName}.exe</div>
              </div>
              <select
                aria-label={`หมวดหมู่ของ ${profile.displayName}`}
                value={profile.category}
                onChange={(event) =>
                  void updateProfile({ ...profile, category: event.target.value as AppCategory })
                }
                className="select select-xs w-36"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <select
                aria-label={`โทนภาษาของ ${profile.displayName}`}
                value={profile.tone}
                disabled={!globalPolish || !profile.polishEnabled}
                onChange={(event) =>
                  void updateProfile({ ...profile, tone: event.target.value as PolishTone })
                }
                className="select select-xs w-28"
              >
                {TONE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-secondary">
                <span>AI Polish</span>
                <input
                  type="checkbox"
                  className="toggle toggle-primary toggle-xs"
                  aria-label={`เปิด AI Polish สำหรับ ${profile.displayName}`}
                  checked={profile.polishEnabled}
                  disabled={!globalPolish}
                  aria-disabled={!globalPolish}
                  onChange={(event) =>
                    void updateProfile({ ...profile, polishEnabled: event.target.checked })
                  }
                />
              </label>
              <button
                type="button"
                className="btn btn-ghost btn-xs btn-square text-secondary hover:text-error"
                aria-label={`ลบโปรไฟล์ ${profile.displayName}`}
                onClick={() => void removeProfile(profile.processName)}
              >
                <Icon svg={icons.trash} />
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

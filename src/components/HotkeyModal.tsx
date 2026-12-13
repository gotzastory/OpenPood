import { useEffect, useRef, useState } from "react";
import { acceleratorFromEvent, keycapLabel } from "../lib/hotkey";
import { BTN, BTN_PRIMARY } from "../lib/uiClasses";

export function HotkeyBadges({ hotkey }: { hotkey: string }) {
  const trimmed = hotkey.trim();
  if (!trimmed) {
    return <span className="text-xs text-secondary">ยังไม่ได้ตั้งค่า</span>;
  }
  return (
    <>
      {trimmed.split("+").map((key, index) => (
        <kbd key={`${key}:${index}`} className="kbd kbd-sm">
          {keycapLabel(key)}
        </kbd>
      ))}
    </>
  );
}

export function HotkeyModal({
  modeName,
  currentHotkey,
  allowClear = false,
  onClose,
  onSave,
}: {
  modeName: string;
  currentHotkey: string;
  allowClear?: boolean;
  onClose: () => void;
  onSave: (hotkey: string) => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(currentHotkey);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    if (!recording) return;

    const recordHotkey = (event: KeyboardEvent) => {
      event.preventDefault();
      if (
        event.key === "Escape" &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey
      ) {
        setRecording(false);
        return;
      }
      const accelerator = acceleratorFromEvent(event);
      if (!accelerator?.includes("+")) return;
      setValue(accelerator);
      setRecording(false);
    };

    document.addEventListener("keydown", recordHotkey, true);
    return () => document.removeEventListener("keydown", recordHotkey, true);
  }, [recording]);

  const save = async () => {
    setSaving(true);
    setSaveError("");
    try {
      await onSave(value);
      onClose();
    } catch (err) {
      console.error(err);
      const raw = err instanceof Error ? err.message : "";
      const stripped = raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, "");
      setSaveError(/[\u0E00-\u0E7F]/.test(stripped) ? stripped : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      onCancel={(event) => {
        event.preventDefault();
        if (recording) setRecording(false);
        else onClose();
      }}
    >
      <div
        className="modal-box w-[min(380px,calc(100vw-2rem))] p-5"
        aria-labelledby="hotkey-modal-title"
        aria-describedby="hotkey-modal-help"
      >
        <h3 id="hotkey-modal-title" className="text-base font-semibold">
          คีย์ลัด {modeName}
        </h3>
        <p id="hotkey-modal-help" className="mt-1 text-[13px] leading-relaxed text-base-content/65">
          กด “เปลี่ยน” แล้วกดคีย์ลัดชุดใหม่ จากนั้นบันทึก
        </p>
        <div className="mt-4 flex min-h-12 flex-wrap items-center gap-1.5 rounded-lg border border-base-300 bg-base-200 px-3 py-3">
          {recording ? (
            <span className="text-xs text-base-content/65">กดปุ่มที่ต้องการ (Esc ยกเลิก)</span>
          ) : (
            <HotkeyBadges hotkey={value} />
          )}
        </div>
        {saveError && (
          <div role="alert" className="mt-3 text-xs text-error">
            {saveError}
          </div>
        )}
        <div className="modal-action mt-5">
          <button type="button" className={BTN} onClick={onClose}>
            ยกเลิก
          </button>
          {allowClear && value.trim() && (
            <button
              type="button"
              className={`${BTN} text-error`}
              disabled={recording || saving}
              onClick={() => {
                setRecording(false);
                setValue("");
              }}
            >
              ล้างคีย์ลัด
            </button>
          )}
          <button
            type="button"
            className={BTN}
            disabled={recording || saving}
            onClick={() => setRecording(true)}
          >
            {recording ? "รอ..." : "เปลี่ยน"}
          </button>
          <button
            type="button"
            className={BTN_PRIMARY}
            disabled={recording || saving || (!allowClear && !value.trim())}
            onClick={() => void save()}
          >
            {saving ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

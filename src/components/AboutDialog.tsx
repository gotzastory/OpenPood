import { useEffect, useRef, useState } from "react";
import { BTN } from "../lib/uiClasses";

/** Help → "เกี่ยวกับ OpenPood": app name, version, and where data lives. */
export function AboutDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [version, setVersion] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    let active = true;
    void window.typeless.getUpdateStatus()
      .then((status) => { if (active) setVersion(status.currentVersion); })
      .catch(() => undefined);
    return () => {
      active = false;
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="about-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-box w-[min(360px,calc(100vw-2rem))] p-5">
        <div className="flex items-center gap-3">
          <img src="./brand/openpood-symbol.png" alt="" aria-hidden="true" width={32} height={32} />
          <div>
            <h3 id="about-title" className="text-base font-semibold">OpenPood</h3>
            <p className="text-xs text-secondary">
              {version ? `เวอร์ชัน ${version}` : "กำลังโหลดเวอร์ชัน…"}
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-secondary">
          พูดให้เป็นข้อความบน Windows กดปุ่มลัด พูด แล้ว OpenPood จะวางข้อความให้ตรง cursor
          · ค่าตั้งและประวัติเก็บในเครื่องนี้
        </p>
        <div className="modal-action mt-5">
          <button type="button" className={BTN} autoFocus onClick={onClose}>
            ปิด
          </button>
        </div>
      </div>
    </dialog>
  );
}

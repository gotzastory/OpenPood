import { Fragment, useEffect, useRef } from "react";
import type { ReleaseNotes } from "../lib/releaseNotes";
import { BTN } from "../lib/uiClasses";
import { versionLabel } from "./UpdatePanel";

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded bg-base-200 px-1 py-0.5 font-mono text-xs text-base-content"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export function WhatsNewDialog({
  version,
  notes,
  onShown,
  onClose,
}: {
  version: string;
  notes: ReleaseNotes;
  onShown: () => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onShownRef = useRef(onShown);
  onShownRef.current = onShown;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    onShownRef.current();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="whats-new-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-box w-[min(480px,calc(100vw-2rem))] p-5">
        <div className="flex items-center gap-3">
          <img src="./brand/openpood-symbol.png" alt="" aria-hidden="true" width={32} height={32} />
          <h3 id="whats-new-title" className="text-base font-semibold">
            อัปเดตเป็น {versionLabel(version)} แล้ว — มีอะไรใหม่
          </h3>
        </div>
        <div className="mt-4 max-h-[60vh] overflow-y-auto dashboard-scrollbar space-y-4">
          {notes.sections.map((section) => (
            <section key={section.title}>
              <h4 className="text-sm font-semibold">{section.title}</h4>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-secondary">
                {section.items.map((item, idx) => (
                  <li key={idx}>
                    {item.label ? (
                      <>
                        <strong className="text-base-content">{item.label}:</strong>{" "}
                        {renderInlineCode(item.text)}
                      </>
                    ) : (
                      renderInlineCode(item.text)
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="modal-action mt-5">
          <button type="button" className={BTN} autoFocus onClick={onClose}>
            ปิด
          </button>
        </div>
      </div>
    </dialog>
  );
}

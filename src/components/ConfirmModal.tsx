import { useEffect, useId, useRef, type RefObject } from "react";
import { BTN, BTN_PRIMARY } from "../lib/uiClasses";

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "accent";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function shouldDismissOnBackdropClick(
  isBackdropTarget: boolean,
  busy: boolean,
): boolean {
  return isBackdropTarget && !busy;
}

export function handleConfirmModalKeyDown(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "metaKey" | "preventDefault">,
  busy: boolean,
  onCancel: () => void,
): boolean {
  if (
    event.key === "Escape" &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey &&
    !busy
  ) {
    event.preventDefault();
    onCancel();
    return true;
  }
  return false;
}

export function ConfirmModalView({
  title,
  description,
  confirmLabel = "ยืนยัน",
  cancelLabel = "ยกเลิก",
  tone = "danger",
  busy = false,
  titleId,
  descId,
  cancelBtnRef,
  onConfirm,
  onCancel,
}: Omit<ConfirmModalProps, "open"> & {
  titleId: string;
  descId: string;
  cancelBtnRef?: RefObject<HTMLButtonElement | null>;
}) {
  const confirmClass =
    tone === "danger"
      ? "btn btn-error btn-sm gap-1.5 font-normal [&_svg]:h-3.5 [&_svg]:w-3.5"
      : BTN_PRIMARY;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (shouldDismissOnBackdropClick(event.target === event.currentTarget, busy)) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="w-[min(400px,calc(100vw-2rem))] rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl"
      >
        <h3 id={titleId} className="text-base font-semibold text-base-content">
          {title}
        </h3>
        <p id={descId} className="mt-1.5 text-[13px] leading-relaxed text-secondary">
          {description}
        </p>
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            ref={cancelBtnRef}
            type="button"
            className={BTN}
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={confirmClass}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy && <span className="loading loading-spinner loading-xs" aria-hidden="true" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  busy = false,
  onCancel,
  ...rest
}: ConfirmModalProps) {
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      handleConfirmModalKeyDown(event, busy, onCancel);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <ConfirmModalView
      {...rest}
      busy={busy}
      titleId={titleId}
      descId={descId}
      cancelBtnRef={cancelBtnRef}
      onCancel={onCancel}
    />
  );
}

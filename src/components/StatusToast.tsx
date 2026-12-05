export function StatusToast({
  text,
  kind,
  raised = false,
  align = "end",
}: {
  text: string;
  kind: "idle" | "success" | "error";
  /** Lift the toast above a sticky bottom action bar (Settings). */
  raised?: boolean;
  /**
   * "center" keeps the toast away from controls in the rightmost column,
   * such as the History copy buttons.
   */
  align?: "end" | "center";
}) {
  if (!text) return null;
  const tone =
    kind === "success" ? "alert-success" : kind === "error" ? "alert-error" : "alert-info";
  // Bottom placement keeps the toast clear of page-header actions such as "ล้างประวัติ".
  // pointer-events-none lets clicks pass through if it ever sits over a control.
  const position = align === "center" ? "toast-center" : "toast-end";
  return (
    <div className={`toast ${position} toast-bottom pointer-events-none z-50 ${raised ? "bottom-20" : ""}`}>
      <div role="status" aria-live="polite" className={`alert alert-soft ${tone} text-sm`}>
        {kind === "idle" && <span className="loading loading-spinner loading-sm" aria-hidden="true" />}
        <span>{text}</span>
      </div>
    </div>
  );
}

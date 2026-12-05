import { icons } from "../lib/icons";
import { Icon } from "./Icon";
import type { HistoryEntry } from "../types";

export function HistoryEntryCard({
  entry,
  copied,
  onCopy,
}: {
  entry: HistoryEntry;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <tr>
      <td className="whitespace-nowrap align-top text-xs text-secondary">
        {new Date(entry.timestamp).toLocaleString("th-TH")}
      </td>
      <td className="min-w-32 whitespace-pre-wrap break-words align-top text-sm leading-5">
        {entry.text || <i>(ว่าง)</i>}
      </td>
      <td className="max-w-32 align-top text-xs break-words text-secondary">
        {entry.model || "ไม่ระบุโมเดล"}
      </td>
      <td className="whitespace-nowrap align-top text-xs tabular-nums text-secondary">{entry.wordCount}</td>
      <td className="whitespace-nowrap align-top text-xs tabular-nums text-secondary">
        {(entry.durationMs / 1000).toFixed(1)} วิ
      </td>
      {/* Icon-only so the action column stays narrow and visible at the 760px minimum window. */}
      <td className="w-px whitespace-nowrap align-top text-right">
        {/* tooltip-top sits above the button and history-copy-tip right-aligns a short, small
            bubble, so it stays inside the action column and never covers the duration
            column or its header. The copied state shows as the green check, the toast,
            and the aria-label. */}
        <div className="history-copy-tip tooltip tooltip-top" data-tip="คัดลอก">
          <button
            type="button"
            className={`btn btn-ghost btn-sm btn-square ${copied ? "text-success" : ""}`}
            aria-label={copied ? "คัดลอกข้อความแล้ว" : "คัดลอกข้อความ"}
            onClick={onCopy}
          >
            <Icon svg={copied ? icons.check : icons.copy} />
          </button>
        </div>
      </td>
    </tr>
  );
}

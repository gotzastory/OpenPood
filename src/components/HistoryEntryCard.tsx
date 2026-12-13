import { icons } from "../lib/icons";
import { Icon } from "./Icon";
import type { HistoryEntry } from "../types";

/**
 * One history entry as a card row (Figma Desktop 02 · History):
 * a 120px time column (time + day label), the text with model · words · seconds,
 * and a copy button that turns into an accent "คัดลอกแล้ว" pill after a copy.
 */
export function HistoryEntryCard({
  entry,
  dayLabel,
  copied,
  onCopy,
  onDelete,
}: {
  entry: HistoryEntry;
  dayLabel: string;
  copied: boolean;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const date = new Date(entry.timestamp);
  return (
    <li
      className={`history-entry flex items-start gap-4 rounded-lg border bg-base-100 px-5 py-4 transition-colors motion-reduce:transition-none ${
        copied ? "border-primary" : "border-base-300"
      }`}
    >
      <div className="history-entry-time flex shrink-0 flex-col gap-0.5">
        <time className="text-sm font-semibold tabular-nums" dateTime={date.toISOString()}>
          {date.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}
        </time>
        <span className="text-xs text-secondary">{dayLabel}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
          {entry.text || <i className="text-secondary">(ว่าง)</i>}
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-secondary">
          <span className="font-mono font-medium break-all text-primary">{entry.model || "ไม่ระบุโมเดล"}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{entry.wordCount} คำ</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{(entry.durationMs / 1000).toFixed(1)} วิ</span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          className={`btn btn-sm shrink-0 gap-1.5 ${
            copied ? "history-copied-pill btn-ghost" : "btn-ghost btn-square"
          }`}
          aria-label={copied ? "คัดลอกข้อความแล้ว" : "คัดลอกข้อความ"}
          title="คัดลอก"
          onClick={onCopy}
        >
          <Icon svg={copied ? icons.check : icons.copy} />
          {copied && <span className="text-xs font-medium">คัดลอกแล้ว</span>}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-square shrink-0 text-secondary hover:text-error"
          aria-label="ลบรายการนี้"
          title="ลบ"
          onClick={onDelete}
        >
          <Icon svg={icons.trash} />
        </button>
      </div>
    </li>
  );
}

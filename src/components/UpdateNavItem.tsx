import { useEffect, useState } from "react";
import { icons } from "../lib/icons";
import type { UpdateStatus } from "../lib/updateTypes";
import { versionLabel } from "./UpdatePanel";

export type UpdateActionKind = "download" | "install" | null;

export interface SidebarUpdateView {
  ver: string;
  title: string;
  dotClass: "status-success" | "status-info" | "status-error";
  buttonLabel: string | null;
  buttonDisabled: boolean;
  actionKind: UpdateActionKind;
  actionDisabled: boolean;
  tooltip: string;
  percent: number;
}

/**
 * Show the sidebar update card only when an update is actionable
 * (`available`, `downloading`, `downloaded`, `installing`, or `error` with a known target version).
 */
export function isActionableUpdate(status: UpdateStatus | null): status is UpdateStatus {
  if (!status) return false;
  return (
    status.phase === "available" ||
    status.phase === "downloading" ||
    status.phase === "downloaded" ||
    status.phase === "installing" ||
    (status.phase === "error" && Boolean(status.version))
  );
}

export function getSidebarUpdateView(status: UpdateStatus, pending: boolean): SidebarUpdateView {
  const ver = status.version ? versionLabel(status.version) : versionLabel(status.currentVersion);
  const percent = Math.max(0, Math.min(100, Math.round(status.percent ?? 0)));

  if (status.phase === "downloading") {
    return {
      ver,
      title: "มีเวอร์ชันใหม่",
      dotClass: "status-info",
      buttonLabel: null,
      buttonDisabled: true,
      actionKind: null,
      actionDisabled: true,
      tooltip: `กำลังดาวน์โหลด ${ver} (${percent}%)`,
      percent,
    };
  }

  if (status.phase === "downloaded") {
    const blocked = pending || status.busy;
    return {
      ver,
      title: "มีเวอร์ชันใหม่",
      dotClass: "status-success",
      buttonLabel: "ติดตั้งและเปิดใหม่",
      buttonDisabled: blocked,
      actionKind: "install",
      actionDisabled: blocked,
      tooltip: `พร้อมติดตั้ง ${ver} · คลิกเพื่อเปิดใหม่`,
      percent: 100,
    };
  }

  if (status.phase === "installing") {
    return {
      ver,
      title: "กำลังติดตั้ง",
      dotClass: "status-info",
      buttonLabel: null,
      buttonDisabled: true,
      actionKind: null,
      actionDisabled: true,
      tooltip: `กำลังติดตั้ง ${ver}…`,
      percent: 100,
    };
  }

  if (status.phase === "error") {
    return {
      ver,
      title: "ดาวน์โหลดไม่สำเร็จ",
      dotClass: "status-error",
      buttonLabel: "ลองดาวน์โหลดใหม่",
      buttonDisabled: pending,
      actionKind: "download",
      actionDisabled: pending,
      tooltip: `มีเวอร์ชันใหม่ ${ver} · คลิกเพื่ออัปเดต`,
      percent,
    };
  }

  return {
    ver,
    title: "มีเวอร์ชันใหม่",
    dotClass: "status-success",
    buttonLabel: "ดาวน์โหลดและอัปเดต",
    buttonDisabled: pending,
    actionKind: "download",
    actionDisabled: pending,
    tooltip: `มีเวอร์ชันใหม่ ${ver} · คลิกเพื่ออัปเดต`,
    percent,
  };
}

interface UpdateNavItemProps {
  collapsed?: boolean;
}

export function UpdateNavItem({ collapsed = false }: UpdateNavItemProps) {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [pending, setPending] = useState(false);
  const [bridgeError, setBridgeError] = useState("");

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.typeless?.getUpdateStatus !== "function") {
      return;
    }
    let active = true;
    let receivedEvent = false;
    const unsubscribe = window.typeless.onUpdateStatus((next) => {
      receivedEvent = true;
      if (active) {
        setStatus(next);
        setBridgeError("");
      }
    });
    void window.typeless
      .getUpdateStatus()
      .then((next) => {
        if (active && !receivedEvent) setStatus(next);
      })
      .catch(() => {
        // Silent in sidebar if status fetch fails; Settings UpdatePanel reports details.
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (!isActionableUpdate(status)) return null;

  const view = getSidebarUpdateView(status, pending);

  const run = async (action: () => Promise<UpdateStatus>) => {
    setPending(true);
    setBridgeError("");
    try {
      setStatus(await action());
    } catch {
      setBridgeError("ดำเนินการไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setPending(false);
    }
  };

  const handleAction = () => {
    if (view.actionDisabled || !view.actionKind) return;
    if (view.actionKind === "download") {
      void run(() => window.typeless.downloadUpdate());
    } else if (view.actionKind === "install") {
      void run(() => window.typeless.installUpdate());
    }
  };

  if (collapsed) {
    return (
      <li className="tooltip tooltip-right" data-tip={view.tooltip}>
        <button
          type="button"
          className="flex w-full cursor-pointer items-center gap-3 text-left text-sm font-normal text-secondary"
          disabled={view.actionDisabled}
          aria-label={view.tooltip}
          onClick={handleAction}
        >
          <span className="relative" aria-hidden="true">
            <span className="flex items-center justify-center" dangerouslySetInnerHTML={{ __html: icons.download }} />
            <span className={`sidebar-update-dot status ${view.dotClass}`} />
          </span>
          <span className="sr-only">{view.tooltip}</span>
        </button>
      </li>
    );
  }

  return (
    <li className="sidebar-update-item">
      <div className="sidebar-update-wrap">
        <div className="sidebar-update-card" role="region" aria-label="อัปเดตแอป">
          <div className="sidebar-update-head">
            <span className={`status ${view.dotClass} shrink-0`} aria-hidden="true" />
            <span className="min-w-0 truncate font-medium text-base-content">{view.title}</span>
            <span className="ml-auto shrink-0 font-mono text-[11px] text-secondary">{view.ver}</span>
          </div>
          {status.phase === "downloading" && (
            <div className="space-y-1">
              <progress
                className="progress progress-primary h-1.5 w-full"
                max={100}
                value={view.percent}
                aria-label="ความคืบหน้าดาวน์โหลด"
              />
              <p className="text-[11px] tabular-nums text-secondary">กำลังดาวน์โหลด… {view.percent}%</p>
            </div>
          )}
          {status.phase === "installing" && (
            <div className="flex items-center gap-1.5 text-[11px] text-secondary">
              <span className="loading loading-spinner loading-xs" aria-hidden="true" />
              <span>แอปจะปิดและเปิดใหม่…</span>
            </div>
          )}
          {(bridgeError || (status.phase === "error" && status.error)) && (
            <p role="alert" className="break-words text-[11px] leading-snug text-error">
              {bridgeError || status.error}
            </p>
          )}
          {view.buttonLabel && (
            <button
              type="button"
              className="btn btn-primary btn-xs w-full rounded-lg font-medium"
              disabled={view.buttonDisabled}
              title={status.busy && status.phase === "downloaded" ? "รอให้การอัดเสียงหรือถอดเสียงเสร็จก่อนติดตั้ง" : undefined}
              onClick={handleAction}
            >
              {pending && <span className="loading loading-spinner loading-xs" aria-hidden="true" />}
              <span>{view.buttonLabel}</span>
            </button>
          )}
          {status.busy && status.phase === "downloaded" && (
            <p className="text-[11px] leading-snug text-secondary">รอให้งานอัด/ถอดเสียงเสร็จก่อนติดตั้ง</p>
          )}
        </div>
      </div>
    </li>
  );
}

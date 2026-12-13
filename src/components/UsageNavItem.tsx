import { useEffect, useRef, useState } from "react";
import { DashboardNavItem } from "./DashboardNavItem";
import { icons } from "../lib/icons";
import { BTN } from "../lib/uiClasses";
import { creditHeadline, formatCredits, isUsageFresh, type CachedUsage } from "../lib/credits";
import type { UsageResult } from "../types";

export { formatCredits };

const PANEL_ID = "usage-panel";

// The item remounts on every page switch; this keeps the app-start fetch for a few minutes.
let cachedUsage: CachedUsage | null = null;

interface UsageNavItemProps {
  /** Icon-only rail: the click opens the sidebar first, then the panel. */
  collapsed?: boolean;
  onExpandSidebar?: () => void;
}

/**
 * Sidebar credit card (Figma "เครดิตคงเหลือ" card) for OpenRouter; renders nothing for other providers.
 * Until a real amount arrives (loading, no key, fetch error) and in the icon rail it stays the
 * plain "เครดิต" row, so the card never shows a placeholder number.
 */
export function UsageNavItem({ collapsed = false, onExpandSidebar }: UsageNavItemProps = {}) {
  const fresh = isUsageFresh(cachedUsage, Date.now()) ? cachedUsage : null;
  const [result, setResult] = useState<UsageResult | null>(fresh?.result ?? null);
  const [loading, setLoading] = useState(fresh === null);
  const [open, setOpen] = useState(false);

  const latestRequest = useRef(0);

  const load = (force: boolean) => {
    if (!force && isUsageFresh(cachedUsage, Date.now())) {
      setResult(cachedUsage.result);
      setLoading(false);
      return;
    }
    // A provider switch can overlap a refresh; only the newest response counts.
    const request = ++latestRequest.current;
    setLoading(true);
    void window.typeless.getUsage()
      .catch((): UsageResult => ({ ok: false, error: "โหลด usage ไม่สำเร็จ" }))
      .then((next) => {
        if (request !== latestRequest.current) return;
        cachedUsage = { result: next, at: Date.now() };
        setResult(next);
        setLoading(false);
      });
  };
  useEffect(() => {
    load(false);
    return window.typeless.onProviderChanged(() => load(true));
  }, []);

  if (!loading && result === null) return null;

  const usage = result?.ok ? result.usage : null;
  const headline = usage ? creditHeadline(usage) : null;
  const rows: [string, number][] = usage
    ? [["วันนี้", usage.daily], ["7 วันล่าสุด", usage.weekly], ["เดือนนี้", usage.monthly]]
    : [];

  const showPanel = open && !collapsed;
  const showCard = !collapsed && headline !== null;

  const refreshButton = (
    <div className="tooltip tooltip-left" data-tip="รีเฟรช">
      <button
        type="button"
        className={`${BTN} btn-ghost btn-square btn-xs -my-1 text-base-content/65`}
        onClick={() => load(true)}
        disabled={loading}
        aria-label="รีเฟรช"
      >
        {loading ? (
          <span className="loading loading-spinner loading-xs" aria-hidden="true" />
        ) : (
          <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: icons.refresh }} />
        )}
      </button>
    </div>
  );

  return (
    <li
      className={collapsed ? "tooltip tooltip-right" : showCard ? "sidebar-credit-item" : undefined}
      data-tip={collapsed ? (headline ? `${headline.label} ${formatCredits(headline.value)}` : "เครดิต") : undefined}
    >
      {showCard ? (
        // Wrapped so the sidebar's fixed-height row rules (.menu > li > button) skip the card.
        <div className="sidebar-credit-wrap">
          <button
            type="button"
            className="sidebar-credit-card"
            aria-expanded={showPanel}
            aria-controls={PANEL_ID}
            onClick={() => setOpen((current) => !current)}
          >
            <span className="sidebar-credit-head">
              <span aria-hidden="true" className="sidebar-credit-icon" dangerouslySetInnerHTML={{ __html: icons.wallet }} />
              <span className="min-w-0 truncate">{headline.label}</span>
              <span className="sidebar-credit-provider">OpenRouter</span>
            </span>
            <span className="sidebar-credit-amount">{formatCredits(headline.value)}</span>
          </button>
        </div>
      ) : (
        <DashboardNavItem
          label="เครดิต"
          icon={icons.wallet}
          active={false}
          collapsed={collapsed}
          expanded={showPanel}
          controls={PANEL_ID}
          onSelect={() => {
            if (collapsed) {
              onExpandSidebar?.();
              setOpen(true);
            } else {
              setOpen((current) => !current);
            }
          }}
          trailing={
            <span className="ml-auto flex items-center gap-1 text-xs tabular-nums">
              {loading ? "..." : null}
              <span
                aria-hidden="true"
                className={`transition-transform motion-reduce:transition-none [&_svg]:h-3.5 [&_svg]:w-3.5 ${open ? "rotate-180" : ""}`}
                dangerouslySetInnerHTML={{ __html: icons.chevronDown }}
              />
            </span>
          }
        />
      )}
      {showPanel && (
        <div className="menu-title block w-full min-w-0 px-1 py-1 font-normal normal-case whitespace-normal">
        <div id={PANEL_ID} className="w-full min-w-0 rounded-xl border border-base-300 bg-base-100 p-3 text-xs font-normal normal-case whitespace-normal text-base-content">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 text-base-content/65">{showCard ? "การใช้งาน" : "เครดิต OpenRouter"}</p>
            {refreshButton}
          </div>
          {result && !result.ok && <p role="alert" className="mt-1 break-words leading-relaxed text-error">{result.error}</p>}
          {usage && (
            <dl className="mt-2 space-y-1.5">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2">
                  <dt className="text-base-content/65">{label}</dt>
                  <dd className="font-semibold tabular-nums text-base-content">{formatCredits(value)}</dd>
                </div>
              ))}
              {usage.keyLimitRemaining !== null && (
                <div className="flex justify-between gap-2">
                  <dt className="text-base-content/65">วงเงิน key เหลือ</dt>
                  <dd className="font-semibold tabular-nums text-base-content">{formatCredits(usage.keyLimitRemaining)}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
        </div>
      )}
    </li>
  );
}

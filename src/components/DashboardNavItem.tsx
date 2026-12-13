import type { ReactNode } from "react";

interface DashboardNavItemProps {
  label: string;
  icon: string;
  active: boolean;
  pressed?: boolean;
  /** Set for disclosure items; `controls` is the id of the panel they open. */
  expanded?: boolean;
  controls?: string;
  trailing?: ReactNode;
  /** Icon-only rail: the label stays for screen readers, the tooltip shows it. */
  collapsed?: boolean;
  onSelect: () => void;
}

const CLASS_NAME =
  "flex items-center w-full cursor-pointer gap-3 text-left text-sm font-normal text-secondary";

export function DashboardNavItem({
  label,
  icon,
  active,
  pressed,
  expanded,
  controls,
  trailing,
  collapsed,
  onSelect,
}: DashboardNavItemProps) {
  return (
    <button
      type="button"
      className={`${CLASS_NAME}${active ? " menu-active font-semibold" : ""}`}
      data-active={active}
      aria-current={active ? "page" : undefined}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onSelect}
    >
      <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} />
      <span className={collapsed ? "sr-only" : undefined}>{label}</span>
      {!collapsed && trailing}
    </button>
  );
}

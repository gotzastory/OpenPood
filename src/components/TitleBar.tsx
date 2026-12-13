import { useEffect, useState } from "react";
import { windowControls } from "../lib/windowControls";
import type { AppMenuAction, AppMenuContext } from "../lib/appMenu";
import { AppMenu } from "./AppMenu";
import { icons } from "../lib/icons";
import "../styles/titlebar.css";

// Custom title bar for frameless Electron window: 40px strip above the sidebar
// and the content. The strip drags the window via -webkit-app-region: drag;
// double-click on non-button areas maximizes / restores.

const SVG = 'xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" aria-hidden="true"';
const ICONS = {
  minimize: `<svg ${SVG} width="10" height="10" viewBox="0 0 10 10" stroke-width="1"><path d="M0 5h10"/></svg>`,
  maximize: `<svg ${SVG} width="10" height="10" viewBox="0 0 10 10" stroke-width="1"><rect x=".5" y=".5" width="9" height="9" rx="1"/></svg>`,
  restore: `<svg ${SVG} width="10" height="10" viewBox="0 0 10 10" stroke-width="1"><rect x=".5" y="2.5" width="7" height="7" rx="1"/><path d="M2.5 2.5v-1a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1"/></svg>`,
  close: `<svg ${SVG} width="10" height="10" viewBox="0 0 10 10" stroke-width="1"><path d="M0 0l10 10M10 0L0 10"/></svg>`,
};

export interface TitleBarProps {
  /**
   * The hamburger app menu (Figma "Menu open"). Omit on surfaces without it
   * (onboarding). Window actions (File) are handled here; the rest go to onAction.
   */
  menu?: {
    context: Omit<AppMenuContext, "editable" | "hasSelection" | "maximized">;
    onAction: (action: AppMenuAction) => void;
  };
  /** Sidebar toggle next to the menu button; `controls` is the sidebar's id. */
  sidebar?: { collapsed: boolean; controls: string; onToggle: () => void };
}

function Glyph({ svg }: { svg: string }) {
  return <span className="titlebar-glyph" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function TitleBar({ menu, sidebar }: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);
  const [active, setActive] = useState(true);

  useEffect(() => {
    let alive = true;
    const syncMaximized = () => {
      void windowControls.isMaximized().then((value) => {
        if (alive) setMaximized(value);
      });
    };
    const onFocus = () => setActive(true);
    const onBlur = () => setActive(false);
    syncMaximized();
    setActive(document.hasFocus());
    const unsubscribeMaximized = windowControls.onMaximizedChanged((value) => {
      if (alive) setMaximized(value);
    });
    window.addEventListener("resize", syncMaximized);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    return () => {
      alive = false;
      unsubscribeMaximized();
      window.removeEventListener("resize", syncMaximized);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <header
      className="titlebar"
      data-active={active}
      aria-label="แถบชื่อหน้าต่าง"
      onDoubleClick={(event) => {
        if ((event.target as HTMLElement | null)?.closest("button")) return;
        windowControls.toggleMaximize();
      }}
    >
      {menu && (
        <AppMenu
          context={{ ...menu.context, maximized }}
          onAction={(action) => {
            if (action === "minimize") windowControls.minimize();
            else if (action === "toggleMaximize") windowControls.toggleMaximize();
            else if (action === "hideToTray") windowControls.close();
            else menu.onAction(action);
          }}
        />
      )}
      {sidebar && (
        <button
          type="button"
          className="titlebar-btn titlebar-menu titlebar-sidebar"
          aria-label={sidebar.collapsed ? "ขยายแถบด้านข้าง" : "ยุบแถบด้านข้าง"}
          title={sidebar.collapsed ? "ขยายแถบด้านข้าง" : "ยุบแถบด้านข้าง"}
          aria-expanded={!sidebar.collapsed}
          aria-controls={sidebar.controls}
          onClick={sidebar.onToggle}
        >
          <Glyph svg={icons.panelLeft} />
        </button>
      )}
      <div className={`titlebar-brand${menu || sidebar ? "" : " titlebar-brand-solo"}`}>
        <img src="./brand/openpood-symbol.png" alt="" aria-hidden="true" width={16} height={16} />
        <span>OpenPood</span>
      </div>
      <div className="titlebar-drag" />
      <div className="titlebar-controls">
        <button
          type="button"
          className="titlebar-btn titlebar-ctl"
          aria-label="ย่อหน้าต่าง"
          title="ย่อ"
          onClick={windowControls.minimize}
        >
          <Glyph svg={ICONS.minimize} />
        </button>
        <button
          type="button"
          className="titlebar-btn titlebar-ctl"
          aria-label={maximized ? "คืนขนาดหน้าต่าง" : "ขยายหน้าต่าง"}
          title={maximized ? "คืนขนาด" : "ขยาย"}
          onClick={windowControls.toggleMaximize}
        >
          <Glyph svg={maximized ? ICONS.restore : ICONS.maximize} />
        </button>
        <button
          type="button"
          className="titlebar-btn titlebar-ctl titlebar-close"
          aria-label="ปิดหน้าต่าง (ซ่อนไปที่ถาดระบบ)"
          title="ปิด"
          onClick={windowControls.close}
        >
          <Glyph svg={ICONS.close} />
        </button>
      </div>
    </header>
  );
}

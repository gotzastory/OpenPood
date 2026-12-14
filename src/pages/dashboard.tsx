import { Fragment, useEffect, useLayoutEffect, useState } from "react";
import { AboutDialog } from "../components/AboutDialog";
import { WhatsNewDialog } from "../components/WhatsNewDialog";
import { resolvePendingWhatsNew, type ReleaseNotes } from "../lib/releaseNotes";
import { DashboardNavItem } from "../components/DashboardNavItem";
import { TitleBar } from "../components/TitleBar";
import { UpdateNavItem } from "../components/UpdateNavItem";
import { UsageNavItem } from "../components/UsageNavItem";
import type { AppMenuAction } from "../lib/appMenu";
import { icons } from "../lib/icons";
import {
  isNarrowWindow,
  isSidebarCollapsed,
  readSidebarCollapsed,
  SIDEBAR_NARROW_QUERY,
  toggleSidebar,
  writeSidebarCollapsed,
  type SidebarState,
} from "../lib/sidebar";
import { resolveInitialTheme, THEME_STORAGE_KEY, type Theme } from "../lib/theme";
import { AppsPage } from "./apps";
import { DictionaryPage } from "./dictionary";
import { HistoryPage } from "./history";
import { HomePage } from "./home";
import { SettingsPage } from "./settings";
import type { DictionaryPrefill } from "../lib/dictionaryHelpers";

type Route = "/" | "/history" | "/dictionary" | "/apps" | "/settings";

const SIDEBAR_ID = "dashboard-sidebar";

const NAV_ITEMS: { route: Route; label: string; icon: string }[] = [
  { route: "/", label: "หน้าหลัก", icon: icons.home },
  { route: "/history", label: "ประวัติการถอดเสียง", icon: icons.history },
  { route: "/dictionary", label: "คำศัพท์", icon: icons.book },
  { route: "/apps", label: "แอป", icon: icons.apps },
];

export { resolveInitialTheme };

export function routeFromHash(hash: string): Route {
  const route = hash.replace(/^#/, "") || "/";
  if (
    route === "/history" ||
    route === "/dictionary" ||
    route === "/apps" ||
    route === "/settings"
  ) {
    return route;
  }
  return "/";
}

export function DashboardPage() {
  const [navigation, setNavigation] = useState(() => ({
    route: routeFromHash(location.hash),
    refreshKey: 0,
  }));

  useEffect(() => {
    const showCurrentRoute = () => {
      setNavigation((current) => ({
        route: routeFromHash(location.hash),
        refreshKey: current.refreshKey + 1,
      }));
    };
    const unsubscribe = window.typeless.onNavigate((route) => {
      const nextHash = `#${route}`;
      if (location.hash === nextHash) showCurrentRoute();
      else location.hash = route;
    });

    window.addEventListener("hashchange", showCurrentRoute);
    return () => {
      window.removeEventListener("hashchange", showCurrentRoute);
      unsubscribe();
    };
  }, []);

  const [theme, setTheme] = useState<Theme>(resolveInitialTheme);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Persistence is best-effort; the theme still applies for this session.
    }
  }, [theme]);

  const [sidebar, setSidebar] = useState<SidebarState>(() => ({
    stored: readSidebarCollapsed(),
    narrow: isNarrowWindow(),
    narrowOpen: false,
  }));
  const collapsed = isSidebarCollapsed(sidebar);

  useEffect(() => {
    const query = window.matchMedia?.(SIDEBAR_NARROW_QUERY);
    if (!query) return;
    const sync = () =>
      setSidebar((current) =>
        current.narrow === query.matches ? current : { ...current, narrow: query.matches, narrowOpen: false },
      );
    query.addEventListener?.("change", sync);
    window.addEventListener("resize", sync);
    sync();
    return () => {
      query.removeEventListener?.("change", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  const onToggleSidebar = () => {
    setSidebar((current) => {
      const next = toggleSidebar(current);
      if (next.stored !== current.stored) writeSidebarCollapsed(next.stored);
      return next;
    });
  };
  const expandSidebar = () => {
    if (collapsed) onToggleSidebar();
  };

  const [aboutOpen, setAboutOpen] = useState(false);
  const [whatsNew, setWhatsNew] = useState<{ version: string; notes: ReleaseNotes } | null>(null);
  const [dictionaryPrefill, setDictionaryPrefill] = useState<DictionaryPrefill | null>(null);

  useEffect(() => {
    let active = true;
    void resolvePendingWhatsNew(window.typeless).then((pending) => {
      if (active && pending) setWhatsNew(pending);
    });
    return () => {
      active = false;
    };
  }, []);

  const openDictionaryQuickFix = (text: string) => {
    setDictionaryPrefill({ text, mode: "fix" });
    location.hash = "/dictionary";
  };

  const onMenuAction = (action: AppMenuAction) => {
    if (action === "toggleSidebar") onToggleSidebar();
    else if (action === "toggleTheme") setTheme((current) => (current === "light" ? "dark" : "light"));
    else if (action === "about") setAboutOpen(true);
    else if (action.startsWith("go:")) location.hash = action.slice(3);
  };

  const navItem = (label: string, icon: string, active: boolean, onSelect: () => void, pressed?: boolean) => (
    <li className={collapsed ? "tooltip tooltip-right" : undefined} data-tip={collapsed ? label : undefined}>
      <DashboardNavItem
        label={label}
        icon={icon}
        active={active}
        pressed={pressed}
        collapsed={collapsed}
        onSelect={onSelect}
      />
    </li>
  );

  return (
    <div className="dashboard-shell flex h-screen flex-col bg-base-200 text-base-content">
      <TitleBar
        menu={{
          context: { sidebarCollapsed: collapsed, theme, route: navigation.route },
          onAction: onMenuAction,
        }}
        sidebar={{ collapsed, controls: SIDEBAR_ID, onToggle: onToggleSidebar }}
      />
      <div className="flex min-h-0 flex-1">
        <aside
          id={SIDEBAR_ID}
          className={`dashboard-sidebar flex shrink-0 flex-col border-r border-base-300 bg-base-200 ${collapsed ? "w-18" : "w-60"}`}
          data-collapsed={collapsed}
          aria-label="เมนูหลัก"
        >
          <ul className="menu menu-vertical w-full flex-1 gap-1 px-3 pt-3" aria-label="หน้าหลัก">
            {NAV_ITEMS.map((item) => (
              <Fragment key={item.route}>
                {navItem(item.label, item.icon, item.route === navigation.route, () => {
                  location.hash = item.route;
                })}
              </Fragment>
            ))}
          </ul>
          <ul className="menu menu-vertical mt-auto w-full gap-1 px-3 py-3" aria-label="เครื่องมือ">
            <UpdateNavItem collapsed={collapsed} />
            <UsageNavItem key={navigation.refreshKey} collapsed={collapsed} onExpandSidebar={expandSidebar} />
            {navItem(
              "ธีมมืด",
              theme === "light" ? icons.moon : icons.sun,
              false,
              () => {
                setTheme((current) => (current === "light" ? "dark" : "light"));
              },
              theme === "dark",
            )}
            {navItem("การตั้งค่า", icons.settings, navigation.route === "/settings", () => {
              location.hash = "/settings";
            })}
          </ul>
        </aside>
        <main
          className="dashboard-scrollbar min-w-0 flex-1 overflow-y-auto px-4 py-5 outline-none lg:px-8 lg:py-8"
          id="content"
          tabIndex={-1}
        >
          {navigation.route === "/" ? (
            <HomePage key={navigation.refreshKey} />
          ) : navigation.route === "/history" ? (
            <HistoryPage key={navigation.refreshKey} onQuickFix={openDictionaryQuickFix} />
          ) : navigation.route === "/dictionary" ? (
            <DictionaryPage
              key={navigation.refreshKey}
              prefill={dictionaryPrefill}
              onConsumePrefill={() => setDictionaryPrefill(null)}
            />
          ) : navigation.route === "/apps" ? (
            <AppsPage key={navigation.refreshKey} />
          ) : (
            <SettingsPage key={navigation.refreshKey} />
          )}
        </main>
      </div>
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
      {whatsNew && (
        <WhatsNewDialog
          version={whatsNew.version}
          notes={whatsNew.notes}
          onShown={() => {
            void window.typeless.ackWhatsNew(whatsNew.version).catch(() => undefined);
          }}
          onClose={() => setWhatsNew(null)}
        />
      )}
    </div>
  );
}

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import {
  buildAppMenu,
  isEditableElement,
  moveIndex,
  type AppMenuAction,
  type AppMenuContext,
  type AppMenuGroup,
} from "../lib/appMenu";
import { icons } from "../lib/icons";
import { windowControls } from "../lib/windowControls";
import type { WindowEditAction } from "../types";
import { Icon } from "./Icon";

// Title-bar menu (Figma "Desktop · Menu open"): the hamburger opens a small
// dropdown (File, Edit, View, Go, Help); each row opens a submenu to its right.
// The dropdown is portalled to <body> so it is not inside the title bar's
// drag region (a press on its padding must not start a window drag).

type Focus = { level: "top" | "sub"; index: number } | null;

const MENU_ICON = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke-width="1.4" stroke-linecap="round"><path d="M2 4h12M2 8h12M2 12h12"/></svg>`;

export interface AppMenuProps {
  context: Omit<AppMenuContext, "editable" | "hasSelection">;
  onAction: (action: AppMenuAction) => void;
}

const EDIT_ACTIONS = new Set<WindowEditAction>([
  "undo",
  "redo",
  "cut",
  "copy",
  "paste",
  "selectAll",
]);

function isEditAction(action: AppMenuAction): action is WindowEditAction {
  return EDIT_ACTIONS.has(action as WindowEditAction);
}

function selectionIn(element: Element | null): boolean {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    try {
      return element.selectionStart !== null && element.selectionStart !== element.selectionEnd;
    } catch {
      return false; // input types without selection support
    }
  }
  return (window.getSelection()?.toString().length ?? 0) > 0;
}

export function AppMenu({ context, onAction }: AppMenuProps) {
  const [open, setOpen] = useState(false);
  const [topIndex, setTopIndex] = useState(0);
  const [subOpen, setSubOpen] = useState<number | null>(null);
  const [focus, setFocus] = useState<Focus>(null);
  const [editState, setEditState] = useState({ editable: false, hasSelection: false });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const topRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const subRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Where focus was before the menu opened: Edit commands act on it.
  const editTarget = useRef<Element | null>(null);
  const groups: AppMenuGroup[] = buildAppMenu({ ...context, ...editState });

  const captureEditTarget = () => {
    const active = document.activeElement;
    editTarget.current = active && active !== document.body && active !== buttonRef.current ? active : null;
    setEditState({
      editable: isEditableElement(editTarget.current),
      hasSelection: selectionIn(editTarget.current),
    });
  };

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setSubOpen(null);
    setFocus(null);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  const openMenu = (withKeyboard: boolean) => {
    captureEditTarget();
    setOpen(true);
    setSubOpen(null);
    setTopIndex(0);
    // A mouse open leaves focus where it was (so Edit can act on it);
    // a keyboard open moves focus to the first row.
    setFocus(withKeyboard ? { level: "top", index: 0 } : null);
  };

  useLayoutEffect(() => {
    if (!focus) return;
    const target = focus.level === "top" ? topRefs.current[focus.index] : subRefs.current[focus.index];
    target?.focus();
  }, [focus, subOpen, open]);

  // Close on a press outside, on window blur, and on Escape (also when the
  // menu was opened with the mouse and focus stayed outside it).
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (panelRef.current?.contains(document.activeElement)) return; // rows handle their own keys
      if (event.key === "Escape") {
        event.preventDefault();
        close(false);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        // Opened with the mouse: the arrows still move into the menu.
        event.preventDefault();
        setFocus({ level: "top", index: 0 });
      }
    };
    const onBlur = () => close(false);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", onBlur);
    };
  }, [open, close]);

  const run = (action: AppMenuAction) => {
    const target = editTarget.current;
    close(false);
    if (isEditAction(action)) {
      // Edit commands go back to the element that had focus before the menu,
      // then run via native Electron webContents edit methods.
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
      windowControls.edit(action);
      return;
    }
    onAction(action);
  };

  const openSub = (index: number, focusFirst: boolean) => {
    setTopIndex(index);
    setSubOpen(index);
    const first = moveIndex(groups[index].items, -1, "first");
    setFocus(focusFirst && first >= 0 ? { level: "sub", index: first } : focus?.level === "top" ? { level: "top", index } : null);
  };

  const onTopKeyDown = (event: ReactKeyboardEvent, index: number) => {
    const move = { ArrowDown: "next", ArrowUp: "prev", Home: "first", End: "last" }[event.key] as
      | "next" | "prev" | "first" | "last" | undefined;
    if (move) {
      event.preventDefault();
      const next = moveIndex(groups, index, move);
      setTopIndex(next);
      setSubOpen(null);
      setFocus({ level: "top", index: next });
    } else if (event.key === "ArrowRight" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openSub(index, true);
    } else if (event.key === "Escape" || event.key === "ArrowLeft") {
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") {
      close(false);
    }
  };

  const onSubKeyDown = (event: ReactKeyboardEvent, index: number) => {
    if (subOpen === null) return;
    const items = groups[subOpen].items;
    const move = { ArrowDown: "next", ArrowUp: "prev", Home: "first", End: "last" }[event.key] as
      | "next" | "prev" | "first" | "last" | undefined;
    if (move) {
      event.preventDefault();
      setFocus({ level: "sub", index: moveIndex(items, index, move) });
    } else if (event.key === "ArrowLeft" || event.key === "Escape") {
      event.preventDefault();
      setSubOpen(null);
      setFocus({ level: "top", index: subOpen });
    } else if (event.key === "ArrowRight") {
      // Like a menu bar: move on to the next group's submenu.
      event.preventDefault();
      openSub(moveIndex(groups, subOpen, "next"), true);
    } else if (event.key === "Tab") {
      close(false);
    }
  };

  const activeGroup = subOpen === null ? null : groups[subOpen];

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="titlebar-btn titlebar-menu"
        aria-label="เมนูโปรแกรม"
        title="เมนู"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? "app-menu" : undefined}
        data-open={open}
        // Keep focus and text selection where they are, so Edit → Copy still works.
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          if (open) close(false);
          else openMenu(event.detail === 0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            openMenu(true);
          }
        }}
      >
        <span className="titlebar-glyph" dangerouslySetInnerHTML={{ __html: MENU_ICON }} />
      </button>
      {open &&
        createPortal(
          <div ref={panelRef} className="app-menu-layer">
            <div
              id="app-menu"
              role="menu"
              aria-label="เมนูโปรแกรม"
              aria-orientation="vertical"
              className="app-menu-panel"
              onMouseDown={(event) => event.preventDefault()}
            >
              {groups.map((group, index) => (
                <button
                  key={group.id}
                  ref={(node) => { topRefs.current[index] = node; }}
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={subOpen === index}
                  tabIndex={topIndex === index ? 0 : -1}
                  className="app-menu-item"
                  data-active={subOpen === index}
                  onMouseEnter={() => openSub(index, false)}
                  onClick={() => openSub(index, false)}
                  onKeyDown={(event) => onTopKeyDown(event, index)}
                >
                  <span className="app-menu-label">{group.label}</span>
                  <span className="app-menu-chevron" aria-hidden="true"><Icon svg={icons.chevronRight} /></span>
                </button>
              ))}
            </div>
            {activeGroup && subOpen !== null && (
              <div
                role="menu"
                aria-label={activeGroup.label}
                aria-orientation="vertical"
                className="app-menu-panel app-menu-sub"
                // Line the submenu's first row up with the row that opened it.
                style={{ top: `${Math.max(0, (topRefs.current[subOpen]?.offsetTop ?? 4) - 4)}px` }}
                onMouseDown={(event) => event.preventDefault()}
              >
                {activeGroup.items.map((item, index) => (
                  <button
                    key={item.action}
                    ref={(node) => { subRefs.current[index] = node; }}
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    disabled={item.disabled}
                    aria-disabled={item.disabled || undefined}
                    aria-current={item.current ? "page" : undefined}
                    className="app-menu-item"
                    onMouseEnter={(event) => {
                      if (!item.disabled) event.currentTarget.focus({ preventScroll: true });
                    }}
                    onClick={() => run(item.action)}
                    onKeyDown={(event) => onSubKeyDown(event, index)}
                  >
                    <span className="app-menu-check" aria-hidden="true">
                      {item.current ? <Icon svg={icons.check} /> : null}
                    </span>
                    <span className="app-menu-label">{item.label}</span>
                    {item.shortcut && <span className="app-menu-shortcut" aria-hidden="true">{item.shortcut}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

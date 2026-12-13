// Title-bar app menu (Figma "Desktop · Menu open", Menu Dropdown 14:1001).
// Top level: File, Edit, View, Go, Help; submenus expose the actions the app has.

export type AppMenuAction =
  | "minimize"
  | "toggleMaximize"
  | "hideToTray"
  | "undo"
  | "redo"
  | "cut"
  | "copy"
  | "paste"
  | "selectAll"
  | "toggleSidebar"
  | "toggleTheme"
  | "go:/"
  | "go:/history"
  | "go:/dictionary"
  | "go:/apps"
  | "go:/settings"
  | "about";

export interface AppMenuItem {
  action: AppMenuAction;
  label: string;
  /** Shown on the right, e.g. "Ctrl+Z". Display only; the app does not bind it here. */
  shortcut?: string;
  /** The current page in "Go". */
  current?: boolean;
  disabled?: boolean;
}

export interface AppMenuGroup {
  id: "file" | "edit" | "view" | "go" | "help";
  label: string;
  items: AppMenuItem[];
}

export interface AppMenuContext {
  sidebarCollapsed: boolean;
  theme: "light" | "dark";
  route: string;
  maximized: boolean;
  /** Something editable had focus when the menu opened (input, textarea, contenteditable). */
  editable: boolean;
  /** Text was selected when the menu opened. */
  hasSelection: boolean;
}

const PAGES: { route: "/" | "/history" | "/dictionary" | "/apps" | "/settings"; label: string }[] = [
  { route: "/", label: "หน้าหลัก" },
  { route: "/history", label: "ประวัติการถอดเสียง" },
  { route: "/dictionary", label: "คำศัพท์" },
  { route: "/apps", label: "แอป" },
  { route: "/settings", label: "การตั้งค่า" },
];

export function buildAppMenu(ctx: AppMenuContext): AppMenuGroup[] {
  return [
    {
      id: "file",
      label: "File",
      items: [
        { action: "minimize", label: "ย่อหน้าต่าง" },
        { action: "toggleMaximize", label: ctx.maximized ? "คืนขนาดหน้าต่าง" : "ขยายเต็มจอ" },
        { action: "hideToTray", label: "ซ่อนไปที่ถาดระบบ" },
      ],
    },
    {
      id: "edit",
      label: "Edit",
      items: [
        { action: "undo", label: "เลิกทำ", shortcut: "Ctrl+Z", disabled: !ctx.editable },
        { action: "redo", label: "ทำซ้ำ", shortcut: "Ctrl+Y", disabled: !ctx.editable },
        { action: "cut", label: "ตัด", shortcut: "Ctrl+X", disabled: !(ctx.editable && ctx.hasSelection) },
        { action: "copy", label: "คัดลอก", shortcut: "Ctrl+C", disabled: !ctx.hasSelection },
        { action: "paste", label: "วาง", shortcut: "Ctrl+V", disabled: !ctx.editable },
        { action: "selectAll", label: "เลือกทั้งหมด", shortcut: "Ctrl+A" },
      ],
    },
    {
      id: "view",
      label: "View",
      items: [
        { action: "toggleSidebar", label: ctx.sidebarCollapsed ? "ขยายแถบด้านข้าง" : "ยุบแถบด้านข้าง" },
        { action: "toggleTheme", label: ctx.theme === "dark" ? "ใช้ธีมสว่าง" : "ใช้ธีมมืด" },
      ],
    },
    {
      id: "go",
      label: "Go",
      items: PAGES.map((page) => ({
        action: `go:${page.route}` as AppMenuAction,
        label: page.label,
        current: page.route === ctx.route,
      })),
    },
    {
      id: "help",
      label: "Help",
      items: [{ action: "about", label: "เกี่ยวกับ OpenPood" }],
    },
  ];
}

/** Next enabled index for arrow keys / Home / End, wrapping around; -1 if none. */
export function moveIndex(
  items: readonly unknown[],
  from: number,
  move: "next" | "prev" | "first" | "last",
): number {
  const count = items.length;
  if (count === 0) return -1;
  const step = move === "next" || move === "first" ? 1 : -1;
  let index = move === "first" ? -1 : move === "last" ? count : from;
  for (let tries = 0; tries < count; tries += 1) {
    index = (index + step + count) % count;
    if (!(items[index] as { disabled?: boolean }).disabled) return index;
  }
  return -1;
}

/** True for a focused element that takes typed text. */
export function isEditableElement(element: Element | null): boolean {
  if (!element) return false;
  if (element instanceof HTMLTextAreaElement) return !element.readOnly && !element.disabled;
  if (element instanceof HTMLInputElement) {
    const textTypes = ["text", "search", "url", "email", "password", "tel", "number", ""];
    return textTypes.includes(element.type) && !element.readOnly && !element.disabled;
  }
  return (element as HTMLElement).isContentEditable === true;
}

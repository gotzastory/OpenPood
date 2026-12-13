import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  ConfirmModal,
  ConfirmModalView,
  handleConfirmModalKeyDown,
  shouldDismissOnBackdropClick,
  type ConfirmModalProps,
} from "./ConfirmModal";

function findElements(
  node: ReactNode,
  predicate: (el: ReactElement<Record<string, unknown>>) => boolean,
  out: ReactElement<Record<string, unknown>>[] = [],
): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, out);
    return out;
  }
  if (!isValidElement(node)) return out;
  const el = node as ReactElement<Record<string, unknown>>;
  if (predicate(el)) out.push(el);
  if (el.props.children !== undefined) {
    findElements(el.props.children as ReactNode, predicate, out);
  }
  return out;
}

describe("ConfirmModal", () => {
  const baseProps: ConfirmModalProps = {
    open: true,
    title: "ล้างประวัติทั้งหมด?",
    description: "ประวัติการถอดเสียงทั้งหมดจะถูกลบออกจากเครื่องและไม่สามารถกู้คืนได้",
    confirmLabel: "ล้างประวัติ",
    cancelLabel: "ยกเลิก",
    tone: "danger",
    onConfirm: () => {},
    onCancel: () => {},
  };

  it("renders nothing when closed", () => {
    const html = renderToStaticMarkup(
      createElement(ConfirmModal, { ...baseProps, open: false }),
    );
    expect(html).toBe("");
  });

  it("renders accessible dialog markup with danger and accent tones", () => {
    const dangerHtml = renderToStaticMarkup(createElement(ConfirmModal, baseProps));
    expect(dangerHtml).toContain('role="dialog"');
    expect(dangerHtml).toContain('aria-modal="true"');
    expect(dangerHtml).toContain("aria-labelledby=");
    expect(dangerHtml).toContain("aria-describedby=");
    expect(dangerHtml).toContain(baseProps.title);
    expect(dangerHtml).toContain(baseProps.description);
    expect(dangerHtml).toContain("btn-error");
    expect(dangerHtml).toContain("ยกเลิก");
    expect(dangerHtml).toContain("ล้างประวัติ");

    const accentHtml = renderToStaticMarkup(
      createElement(ConfirmModal, { ...baseProps, tone: "accent" }),
    );
    expect(accentHtml).toContain("btn-primary");
    expect(accentHtml).not.toContain("btn-error");
  });

  it("invokes onConfirm, onCancel, and backdrop dismissal handlers", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const tree = ConfirmModalView({
      title: baseProps.title,
      description: baseProps.description,
      confirmLabel: baseProps.confirmLabel,
      cancelLabel: baseProps.cancelLabel,
      tone: "danger",
      busy: false,
      titleId: "t1",
      descId: "d1",
      onConfirm,
      onCancel,
    });

    const buttons = findElements(tree, (el) => el.type === "button");
    expect(buttons).toHaveLength(2);
    (buttons[0].props.onClick as () => void)();
    expect(onCancel).toHaveBeenCalledTimes(1);
    (buttons[1].props.onClick as () => void)();
    expect(onConfirm).toHaveBeenCalledTimes(1);

    const backdropOnClick = tree.props.onClick as (ev: { target: object; currentTarget: object }) => void;
    const overlay = {};
    const inner = {};
    backdropOnClick({ target: inner, currentTarget: overlay });
    expect(onCancel).toHaveBeenCalledTimes(1);
    backdropOnClick({ target: overlay, currentTarget: overlay });
    expect(onCancel).toHaveBeenCalledTimes(2);

    const busyHtml = renderToStaticMarkup(
      createElement(ConfirmModal, { ...baseProps, busy: true, onConfirm, onCancel }),
    );
    expect((busyHtml.match(/disabled=""/g) ?? []).length).toBe(2);
    expect(shouldDismissOnBackdropClick(true, true)).toBe(false);
  });

  it("dismisses on Escape key unless busy or modified", () => {
    const onCancel = vi.fn();
    const preventDefault = vi.fn();

    expect(
      handleConfirmModalKeyDown(
        { key: "Escape", ctrlKey: false, altKey: false, metaKey: false, preventDefault },
        false,
        onCancel,
      ),
    ).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Ignored when busy
    expect(
      handleConfirmModalKeyDown(
        { key: "Escape", ctrlKey: false, altKey: false, metaKey: false, preventDefault },
        true,
        onCancel,
      ),
    ).toBe(false);
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Ignored for non-Escape keys or modified Escape
    expect(
      handleConfirmModalKeyDown(
        { key: "Enter", ctrlKey: false, altKey: false, metaKey: false, preventDefault },
        false,
        onCancel,
      ),
    ).toBe(false);
    expect(
      handleConfirmModalKeyDown(
        { key: "Escape", ctrlKey: true, altKey: false, metaKey: false, preventDefault },
        false,
        onCancel,
      ),
    ).toBe(false);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

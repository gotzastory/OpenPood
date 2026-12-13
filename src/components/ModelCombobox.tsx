import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { icons } from "../lib/icons";
import { FIELD_INPUT } from "../lib/uiClasses";

export interface ComboboxOption {
  id: string;
  name: string;
}

export interface ComboboxGroup {
  label: string;
  options: ComboboxOption[];
}

interface ModelComboboxProps {
  id: string;
  value: string;
  groups: ComboboxGroup[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  onChange: (nextValue: string) => void;
}

/**
 * Pure filter helper: matches option id or label case-insensitively.
 * When `query` equals an already-selected exact option id, returns all groups
 * so opening the dropdown lets the user browse or switch models without clearing first.
 */
export function filterComboboxGroups(
  groups: ComboboxGroup[],
  query: string,
  exactSelectedId?: string,
): ComboboxGroup[] {
  const q = query.trim().toLowerCase();
  if (!q || (exactSelectedId && q === exactSelectedId.trim().toLowerCase())) {
    return groups.filter((g) => g.options.length > 0);
  }
  return groups
    .map((group) => ({
      label: group.label,
      options: group.options.filter(
        (opt) =>
          opt.id.toLowerCase().includes(q) || opt.name.toLowerCase().includes(q),
      ),
    }))
    .filter((group) => group.options.length > 0);
}

export function ModelCombobox({
  id,
  value,
  groups,
  placeholder,
  disabled = false,
  ariaLabel,
  onChange,
}: ModelComboboxProps) {
  const [open, setOpen] = useState(false);
  const [hasTyped, setHasTyped] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const filteredGroups = useMemo(
    () => filterComboboxGroups(groups, hasTyped ? value : "", hasTyped ? undefined : value),
    [groups, value, hasTyped],
  );

  const flatOptions = useMemo(
    () => filteredGroups.flatMap((group) => group.options),
    [filteredGroups],
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (rootRef.current && target && !rootRef.current.contains(target)) {
        setOpen(false);
        setHasTyped(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const selectOption = (optionId: string) => {
    onChange(optionId);
    setOpen(false);
    setHasTyped(false);
    setActiveIndex(-1);
  };

  let runningIndex = 0;

  return (
    <div ref={rootRef} className="relative w-full">
      <div className={`${FIELD_INPUT} model-combobox-field flex items-center gap-1 pr-1.5`}>
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          className="min-w-0 grow border-0 bg-transparent text-sm shadow-none outline-none focus:outline-none focus-visible:outline-none"
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
              setHasTyped(false);
            }
          }}
          onChange={(event) => {
            onChange(event.target.value);
            setHasTyped(true);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              if (open) {
                event.preventDefault();
                setOpen(false);
                setHasTyped(false);
              }
              return;
            }
            if (event.key === "ArrowDown") {
              event.preventDefault();
              if (!open) {
                setOpen(true);
                setActiveIndex(0);
              } else if (flatOptions.length > 0) {
                setActiveIndex((prev) => (prev + 1) % flatOptions.length);
              }
              return;
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              if (open && flatOptions.length > 0) {
                setActiveIndex((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
              }
              return;
            }
            if (event.key === "Enter" && open && activeIndex >= 0 && flatOptions[activeIndex]) {
              event.preventDefault();
              selectOption(flatOptions[activeIndex].id);
            }
          }}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={open ? "ปิดรายการโมเดล" : "เปิดรายการโมเดล"}
          className="btn btn-ghost btn-xs btn-square shrink-0 text-secondary"
          onClick={() => {
            if (disabled) return;
            setOpen((current) => {
              const next = !current;
              if (next) setHasTyped(false);
              return next;
            });
          }}
        >
          <span
            aria-hidden="true"
            className={`inline-flex transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          >
            <Icon svg={icons.chevronDown} />
          </span>
        </button>
      </div>

      {open && !disabled && (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-base-300 bg-base-100 p-1.5 shadow-lg"
        >
          {filteredGroups.length === 0 ? (
            <div className="px-2.5 py-2 text-xs text-secondary">
              ไม่พบในรายการแนะนำ — กดใช้ชื่อโมเดลที่พิมพ์ ({value.trim() || "ว่าง"}) ได้เลย
            </div>
          ) : (
            filteredGroups.map((group) => (
              <div key={group.label} className="mb-1 last:mb-0">
                <div className="px-2.5 py-1 text-[11px] font-semibold text-secondary">
                  {group.label}
                </div>
                {group.options.map((option) => {
                  const idx = runningIndex++;
                  const isSelected = option.id === value.trim();
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`flex w-full flex-col items-start rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                        isSelected
                          ? "bg-primary/12 text-base-content"
                          : isActive
                            ? "bg-base-200 text-base-content"
                            : "hover:bg-base-200/80 text-base-content"
                      }`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseDown={(event) => {
                        // Prevent input blur before selection completes.
                        event.preventDefault();
                        selectOption(option.id);
                      }}
                    >
                      <span className="text-xs font-medium leading-snug">{option.name}</span>
                      <span className="font-mono text-[11px] text-secondary">{option.id}</span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

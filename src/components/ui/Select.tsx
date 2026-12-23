"use client";

import { Fragment, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/cx";
import { isPhone } from "@/lib/phone";
import { Icon, type IconName } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
  /** Heading the option sits under. Options of one group come one after another. */
  group?: string;
  /** Marks a choice that does something, such as opening a form. It stays in view at the end of the list. */
  icon?: IconName;
}

/**
 * A dropdown: a field that opens a list of options. Focus stays on the field while the list is open. Arrow keys,
 * Home and End move, typing jumps to a match, Enter or Space picks, and Escape closes only the list.
 * On phones the list is a bottom sheet with the field's label as its title.
 */
export interface SelectProps {
  id?: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  /** Shown while no option has the value. */
  placeholder?: string;
  /** 40px in forms, or 36px in toolbars and side panels. */
  size?: "md" | "sm";
  disabled?: boolean;
  /** Stops the form until something is picked. */
  required?: boolean;
  className?: string;
  "aria-label"?: string;
}

interface Place {
  left?: number;
  minWidth?: number;
  maxHeight?: number;
  top?: number;
  bottom?: number;
}

const GAP = 6;
const EDGE = 12;
const MAX_HEIGHT = 288;
/** Letters typed closer together than this search as one word. */
const TYPING_MS = 600;

/** Under the field, or above it when there is more room there. */
function placeFor(el: HTMLElement): Place {
  // The style sheet places the bottom sheet.
  if (isPhone()) return {};
  const r = el.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - GAP - EDGE;
  const above = r.top - GAP - EDGE;
  const up = below < 200 && above > below;
  return {
    left: Math.max(EDGE, Math.min(r.left, window.innerWidth - r.width - EDGE)),
    minWidth: r.width,
    maxHeight: Math.min(MAX_HEIGHT, up ? above : below),
    ...(up ? { bottom: window.innerHeight - r.top + GAP } : { top: r.bottom + GAP }),
  };
}

export function Select({ id, value, options, onChange, placeholder = "Choose", size = "md", disabled, required, className, "aria-label": label }: SelectProps) {
  const listId = useId();
  const field = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [place, setPlace] = useState<Place | null>(null);
  /** What the bottom sheet is called: the field's own label. */
  const [heading, setHeading] = useState("");
  const [active, setActive] = useState(0);
  const [missing, setMissing] = useState(false);
  const open = place !== null && !disabled;
  const selected = options.findIndex((o) => o.value === value);

  const close = useCallback(() => setPlace(null), []);
  const show = () => {
    if (!field.current || !options.length) return;
    setActive(Math.max(0, selected));
    setHeading(field.current.labels?.[0]?.textContent?.trim() || label || placeholder);
    setPlace(placeFor(field.current));
  };
  const pick = (i: number) => {
    const o = options[i];
    if (!o) return;
    close();
    setMissing(false);
    if (o.value !== value) onChange(o.value);
  };

  useEffect(() => {
    if (!open) return;
    const follow = (e: Event) => {
      if (field.current && !(e.target instanceof Node && list.current?.contains(e.target))) setPlace(placeFor(field.current));
    };
    // Heard on the window first, so Escape closes the list and not the modal it is in.
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    // Safari on phones never focuses a tapped button, so a blur can't be what closes the list there.
    const outside = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!field.current?.contains(at) && !list.current?.parentElement?.contains(at)) close();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
      window.removeEventListener("keydown", escape, true);
    };
  }, [open, close]);

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const last = options.length - 1;
    const typing = e.timeStamp - typed.current.at < TYPING_MS && typed.current.text !== "";
    if (e.key.length === 1 && (e.key !== " " || typing)) {
      e.preventDefault();
      const text = (typing ? typed.current.text : "") + e.key.toLowerCase();
      typed.current = { text, at: e.timeStamp };
      const starts = options.findIndex((o) => o.label.toLowerCase().startsWith(text));
      const hit = starts >= 0 ? starts : options.findIndex((o) => o.label.toLowerCase().includes(text));
      if (!open) show();
      if (hit >= 0) setActive(hit);
      return;
    }
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    const move: Record<string, number> = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last };
    if (e.key in move) {
      e.preventDefault();
      setActive(move[e.key]);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(active);
    } else if (e.key === "Tab") close();
  };

  return (
    <div className={cx("sb-select", `is-${size}`, open && "is-open", className)}>
      <button
        ref={field}
        id={id}
        type="button"
        role="combobox"
        className={cx("sb-select-field", selected < 0 && "is-empty")}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-required={required || undefined}
        aria-invalid={missing || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
        onBlur={close}
      >
        <span className="sb-select-value">{selected >= 0 ? options[selected].label : placeholder}</span>
        <Icon name="down" size={16} className="sb-select-chevron" />
      </button>
      {required && !disabled && (
        // Lets the form's own check stop on an empty choice, and shows it on the field instead of in a browser bubble.
        <input
          className="sb-select-check"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          onInvalid={(e) => {
            e.preventDefault();
            setMissing(true);
            field.current?.focus();
          }}
        />
      )}
      {open &&
        createPortal(
          // Keeps focus on the field, so a press on the list doesn't close it first. The wrap only has a box on phones.
          <div className="sb-select-pop" onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.target === e.currentTarget && close()}>
            <p className="sb-select-heading" aria-hidden="true">
              {heading}
            </p>
            <div
              ref={list}
              id={listId}
              role="listbox"
              aria-label={label ?? "Options"}
              className={cx("sb-select-list", `is-${size}`)}
              style={place}
            >
              {options.map((o, i) => (
                <Fragment key={o.value}>
                  {o.group && o.group !== options[i - 1]?.group && (
                    <div className="sb-select-group" role="presentation">
                      {o.group}
                    </div>
                  )}
                  <div
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={i === selected}
                    className={cx("sb-select-option", i === active && "is-active", o.icon && "is-action")}
                    onMouseMove={() => i !== active && setActive(i)}
                    onClick={() => pick(i)}
                  >
                    {o.icon && <Icon name={o.icon} size={16} />}
                    <span>{o.label}</span>
                    {i === selected && <Icon name="check" size={16} />}
                  </div>
                </Fragment>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

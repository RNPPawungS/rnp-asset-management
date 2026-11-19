"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useI18n } from "./i18n-client";

export type PersonOption = { id: number | string; label: string };

/** Lower-cased, whitespace-collapsed text for substring matching. */
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Holder / custodian picker you can type into. Typing any part of the name, employee code,
 * position or department (case-insensitive) narrows the list; arrows + Enter or a tap picks.
 * Posts the chosen id under `name` from a hidden input, like the <select> it replaces.
 */
export function PersonPicker({
  name, options, defaultValue, placeholder, emptyLabel, required, disabled, className = "input", large,
}: {
  name: string;
  options: PersonOption[];
  defaultValue?: number | string | null;
  /** Shown in the empty box, e.g. "เลือกจากรายชื่อผู้ดูแล". */
  placeholder?: string;
  /** Label of the "no one" choice, e.g. "— ไม่ระบุ —". Leave out when a person must be picked. */
  emptyLabel?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  /** Mobile app: bigger rows, and the list opens in place since cards there clip overflow. */
  large?: boolean;
}) {
  const { t } = useI18n();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const items = useMemo(() => options.map((o) => ({ id: String(o.id), label: o.label, key: norm(o.label) })), [options]);
  const labelOf = (id: string) => items.find((o) => o.id === id)?.label ?? "";

  const [value, setValue] = useState(defaultValue == null ? "" : String(defaultValue));
  const [text, setText] = useState(() => labelOf(defaultValue == null ? "" : String(defaultValue)));
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(0);

  // Until the user types, show every option so a click still works like a dropdown.
  const terms = typed ? norm(text).split(" ").filter(Boolean) : [];
  const matches = items.filter((o) => terms.every((w) => o.key.includes(w)));
  const choices: { id: string; label: string }[] =
    emptyLabel && !terms.length ? [{ id: "", label: emptyLabel }, ...matches] : matches;

  // Reset form → back to the default choice.
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const onReset = () => {
      const v = defaultValue == null ? "" : String(defaultValue);
      setValue(v); setText(labelOf(v)); setTyped(false); setOpen(false);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  });

  useEffect(() => {
    inputRef.current?.setCustomValidity(required && !value ? t("กรุณาเลือกจากรายชื่อ") : "");
  }, [required, value, t]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function pick(id: string) {
    setValue(id);
    setText(labelOf(id));
    setTyped(false);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { setOpen(true); setActive(0); return; }
      const n = choices.length;
      if (n) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
    } else if (e.key === "Enter") {
      if (open && choices[active]) { e.preventDefault(); pick(choices[active].id); }
    } else if (e.key === "Escape") {
      if (open) { e.preventDefault(); setOpen(false); setText(labelOf(value)); setTyped(false); }
    }
  }

  const row = large ? "px-3 py-3 text-base" : "px-3 py-2 text-sm";
  return (
    <div className="relative">
      <input type="hidden" name={name} value={value} disabled={disabled} />
      <div className="relative">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        className={`${className} pr-8`}
        disabled={disabled}
        value={text}
        placeholder={placeholder ?? t("พิมพ์ชื่อหรือรหัสพนักงานเพื่อค้นหา")}
        title={t("พิมพ์ชื่อหรือรหัสพนักงานเพื่อค้นหา")}
        onFocus={(e) => { e.currentTarget.select(); setOpen(true); setActive(0); }}
        onClick={() => setOpen(true)}
        onChange={(e) => { setText(e.target.value); setTyped(true); setOpen(true); setActive(0); }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          // Leaving the box without picking keeps the previous choice; clearing it clears the choice.
          if (!text.trim() && emptyLabel !== undefined) pick("");
          else { setText(labelOf(value)); setTyped(false); }
          setOpen(false);
        }}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">▾</span>
      </div>
      {open && !disabled && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className={`${large ? "max-h-80" : "absolute z-30 max-h-72"} mt-1 w-full overflow-y-auto rounded-lg border border-zinc-200 bg-white py-1 shadow-lg`}
        >
          {choices.length === 0 && <li className={`${row} text-zinc-500`}>{t("ไม่พบรายชื่อที่ตรงกับ \"{q}\"", { q: text.trim() })}</li>}
          {choices.map((o, i) => (
            <li
              key={o.id || "none"}
              data-i={i}
              role="option"
              aria-selected={o.id === value}
              // mousedown, not click, so the choice lands before the input's blur closes the list.
              onMouseDown={(e) => { e.preventDefault(); pick(o.id); }}
              onMouseEnter={() => setActive(i)}
              className={`${row} cursor-pointer ${i === active ? "bg-orange-50" : ""} ${o.id === value ? "font-semibold text-orange-700" : ""} ${o.id ? "" : "text-zinc-500"}`}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

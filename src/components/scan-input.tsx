"use client";
import type { InputHTMLAttributes, KeyboardEvent } from "react";

/**
 * A text input for values that are often typed by a barcode scanner (e.g. a serial number).
 * Scanners type the code and then press Enter, which would normally submit the form.
 * Here Enter instead moves the cursor to the next field of the form.
 */
export function ScanInput(props: InputHTMLAttributes<HTMLInputElement>) {
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    props.onKeyDown?.(e);
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const form = e.currentTarget.form;
    if (!form) return;
    const fields = Array.from(form.elements).filter(
      (el): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement =>
        (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement || el instanceof HTMLButtonElement) &&
        !el.disabled && (el as HTMLInputElement).type !== "hidden" && el.tabIndex >= 0 && el.offsetParent !== null,
    );
    const next = fields[fields.indexOf(e.currentTarget) + 1];
    if (next) {
      next.focus();
      if (next instanceof HTMLInputElement && ["text", "number", "search", "tel", "url", "email"].includes(next.type)) next.select();
    }
  }
  return <input enterKeyHint="next" autoComplete="off" {...props} onKeyDown={onKeyDown} />;
}

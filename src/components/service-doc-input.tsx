"use client";
import { useState } from "react";
import { useI18n } from "./i18n-client";

const X = "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-red-50 hover:text-red-600";

/** The current reference file on the edit form, with ✕ to remove it when the form is saved. */
export function CurrentFile({ href, name }: { href: string; name: string }) {
  const { t } = useI18n();
  const [removed, setRemoved] = useState(false);
  if (removed)
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
        <input type="hidden" name="remove_ref_file" value="1" />
        <span className="min-w-0 flex-1 break-all line-through">{name}</span>
        <span className="text-xs">{t("จะลบเมื่อกดบันทึก")}</span>
        <button type="button" className="text-xs font-medium underline" onClick={() => setRemoved(false)}>{t("เลิกทำ")}</button>
      </div>
    );
  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm">
      <a href={href} target="_blank" rel="noopener" className="min-w-0 flex-1 break-all text-orange-700 hover:underline">📎 {name}</a>
      <button type="button" className={X} title={t("ลบเอกสาร")} aria-label={t("ลบเอกสาร")} onClick={() => setRemoved(true)}>✕</button>
    </div>
  );
}

/** The link field with ✕ to clear it. */
export function LinkInput({ defaultValue }: { defaultValue?: string | null }) {
  const { t } = useI18n();
  const [v, setV] = useState(defaultValue ?? "");
  return (
    <div className="relative">
      <input name="ref_url" type="url" value={v} onChange={(e) => setV(e.target.value)} className="input pr-9" placeholder="https://drive.google.com/..." />
      {v && (
        <button type="button" className={`${X} absolute right-2 top-1/2 -translate-y-1/2`} title={t("ลบลิงก์")} aria-label={t("ลบลิงก์")} onClick={() => setV("")}>✕</button>
      )}
    </div>
  );
}

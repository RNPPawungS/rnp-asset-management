"use client";
import { useState } from "react";
import { useI18n } from "./i18n-client";

export const X_BTN = "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-red-50 hover:text-red-600";
type Doc = { id: number; icon: string; label: string; href: string };

/** The documents already saved, on the edit form: ✕ marks one for removal when the form is saved. */
export function CurrentDocs({ docs }: { docs: Doc[] }) {
  const { t } = useI18n();
  const [removed, setRemoved] = useState<number[]>([]);
  if (!docs.length) return null;
  return (
    <ul className="space-y-2">
      {docs.map((d) => {
        const off = removed.includes(d.id);
        return (
          <li key={d.id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${off ? "border-red-200 bg-red-50 text-red-800" : "border-zinc-200 bg-zinc-50"}`}>
            {off ? (
              <>
                <input type="hidden" name="remove_doc" value={d.id} />
                <span className="min-w-0 flex-1 break-all line-through">{d.icon} {d.label}</span>
                <span className="text-xs">{t("จะลบเมื่อกดบันทึก")}</span>
                <button type="button" className="text-xs font-medium underline" onClick={() => setRemoved(removed.filter((x) => x !== d.id))}>{t("เลิกทำ")}</button>
              </>
            ) : (
              <>
                <a href={d.href} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 break-all text-orange-700 hover:underline">{d.icon} {d.label}</a>
                <button type="button" className={X_BTN} title={t("ลบเอกสาร")} aria-label={t("ลบเอกสาร")} onClick={() => setRemoved([...removed, d.id])}>✕</button>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Link fields for new documents: "+ add link" adds a row, ✕ removes one. */
export function LinkInputs() {
  const { t } = useI18n();
  const [rows, setRows] = useState([0]);
  const [next, setNext] = useState(1);
  return (
    <div className="space-y-2">
      {rows.map((k) => (
        <div key={k} className="relative">
          <input name="ref_url" type="url" className="input pr-10" placeholder="https://drive.google.com/..." />
          {rows.length > 1 && (
            <button type="button" className={`${X_BTN} absolute right-1.5 top-1/2 -translate-y-1/2`} title={t("ลบลิงก์")} aria-label={t("ลบลิงก์")} onClick={() => setRows(rows.filter((r) => r !== k))}>✕</button>
          )}
        </div>
      ))}
      <button type="button" className="text-xs font-medium text-orange-700 hover:underline" onClick={() => { setRows([...rows, next]); setNext(next + 1); }}>+ {t("เพิ่มอีกลิงก์")}</button>
    </div>
  );
}

"use client";
import { useRef } from "react";
import { useI18n } from "./i18n-client";

/**
 * Downloads label data (CSV) for the ticked rows of a list, or, when none are ticked, for every
 * row the current filters show (across all pages). Rows carry data-match from list-paging.ts.
 */
export function ExportLabelsButton({ list, checkboxForm }: { list: string; checkboxForm: string }) {
  const { t } = useI18n();
  const form = useRef<HTMLFormElement>(null);
  function run() {
    const root = document.getElementById(list);
    if (!root || !form.current) return;
    const boxes = Array.from(root.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name=ids][form="${checkboxForm}"]`));
    const ticked = boxes.filter((b) => b.checked);
    const chosen = ticked.length ? ticked : boxes.filter((b) => b.closest("[data-item]")?.hasAttribute("data-match"));
    if (!chosen.length) { alert(t("ไม่มีรายการให้ส่งออก")); return; }
    form.current.querySelector<HTMLInputElement>("input[name=ids]")!.value = chosen.map((b) => b.value).join(",");
    form.current.submit();
  }
  return (
    <>
      <form ref={form} method="post" action="/api/labels" hidden><input type="hidden" name="ids" /></form>
      <button type="button" onClick={run} className="btn-secondary btn-sm" title={t("ส่งออกข้อมูลฉลากเป็น CSV ของรายการที่เลือก หรือทุกรายการที่แสดงตามตัวกรอง")}>
        🏷️ {t("ส่งออกข้อมูลฉลาก")}
      </button>
    </>
  );
}

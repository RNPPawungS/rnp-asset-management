import { getI18n } from "@/lib/i18n/server";
import { ListInit } from "./list-init";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from "./list-paging";

type V = string | number | null | undefined;

/**
 * Wraps a list (table rows, cards or list items marked `data-item`) with a toolbar holding the
 * row count, a reset-filter button and the rows-per-page selector, plus a pager underneath.
 * Every table column header gets a spreadsheet-style filter menu (sort, search, tick values).
 * Lists without a table name their `fields`; each item then carries its values via fieldData().
 */
export async function ListTools({
  id, children, fields, extra, emptyText, standalone, resetForm, className = "",
}: {
  id: string;
  children: React.ReactNode;
  /** Field names for lists without a table header; one filter menu each in the toolbar. */
  fields?: string[];
  /** Extra controls on the right of the toolbar. */
  extra?: React.ReactNode;
  emptyText?: string;
  /** The list is not inside a card: draw the toolbar and pager as their own cards. */
  standalone?: boolean;
  /** Id of another filter form on the page that "Reset filter" also clears. */
  resetForm?: string;
  className?: string;
}) {
  const { t } = await getI18n();
  const bar = standalone ? "card mb-4 px-4 py-2" : "border-b border-zinc-100 px-4 py-2";
  const foot = standalone ? "card mt-4 px-4 py-2" : "border-t border-zinc-100 px-4 py-2";
  return (
    <div
      id={id} data-list="" className={className} data-reset-form={resetForm}
      data-t-range={t("แสดง {from}–{to} จาก {n} รายการ")}
      data-t-filtered={t("(กรองจากทั้งหมด {total})")}
      data-t-none={t("ไม่มีรายการ")}
      data-t-prev={t("หน้าก่อนหน้า")}
      data-t-next={t("หน้าถัดไป")}
      data-t-filter-col={t("กรองคอลัมน์ {label}")}
      data-t-sort-asc={t("เรียง ก→ฮ / A→Z")}
      data-t-sort-desc={t("เรียง ฮ→ก / Z→A")}
      data-t-search-values={t("ค้นหาค่า...")}
      data-t-select-all={t("เลือกทั้งหมด")}
      data-t-clear-all={t("ไม่เลือกเลย")}
      data-t-blank={t("(ว่าง)")}
      data-t-more={t("และอีก {n} ค่า (พิมพ์ค้นหาเพื่อดู)")}
      data-t-clear-col={t("ล้างคอลัมน์นี้")}
      data-t-cancel={t("ยกเลิก")}
      data-t-ok={t("ตกลง")}
    >
      <div className={`flex flex-wrap items-center gap-2 text-sm text-zinc-500 ${bar}`}>
        {fields && fields.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs">{t("กรอง:")}</span>
            {fields.map((f, i) => (
              <button
                key={f} type="button" data-field={i}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-50 data-[active=1]:border-orange-500 data-[active=1]:bg-orange-50"
              >{f}</button>
            ))}
          </div>
        )}
        <span data-list-count="" className="mr-auto" aria-live="polite" />
        {extra}
        <button type="button" data-list-reset="" className="btn-secondary btn-sm" disabled>✕ {t("ล้างตัวกรอง")}</button>
        <label className="flex items-center gap-1.5 whitespace-nowrap text-xs">
          {t("แสดงต่อหน้า")}
          <select data-list-size="" defaultValue={String(DEFAULT_PAGE_SIZE)} className="rounded-md border border-zinc-300 bg-white px-1.5 py-1 text-xs">
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
            <option value="all">{t("ทั้งหมด")}</option>
          </select>
        </label>
      </div>
      {children}
      <div data-list-empty="" hidden className={`px-4 py-10 text-center text-sm text-zinc-500 ${standalone ? "card mt-4" : ""}`}>{emptyText ?? t("ไม่พบรายการที่ตรงกับตัวกรอง")}</div>
      <div data-list-pager="" hidden className={`flex flex-wrap items-center justify-center gap-1 ${foot}`} />
      <ListInit id={id} />
    </div>
  );
}

/**
 * data-* attributes carrying an item's field values (in the order of ListTools `fields`) for
 * lists without a table. `sorts` optionally gives a sort key per field, e.g. an ISO date.
 */
export function fieldData(values: V[], sorts: V[] = []): Record<string, string> {
  const out: Record<string, string> = { "data-item": "" };
  values.forEach((v, i) => {
    out[`data-f${i}`] = v == null ? "" : String(v);
    if (sorts[i] != null) out[`data-s${i}`] = String(sorts[i]);
  });
  return out;
}


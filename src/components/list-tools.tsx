import { getI18n } from "@/lib/i18n/server";
import { ListInit } from "./list-init";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from "./list-paging";

/**
 * Wraps a list (table rows, cards or list items marked `data-item`) with a toolbar holding the
 * row count, a reset-filter button and the rows-per-page selector, plus a pager underneath.
 * Tables put <ColumnFilter> in their first column header; other lists pass `filterLabel` to get
 * the filter box in the toolbar instead.
 */
export async function ListTools({
  id, children, filterLabel, extra, emptyText, standalone, resetForm, className = "",
}: {
  id: string;
  children: React.ReactNode;
  /** Show the filter box in the toolbar (for lists without a table header). */
  filterLabel?: string;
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
    >
      <div className={`flex flex-wrap items-center gap-2 text-sm text-zinc-500 ${bar}`}>
        {filterLabel && (
          <input
            data-list-filter="" type="search" autoComplete="off" aria-label={t("กรอง{label}", { label: filterLabel })}
            placeholder={`🔍 ${t("กรอง{label}", { label: filterLabel })}`} className="input py-1.5 sm:w-56"
          />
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

/** Column title plus a filter box, for the first column header of a table inside <ListTools>. */
export async function ColumnFilter({ label }: { label: string }) {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-1.5">
      <span>{label}</span>
      <input
        data-list-filter="" type="search" autoComplete="off" aria-label={t("กรอง{label}", { label })}
        placeholder={`🔍 ${t("กรอง...")}`}
        className="w-full min-w-28 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs font-normal normal-case tracking-normal text-zinc-800 outline-none focus:border-orange-500"
      />
    </div>
  );
}

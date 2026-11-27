import Link from "next/link";
import { ListTools } from "@/components/list-tools";
import { PageHeader } from "@/components/ui";
import { getAssetImportResult } from "@/lib/import-results";
import { LOCALE } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";

const STATUS = {
  added: { label: "นำเข้าแล้ว", cls: "bg-emerald-100 text-emerald-800" },
  failed: { label: "นำเข้าไม่ได้", cls: "bg-red-100 text-red-800" },
} as const;
const FILTERS = [["all", "ทั้งหมด"], ["added", "นำเข้าแล้ว"], ["failed", "นำเข้าไม่ได้"]] as const;

export default async function AssetImportResult({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const res = getAssetImportResult(sp.id ?? "");
  if (!res)
    return (
      <>
        <PageHeader title={t("ผลการนำเข้าทรัพย์สิน")} />
        <div className="card p-6 text-sm text-zinc-600">
          {t("ไม่พบผลการนำเข้านี้ (ผลจะเก็บไว้ชั่วคราวจนกว่าเซิร์ฟเวอร์จะรีสตาร์ท)")}
          <div className="mt-4 flex gap-2"><Link href="/assets/import" className="btn-primary">{t("นำเข้าใหม่")}</Link><Link href="/assets" className="btn-secondary">{t("ไปหน้าทรัพย์สิน")}</Link></div>
        </div>
      </>
    );
  const added = res.rows.filter((r) => r.status === "added").length;
  const failed = res.rows.length - added;
  const filter = FILTERS.some(([k]) => k === sp.show) ? sp.show : "all";
  const rows = res.rows.filter((r) => filter === "all" || r.status === filter);
  const tiles = [
    { label: t("ทั้งหมด"), n: res.rows.length, cls: "text-zinc-900" },
    { label: t("นำเข้าแล้ว"), n: added, cls: "text-emerald-700" },
    { label: t("นำเข้าไม่ได้"), n: failed, cls: "text-red-700" },
  ];
  return (
    <>
      <PageHeader
        title={t("ผลการนำเข้าทรัพย์สิน")}
        subtitle={`${t(res.file)} · ${new Date(res.at).toLocaleString(LOCALE[lang], { timeZone: "Asia/Bangkok" })}`}
        actions={<><Link href="/assets/import" className="btn-secondary">{t("นำเข้าไฟล์อื่น")}</Link><Link href="/assets" className="btn-primary">{t("ไปหน้าทรัพย์สิน")}</Link></>}
      />
      <div className={`mb-4 rounded-lg border px-4 py-3 text-sm ${failed ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
        {failed
          ? `⚠️ ${t("นำเข้าได้ {added} รายการ นำเข้าไม่ได้ {failed} รายการ ดูเหตุผลได้ในตารางด้านล่าง แก้ไฟล์แล้วนำเข้าเฉพาะแถวที่ไม่ผ่านอีกครั้ง", { added, failed })}`
          : `✓ ${t("นำเข้าครบทั้ง {n} รายการ", { n: added })}`}
      </div>
      <div className="mb-6 grid grid-cols-3 gap-3">
        {tiles.map((tl) => (
          <div key={tl.label} className="card p-4">
            <div className="text-xs text-zinc-500">{tl.label}</div>
            <div className={`mt-1 text-2xl font-semibold ${tl.cls}`}>{tl.n}</div>
          </div>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={`?id=${res.id}${k === "all" ? "" : `&show=${k}`}`}
            className={`rounded-full border px-3 py-1 text-xs ${filter === k ? "border-orange-600 bg-orange-50 text-orange-700" : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"}`}>{t(label)}</Link>
        ))}
      </div>
      <ListTools id="asset-import-result-list" className="card overflow-hidden">
        <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-zinc-100">
          <thead className="bg-zinc-50">
            <tr><th className="th w-20">{t("แถว")}</th><th className="th">{t("สถานะ")}</th><th className="th">{t("ชื่อทรัพย์สิน")}</th><th className="th">{t("รหัส RNP")}</th><th className="th">{t("หมายเลขซีเรียล")}</th><th className="th">{t("หมวดหมู่")}</th><th className="th">{t("เหตุผล / หมายเหตุ")}</th></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.length === 0 && <tr><td colSpan={7} className="td text-center text-zinc-400">{t("ไม่มีรายการ")}</td></tr>}
            {rows.map((r) => (
              <tr key={r.line} data-item="">
                <td className="td text-xs text-zinc-500">{r.line}</td>
                <td className="td"><span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[r.status].cls}`}>{t(STATUS[r.status].label)}</span></td>
                <td className="td">
                  {r.asset ? <Link href={`/assets/${r.asset.id}`} className="text-orange-700 hover:underline">{r.title}</Link> : r.title || "-"}
                  {r.asset && <div className="font-mono text-xs text-zinc-500">{r.asset.code}</div>}
                </td>
                <td className="td whitespace-nowrap font-mono text-xs">{r.rnp_code || "-"}</td>
                <td className="td whitespace-nowrap font-mono text-xs">{r.serial_number || "-"}</td>
                <td className="td">{r.category || "-"}</td>
                <td className={`td text-xs ${r.status === "failed" ? "text-red-700" : "text-zinc-500"}`}>{r.reason ? t(r.reason) : r.note ? t(r.note) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </ListTools>
    </>
  );
}

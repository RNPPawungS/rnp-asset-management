import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { getImportResult, type ImportRowStatus } from "@/lib/import-results";

const STATUS: Record<ImportRowStatus, { label: string; cls: string }> = {
  added: { label: "เพิ่มใหม่", cls: "bg-emerald-100 text-emerald-800" },
  updated: { label: "อัปเดต", cls: "bg-sky-100 text-sky-800" },
  skipped: { label: "ข้าม (ซ้ำ)", cls: "bg-amber-100 text-amber-800" },
  failed: { label: "ไม่สำเร็จ", cls: "bg-red-100 text-red-800" },
};
const FILTERS = [["all", "ทั้งหมด"], ["complete", "สำเร็จ"], ["skipped", "ข้าม"], ["failed", "ไม่สำเร็จ"]] as const;

export default async function ImportResult({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const res = getImportResult(sp.id ?? "");
  if (!res)
    return (
      <>
        <PageHeader title="ผลการนำเข้าผู้ถือครอง" />
        <div className="card p-6 text-sm text-zinc-600">
          ไม่พบผลการนำเข้านี้ (ผลจะเก็บไว้ชั่วคราวจนกว่าเซิร์ฟเวอร์จะรีสตาร์ท)
          <div className="mt-4 flex gap-2"><Link href="/members/import" className="btn-primary">นำเข้าใหม่</Link><Link href="/members" className="btn-secondary">ไปหน้าผู้ถือครอง</Link></div>
        </div>
      </>
    );
  const count = (s: ImportRowStatus) => res.rows.filter((r) => r.status === s).length;
  const added = count("added"), updated = count("updated"), skipped = count("skipped"), failed = count("failed");
  const filter = FILTERS.some(([k]) => k === sp.show) ? sp.show : "all";
  const rows = res.rows.filter((r) =>
    filter === "all" ? true : filter === "complete" ? r.status === "added" || r.status === "updated" : r.status === filter);
  const tiles = [
    { label: "ทั้งหมด", n: res.rows.length, cls: "text-zinc-900" },
    { label: "สำเร็จ", n: added + updated, cls: "text-emerald-700", sub: updated ? `เพิ่มใหม่ ${added} · อัปเดต ${updated}` : `เพิ่มใหม่ ${added}` },
    { label: "ข้าม (ซ้ำ)", n: skipped, cls: "text-amber-700" },
    { label: "ไม่สำเร็จ", n: failed, cls: "text-red-700" },
  ];
  return (
    <>
      <PageHeader
        title="ผลการนำเข้าผู้ถือครอง"
        subtitle={`${res.file} · ${new Date(res.at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}`}
        actions={<><Link href="/members/import" className="btn-secondary">นำเข้าไฟล์อื่น</Link><Link href="/members" className="btn-primary">ไปหน้าผู้ถือครอง</Link></>}
      />
      <div className={`mb-4 rounded-lg border px-4 py-3 text-sm ${failed ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
        {failed ? `⚠️ นำเข้าเสร็จ แต่มี ${failed} รายการที่ไม่สำเร็จ ดูสาเหตุได้ในตารางด้านล่าง` : "✓ นำเข้าเสร็จเรียบร้อย"}
        {skipped ? ` · ข้าม ${skipped} รายการที่รหัสพนักงานซ้ำ` : ""}
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <div className="text-xs text-zinc-500">{t.label}</div>
            <div className={`mt-1 text-2xl font-semibold ${t.cls}`}>{t.n}</div>
            {t.sub && <div className="text-xs text-zinc-500">{t.sub}</div>}
          </div>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={`?id=${res.id}${k === "all" ? "" : `&show=${k}`}`}
            className={`rounded-full border px-3 py-1 text-xs ${filter === k ? "border-orange-600 bg-orange-50 text-orange-700" : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"}`}>{label}</Link>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="min-w-full divide-y divide-zinc-100">
          <thead className="bg-zinc-50">
            <tr><th className="th w-16">แถว</th><th className="th">สถานะ</th><th className="th">รหัสพนักงาน</th><th className="th">ชื่อ-นามสกุล</th><th className="th">แผนก</th><th className="th">หมายเหตุ</th></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.length === 0 && <tr><td colSpan={6} className="td text-center text-zinc-400">ไม่มีรายการ</td></tr>}
            {rows.map((r) => (
              <tr key={r.line}>
                <td className="td text-xs text-zinc-500">{r.line}</td>
                <td className="td"><span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span></td>
                <td className="td whitespace-nowrap font-mono text-xs">{r.code || "-"}</td>
                <td className="td">{r.name || "-"}</td>
                <td className="td">{r.department || "-"}</td>
                <td className="td text-xs text-zinc-500">{r.reason ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

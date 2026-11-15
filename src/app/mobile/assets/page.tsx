import Link from "next/link";
import { all } from "@/lib/db";
import { ASSET_STATUS } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { Flash } from "@/components/ui";
import { AssetRow, MEmpty, MTitle } from "@/components/mobile-ui";

const PAGE = 30;

export default async function MobileAssets({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const q = (sp.q ?? "").trim();
  const status = ASSET_STATUS[sp.status] ? sp.status : "";
  const limit = Math.min(Math.max(Number(sp.n) || PAGE, PAGE), 1000);

  const where: string[] = [];
  const args: unknown[] = [];
  if (status) { where.push("a.status = ?"); args.push(status); }
  // Every word must appear somewhere in the asset's searchable text (name, codes, serial, people, place).
  for (const w of q.toLowerCase().split(/\s+/).filter(Boolean)) {
    where.push(`lower(a.title || ' ' || a.code || ' ' || COALESCE(a.rnp_code,'') || ' ' || COALESCE(a.serial_number,'') || ' ' ||
      COALESCE(a.description,'') || ' ' || COALESCE(c.name,'') || ' ' || COALESCE(l.name,'') || ' ' || COALESCE(h.name,'') || ' ' ||
      COALESCE(h.employee_code,'') || ' ' || COALESCE(m.name,'')) LIKE ?`);
    args.push(`%${w}%`);
  }
  const from = `FROM assets a LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN locations l ON l.id=a.location_id
    LEFT JOIN members m ON m.id=a.custodian_id LEFT JOIN members h ON h.id=a.holder_id
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`;
  const count = all<{ n: number }>(`SELECT COUNT(*) n ${from}`, ...args)[0].n;
  const assets = all<any>(`SELECT a.*, l.name loc, h.name holder ${from} ORDER BY a.id DESC LIMIT ?`, ...args, limit);

  const link = (p: Record<string, string>) => {
    const s = new URLSearchParams(Object.entries({ q, status, ...p }).filter(([, v]) => v)).toString();
    return `/mobile/assets${s ? `?${s}` : ""}`;
  };
  const chips: [string, string][] = [["", "ทั้งหมด"], ...Object.entries(ASSET_STATUS).map(([k, v]) => [k, v.label] as [string, string])];

  return (
    <>
      <MTitle title={t("ทรัพย์สิน")} sub={t("พบ {n} รายการ", { n: count })} />
      <Flash sp={sp} />
      <form role="search" className="relative mb-3">
        {status && <input type="hidden" name="status" value={status} />}
        <input
          name="q" type="search" defaultValue={q} enterKeyHint="search" autoComplete="off"
          placeholder={t("ค้นหาชื่อ รหัส RNP ซีเรียล ผู้ถือครอง...")} className="input h-12 rounded-xl pl-11 text-base"
        />
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400">🔍</span>
      </form>
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {chips.map(([k, label]) => (
          <Link
            key={k || "all"} href={link({ status: k, n: "" })}
            className={`flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm ${status === k ? "border-orange-600 bg-orange-600 font-medium text-white" : "border-zinc-300 bg-white text-zinc-700"}`}
          >
            {t(label)}
          </Link>
        ))}
      </div>
      <section className="card overflow-hidden">
        {assets.length === 0 ? <MEmpty>{t("ไม่พบทรัพย์สินที่ตรงกับการค้นหา")}</MEmpty> : (
          <ul className="divide-y divide-zinc-100">{assets.map((a) => <li key={a.id}><AssetRow a={a} /></li>)}</ul>
        )}
      </section>
      {count > assets.length && (
        <Link href={link({ n: String(limit + PAGE) })} scroll={false} className="btn-secondary mt-4 w-full py-3 text-base">
          {t("แสดงเพิ่ม ({n} รายการที่เหลือ)", { n: count - assets.length })}
        </Link>
      )}
    </>
  );
}

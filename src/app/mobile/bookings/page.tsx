import Link from "next/link";
import { all } from "@/lib/db";
import { nowLocal } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { Flash } from "@/components/ui";
import { BookingRow, MEmpty, MTitle } from "@/components/mobile-ui";

const TABS: [string, string, string][] = [
  ["active", "กำลังดำเนินการ", "b.status IN ('draft','reserved','ongoing')"],
  ["ongoing", "กำลังยืม", "b.status = 'ongoing'"],
  ["overdue", "เกินกำหนดคืน", "b.status = 'ongoing' AND b.end_at < ?"],
  ["reserved", "จองแล้ว", "b.status = 'reserved'"],
  ["completed", "คืนแล้ว", "b.status = 'completed'"],
];

export default async function MobileBookings({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const tab = TABS.find(([k]) => k === sp.status) ?? TABS[0];
  const bookings = all<any>(
    `SELECT b.*, m.name custodian, (SELECT COUNT(*) FROM booking_assets WHERE booking_id=b.id) n
     FROM bookings b LEFT JOIN members m ON m.id=b.custodian_id WHERE ${tab[2]}
     ORDER BY ${tab[0] === "completed" ? "b.end_at DESC LIMIT 50" : "CASE b.status WHEN 'ongoing' THEN 0 WHEN 'reserved' THEN 1 ELSE 2 END, b.start_at"}`,
    ...(tab[0] === "overdue" ? [nowLocal()] : []),
  );
  return (
    <>
      <MTitle title={t("การจอง / ยืม-คืน")} sub={t("{n} รายการ", { n: bookings.length })} />
      <Flash sp={sp} />
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {TABS.map(([k, label]) => (
          <Link
            key={k} href={`/mobile/bookings?status=${k}`}
            className={`flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm ${tab[0] === k ? "border-orange-600 bg-orange-600 font-medium text-white" : "border-zinc-300 bg-white text-zinc-700"}`}
          >
            {t(label)}
          </Link>
        ))}
      </div>
      <section className="card overflow-hidden">
        {bookings.length === 0 ? <MEmpty>{t("ไม่มีการจองในรายการนี้")}</MEmpty> : (
          <ul className="divide-y divide-zinc-100">{bookings.map((b) => <li key={b.id}><BookingRow b={b} /></li>)}</ul>
        )}
      </section>
      <Link href="/bookings/new" className="btn-secondary mt-4 w-full py-3 text-base">+ {t("สร้างการจอง")}</Link>
    </>
  );
}

import Link from "next/link";
import { all, get } from "@/lib/db";
import { currentUser, nowLocal } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { Flash } from "@/components/ui";
import { BookingRow, MEmpty, MSection } from "@/components/mobile-ui";

const ICON: Record<string, string> = {
  note: "📝", created: "✨", updated: "✏️", custody: "🙋", release: "↩️", checkout: "📤", checkin: "📥", location: "📍", booking: "📅",
};

function Tile({ href, label, value, cls }: { href: string; label: string; value: React.ReactNode; cls: string }) {
  return (
    <Link href={href} className="card block p-4 active:bg-zinc-50">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${cls}`}>{value}</div>
    </Link>
  );
}

export default async function MobileHome({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = await currentUser();
  const { t, fmtDateTime } = await getI18n();
  const total = get<{ n: number }>("SELECT COUNT(*) n FROM assets WHERE status != 'retired'")!;
  const by = Object.fromEntries(all<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM assets GROUP BY status").map((r) => [r.status, r.n]));
  const now = nowLocal();
  const bookings = all<any>(
    `SELECT b.*, m.name custodian, (SELECT COUNT(*) FROM booking_assets WHERE booking_id=b.id) n
     FROM bookings b LEFT JOIN members m ON m.id=b.custodian_id
     WHERE b.status IN ('reserved','ongoing') ORDER BY CASE WHEN b.status='ongoing' THEN 0 ELSE 1 END, b.start_at LIMIT 5`,
  );
  const overdue = get<{ n: number }>("SELECT COUNT(*) n FROM bookings WHERE status='ongoing' AND end_at < ?", now)!.n;
  const activity = all<any>(
    `SELECT ac.*, a.title, a.id aid, m.name actor FROM activities ac
     JOIN assets a ON a.id=ac.asset_id LEFT JOIN members m ON m.id=ac.actor_id
     ORDER BY ac.id DESC LIMIT 8`,
  );

  return (
    <>
      <Flash sp={sp} />
      <div className="mb-4">
        <div className="text-sm text-zinc-500">{t("สวัสดี")}</div>
        <h1 className="text-xl font-semibold">{me.name}</h1>
      </div>

      <form action="/mobile/assets" role="search" className="relative mb-4">
        <input name="q" type="search" enterKeyHint="search" autoComplete="off" placeholder={t("ค้นหาชื่อ รหัส RNP ซีเรียล ผู้ถือครอง...")} className="input h-12 rounded-xl pl-11 text-base" />
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400">🔍</span>
      </form>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Link href="/mobile/scan" className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl bg-orange-600 p-3 font-medium text-white shadow-sm active:bg-orange-700">
          <span className="text-2xl">📷</span>{t("สแกน QR")}
        </Link>
        <Link href="/mobile/bookings?status=ongoing" className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border border-zinc-200 bg-white p-3 font-medium text-zinc-800 shadow-sm active:bg-zinc-50">
          <span className="text-2xl">📥</span>{t("รับคืน / กำลังยืม")}
        </Link>
      </div>

      {overdue > 0 && (
        <Link href="/mobile/bookings?status=ongoing" className="mb-4 block rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          ⏰ {t("มีการยืม {n} รายการที่เกินกำหนดคืนแล้ว", { n: overdue })}
        </Link>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Tile href="/mobile/assets" label={t("ทรัพย์สินทั้งหมด")} value={total.n} cls="text-zinc-800" />
        <Tile href="/mobile/assets?status=available" label={t("พร้อมใช้งาน")} value={by.available ?? 0} cls="text-emerald-700" />
        <Tile href="/mobile/assets?status=checked_out" label={t("ถูกยืมออก")} value={by.checked_out ?? 0} cls="text-amber-700" />
        <Tile href="/mobile/assets?status=maintenance" label={t("ซ่อมบำรุง")} value={by.maintenance ?? 0} cls="text-orange-700" />
      </div>

      <MSection title={t("การจองที่กำลังดำเนินการ")} action={<Link href="/mobile/bookings" className="text-sm text-orange-700">{t("ดูทั้งหมด")}</Link>} flush>
        {bookings.length === 0 ? <MEmpty>{t("ยังไม่มีการจอง")}</MEmpty> : (
          <ul className="divide-y divide-zinc-100">{bookings.map((b) => <li key={b.id}><BookingRow b={b} /></li>)}</ul>
        )}
      </MSection>

      <MSection title={t("ความเคลื่อนไหวล่าสุด")} flush>
        {activity.length === 0 ? <MEmpty>{t("ยังไม่มีความเคลื่อนไหว")}</MEmpty> : (
          <ul className="divide-y divide-zinc-100">
            {activity.map((a) => (
              <li key={a.id}>
                <Link href={`/mobile/assets/${a.aid}`} className="flex gap-3 px-4 py-3 active:bg-orange-50">
                  <span className="mt-0.5 text-lg">{ICON[a.type] ?? "•"}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{a.title}</div>
                    <div className="line-clamp-2 text-sm text-zinc-600">{a.type === "note" ? a.message : t(a.message)}</div>
                    <div className="mt-0.5 text-xs text-zinc-400">{a.actor ?? t("ระบบ")} · {fmtDateTime(a.created_at)}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </MSection>
    </>
  );
}

import Link from "next/link";
import { all, get } from "@/lib/db";
import { ASSET_STATUS, bookingDisplayStatus, fmtDateTime, fmtMoney, nowLocal } from "@/lib/util";
import { PageHeader, Stat, BookingStatus, Empty } from "@/components/ui";

export default function Dashboard() {
  const total = get<{ n: number; v: number }>("SELECT COUNT(*) n, COALESCE(SUM(value),0) v FROM assets WHERE status != 'retired'")!;
  const byStatus = Object.fromEntries(all<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM assets GROUP BY status").map((r) => [r.status, r.n]));
  const byCategory = all<{ name: string; color: string; n: number }>(
    "SELECT COALESCE(c.name,'ไม่มีหมวดหมู่') name, COALESCE(c.color,'#a1a1aa') color, COUNT(*) n FROM assets a LEFT JOIN categories c ON c.id=a.category_id GROUP BY c.id ORDER BY n DESC",
  );
  const byLocation = all<{ id: number; name: string; n: number }>(
    "SELECT l.id, l.name, COUNT(a.id) n FROM locations l LEFT JOIN assets a ON a.location_id=l.id GROUP BY l.id ORDER BY n DESC LIMIT 6",
  );
  const now = nowLocal();
  const bookings = all<any>(
    `SELECT b.*, m.name custodian, (SELECT COUNT(*) FROM booking_assets WHERE booking_id=b.id) n
     FROM bookings b LEFT JOIN members m ON m.id=b.custodian_id
     WHERE b.status IN ('reserved','ongoing') ORDER BY CASE WHEN b.status='ongoing' THEN 0 ELSE 1 END, b.start_at LIMIT 8`,
  );
  const overdue = bookings.filter((b) => b.status === "ongoing" && b.end_at < now).length;
  const activity = all<any>(
    `SELECT ac.*, a.title, a.id aid, a.code, a.rnp_code, m.name actor FROM activities ac
     LEFT JOIN assets a ON a.id=ac.asset_id LEFT JOIN members m ON m.id=ac.actor_id
     WHERE ac.asset_id IS NOT NULL ORDER BY ac.id DESC LIMIT 15`,
  );
  const max = Math.max(1, ...byCategory.map((c) => c.n));

  return (
    <>
      <PageHeader
        title="แดชบอร์ด"
        subtitle="ภาพรวมทรัพย์สินขององค์กร"
        actions={<>
          <Link href="/bookings/new" className="btn-secondary">+ สร้างการจอง</Link>
          <Link href="/assets/new" className="btn-primary">+ เพิ่มทรัพย์สิน</Link>
        </>}
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="ทรัพย์สินทั้งหมด" value={total.n} href="/assets" />
        <Stat label="มูลค่ารวม" value={<span className="text-2xl">{fmtMoney(total.v)}</span>} />
        <Stat label={ASSET_STATUS.available.label} value={byStatus.available ?? 0} tone="emerald" href="/assets?status=available" />
        <Stat label="ถูกยืม / มีผู้ดูแล" value={(byStatus.checked_out ?? 0) + (byStatus.in_custody ?? 0)} tone="sky" href="/assets?status=checked_out" />
      </div>
      {overdue > 0 && (
        <Link href="/bookings?status=ongoing" className="mt-4 block rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          ⏰ มีการยืม {overdue} รายการที่เกินกำหนดคืนแล้ว
        </Link>
      )}

      <div className="card mt-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3">
          <h2 className="font-semibold">ความเคลื่อนไหวล่าสุด</h2>
          <span className="text-xs text-zinc-500">{activity.length} รายการล่าสุด</span>
        </div>
        {activity.length === 0 ? <Empty>ยังไม่มีความเคลื่อนไหว</Empty> : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-zinc-100">
              <thead className="bg-zinc-50">
                <tr><th className="th whitespace-nowrap">เวลา</th><th className="th">ทรัพย์สิน</th><th className="th">รายละเอียด</th><th className="th whitespace-nowrap">ทำรายการโดย</th></tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm">
                {activity.map((a) => (
                  <tr key={a.id} className="hover:bg-zinc-50">
                    <td className="td whitespace-nowrap text-zinc-500">{fmtDateTime(a.created_at)}</td>
                    <td className="td">
                      <Link href={`/assets/${a.aid}`} className="font-medium hover:underline">{a.title}</Link>
                      <div className="font-mono text-xs text-zinc-400">{a.rnp_code ?? a.code}</div>
                    </td>
                    <td className="td text-zinc-700">{a.message}</td>
                    <td className="td whitespace-nowrap text-zinc-600">{a.actor ?? "ระบบ"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">การจองที่กำลังดำเนินการ</h2>
            <Link href="/bookings" className="text-sm text-orange-700 hover:underline">ดูทั้งหมด</Link>
          </div>
          {bookings.length === 0 ? <Empty>ยังไม่มีการจอง</Empty> : (
            <ul className="divide-y divide-zinc-100">
              {bookings.map((b) => (
                <li key={b.id}>
                  <Link href={`/bookings/${b.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-zinc-50">
                    <div>
                      <div className="font-medium">{b.name}</div>
                      <div className="text-xs text-zinc-500">{b.custodian ?? "-"} · {b.n} รายการ · {fmtDateTime(b.start_at)} → {fmtDateTime(b.end_at)}</div>
                    </div>
                    <BookingStatus status={bookingDisplayStatus(b)} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-semibold">ตามสถานะ</h2>
          <ul className="space-y-2 text-sm">
            {Object.entries(ASSET_STATUS).map(([k, s]) => (
              <li key={k}>
                <Link href={`/assets?status=${k}`} className="flex items-center justify-between hover:underline">
                  <span className={`rounded-full px-2 py-0.5 text-xs ${s.cls}`}>{s.label}</span>
                  <span className="font-medium">{byStatus[k] ?? 0}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-semibold">ตามหมวดหมู่</h2>
          <ul className="space-y-2.5">
            {byCategory.map((c) => (
              <li key={c.name} className="text-sm">
                <div className="mb-1 flex justify-between"><span>{c.name}</span><span className="text-zinc-500">{c.n}</span></div>
                <div className="h-2 rounded-full bg-zinc-100"><div className="h-2 rounded-full" style={{ width: `${(c.n / max) * 100}%`, background: c.color }} /></div>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-semibold">ตามสถานที่</h2>
          <ul className="divide-y divide-zinc-100 text-sm">
            {byLocation.map((l) => (
              <li key={l.id}><Link href={`/locations/${l.id}`} className="flex justify-between py-2 hover:underline"><span>📍 {l.name}</span><span className="text-zinc-500">{l.n}</span></Link></li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

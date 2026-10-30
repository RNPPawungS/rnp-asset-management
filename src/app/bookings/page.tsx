import Link from "next/link";
import { all } from "@/lib/db";
import { BOOKING_STATUS, bookingDisplayStatus, fmtDateTime } from "@/lib/util";
import { BookingStatus, Empty, Flash, PageHeader } from "@/components/ui";

export default async function Bookings({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tab = sp.status ?? "active";
  const filter =
    tab === "active" ? "b.status IN ('draft','reserved','ongoing')" : tab === "all" ? "1=1" : "b.status = ?";
  const bookings = all<any>(
    `SELECT b.*, m.name custodian, (SELECT COUNT(*) FROM booking_assets WHERE booking_id=b.id) n
     FROM bookings b LEFT JOIN members m ON m.id=b.custodian_id WHERE ${filter} ORDER BY b.start_at DESC`,
    ...(["active", "all"].includes(tab) ? [] : [tab]),
  );
  const tabs = [["active", "กำลังดำเนินการ"], ["draft", "ร่าง"], ["reserved", "จองแล้ว"], ["ongoing", "กำลังยืม"], ["completed", "คืนแล้ว"], ["cancelled", "ยกเลิก"], ["all", "ทั้งหมด"]];
  return (
    <>
      <PageHeader title="การจอง / ยืม-คืน" subtitle="จองทรัพย์สินล่วงหน้า เช็คเอาท์เมื่อรับของ และเช็คอินเมื่อคืน" actions={<Link href="/bookings/new" className="btn-primary">+ สร้างการจอง</Link>} />
      <Flash sp={sp} />
      <div className="mb-4 flex flex-wrap gap-1 border-b border-zinc-200">
        {tabs.map(([k, label]) => (
          <Link key={k} href={`/bookings?status=${k}`} className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? "border-orange-600 font-medium text-orange-700" : "border-transparent text-zinc-500 hover:text-zinc-800"}`}>{label}</Link>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="min-w-full divide-y divide-zinc-100">
          <thead className="bg-zinc-50"><tr><th className="th">การจอง</th><th className="th">สถานะ</th><th className="th">ผู้ยืม</th><th className="th">เริ่ม</th><th className="th">สิ้นสุด</th><th className="th text-right">จำนวน</th></tr></thead>
          <tbody className="divide-y divide-zinc-100">
            {bookings.map((b) => (
              <tr key={b.id} className="hover:bg-zinc-50">
                <td className="td"><Link href={`/bookings/${b.id}`} className="font-medium hover:underline">{b.name}</Link></td>
                <td className="td"><BookingStatus status={bookingDisplayStatus(b)} /></td>
                <td className="td">{b.custodian ?? "-"}</td>
                <td className="td">{fmtDateTime(b.start_at)}</td>
                <td className="td">{fmtDateTime(b.end_at)}</td>
                <td className="td text-right">{b.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {bookings.length === 0 && <Empty>ไม่มีการจองใน{BOOKING_STATUS[tab]?.label ? `สถานะ "${BOOKING_STATUS[tab].label}"` : "รายการนี้"}</Empty>}
      </div>
    </>
  );
}

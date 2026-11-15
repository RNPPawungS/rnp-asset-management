import Link from "next/link";
import { notFound } from "next/navigation";
import { all, get } from "@/lib/db";
import { bookingDisplayStatus } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { BookingStatus, Flash } from "@/components/ui";
import { AssetRow, MEmpty, MSection } from "@/components/mobile-ui";
import { bookingTransition } from "../../../actions";

function Action({ id, action, label, cls }: { id: number; action: string; label: string; cls: string }) {
  return (
    <form action={bookingTransition}>
      <input type="hidden" name="booking_id" value={id} />
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="back" value={`/mobile/bookings/${id}`} />
      <button className={`${cls} w-full py-3.5 text-base`}>{label}</button>
    </form>
  );
}

export default async function MobileBooking({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, fmtDateTime } = await getI18n();
  const b = get<any>(
    "SELECT b.*, m.name custodian, m.phone, c.name creator FROM bookings b LEFT JOIN members m ON m.id=b.custodian_id LEFT JOIN members c ON c.id=b.created_by WHERE b.id=?",
    Number(id),
  );
  if (!b) notFound();
  const assets = all<any>(
    `SELECT a.*, l.name loc, h.name holder FROM assets a JOIN booking_assets ba ON ba.asset_id=a.id
     LEFT JOIN locations l ON l.id=a.location_id LEFT JOIN members h ON h.id=a.holder_id
     WHERE ba.booking_id=? ORDER BY a.title`,
    b.id,
  );
  const status = bookingDisplayStatus(b);
  const steps = [["draft", "ร่าง"], ["reserved", "จองแล้ว"], ["ongoing", "กำลังยืม"], ["completed", "คืนแล้ว"]];
  const cur = steps.findIndex(([x]) => x === b.status);

  return (
    <>
      <Link href="/mobile/bookings" className="-ml-2 mb-1 inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-orange-700">‹ {t("การจอง")}</Link>
      <Flash sp={sp} />

      <section className="card mb-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-xl font-semibold leading-snug">{b.name}</h1>
          <BookingStatus status={status} />
        </div>
        <dl className="mt-3 space-y-1.5 text-sm">
          <div className="flex gap-2"><dt className="text-zinc-500">{t("ผู้ยืม:")}</dt><dd className="font-medium">{b.custodian ?? "-"}</dd></div>
          {b.phone && <div><a href={`tel:${b.phone}`} className="inline-flex min-h-10 items-center text-orange-700">📞 {b.phone}</a></div>}
          <div className="flex gap-2"><dt className="text-zinc-500">{t("เริ่ม")}</dt><dd>{fmtDateTime(b.start_at)}</dd></div>
          <div className="flex gap-2"><dt className="text-zinc-500">{t("สิ้นสุด")}</dt><dd className={status === "overdue" ? "font-medium text-red-700" : ""}>{fmtDateTime(b.end_at)}</dd></div>
        </dl>
        {b.notes && <p className="mt-3 whitespace-pre-line rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-700">{b.notes}</p>}
        <ol className="mt-4 grid grid-cols-4 gap-1 text-center text-[11px]">
          {steps.map(([k, label], i) => (
            <li key={k} className={`rounded-full py-1.5 ${b.status !== "cancelled" && i <= cur ? "bg-orange-600 text-white" : "bg-zinc-200 text-zinc-500"}`}>{t(label)}</li>
          ))}
        </ol>
      </section>

      <div className="mb-4 space-y-2">
        {b.status === "draft" && <Action id={b.id} action="reserve" label={`✓ ${t("ยืนยันการจอง")}`} cls="btn-primary" />}
        {b.status === "reserved" && <Action id={b.id} action="checkout" label={`📤 ${t("เช็คเอาท์ (ส่งมอบของ)")}`} cls="btn-primary" />}
        {b.status === "ongoing" && <Action id={b.id} action="checkin" label={`📥 ${t("เช็คอิน (รับคืน)")}`} cls="btn-primary" />}
        {["draft", "reserved"].includes(b.status) && <Action id={b.id} action="cancel" label={t("ยกเลิกการจอง")} cls="btn-secondary" />}
      </div>

      <MSection title={t("ทรัพย์สินในการจอง ({n})", { n: assets.length })} flush>
        {assets.length === 0 ? <MEmpty>{t("ยังไม่มีทรัพย์สินในการจองนี้")}</MEmpty> : (
          <ul className="divide-y divide-zinc-100">{assets.map((a) => <li key={a.id}><AssetRow a={a} /></li>)}</ul>
        )}
      </MSection>
      <Link href={`/bookings/${b.id}`} className="block py-2 text-center text-sm text-zinc-500 underline">{t("แก้ไขรายการในเวอร์ชันเต็ม")}</Link>
    </>
  );
}

import Link from "next/link";
import { PersonPicker } from "@/components/person-picker";
import { notFound } from "next/navigation";
import { all, get } from "@/lib/db";
import { bookingDisplayStatus, MEMBERS_SQL, personLabel } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { AssetStatus, BookingStatus, Field, Flash, Thumb } from "@/components/ui";
import { bookingAddAssets, bookingRemoveAsset, bookingTransition, updateBooking } from "../../actions";

function Action({ id, action, label, cls = "btn-primary" }: { id: number; action: string; label: string; cls?: string }) {
  return (
    <form action={bookingTransition}>
      <input type="hidden" name="booking_id" value={id} />
      <input type="hidden" name="action" value={action} />
      <button className={cls}>{label}</button>
    </form>
  );
}

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, fmtDateTime } = await getI18n();
  const b = get<any>(
    "SELECT b.*, m.name custodian, c.name creator FROM bookings b LEFT JOIN members m ON m.id=b.custodian_id LEFT JOIN members c ON c.id=b.created_by WHERE b.id=?",
    Number(id),
  );
  if (!b) notFound();
  const assets = all<any>(
    `SELECT a.*, m.name holder FROM assets a JOIN booking_assets ba ON ba.asset_id=a.id LEFT JOIN members m ON m.id=a.custodian_id
     WHERE ba.booking_id=? ORDER BY a.title`,
    b.id,
  );
  const editable = ["draft", "reserved"].includes(b.status);
  const available = editable
    ? all<any>("SELECT * FROM assets WHERE status != 'retired' AND id NOT IN (SELECT asset_id FROM booking_assets WHERE booking_id=?) ORDER BY title", b.id)
    : [];
  const members = all<any>(`${MEMBERS_SQL} ORDER BY m.name`);
  const status = bookingDisplayStatus(b);

  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><Link href="/bookings" className="hover:underline">{t("การจอง")}</Link> / {b.name}</div>
      <Flash sp={sp} />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{b.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-zinc-600">
            <BookingStatus status={status} />
            <span>{t("ผู้ยืม:")} <b>{b.custodian ?? "-"}</b></span>
            <span>· {fmtDateTime(b.start_at)} → {fmtDateTime(b.end_at)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {b.status === "draft" && <Action id={b.id} action="reserve" label={`✓ ${t("ยืนยันการจอง")}`} />}
          {b.status === "reserved" && <Action id={b.id} action="checkout" label={`📤 ${t("เช็คเอาท์ (ส่งมอบของ)")}`} />}
          {b.status === "ongoing" && <Action id={b.id} action="checkin" label={`📥 ${t("เช็คอิน (รับคืน)")}`} />}
          {editable && <Action id={b.id} action="cancel" label={t("ยกเลิกการจอง")} cls="btn-secondary" />}
          {["draft", "cancelled", "completed"].includes(b.status) && <Action id={b.id} action="delete" label={t("ลบ")} cls="btn-danger" />}
        </div>
      </div>

      <ol className="mb-6 grid grid-cols-4 gap-2 text-center text-xs">
        {[["draft", "ร่าง"], ["reserved", "จองแล้ว"], ["ongoing", "กำลังยืม"], ["completed", "คืนแล้ว"]].map(([k, label], i, arr) => {
          const cur = arr.findIndex(([x]) => x === b.status);
          const doneStep = b.status !== "cancelled" && i <= cur;
          return <li key={k} className={`rounded-full py-1.5 ${doneStep ? "bg-orange-600 text-white" : "bg-zinc-200 text-zinc-500"}`}>{i + 1}. {t(label)}</li>;
        })}
      </ol>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="border-b border-zinc-100 px-5 py-3 font-semibold">{t("ทรัพย์สินในการจอง ({n})", { n: assets.length })}</div>
          <ul className="divide-y divide-zinc-100">
            {assets.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                <Thumb image={a.image} title={a.title} />
                <div className="min-w-0 flex-1">
                  <Link href={`/assets/${a.id}`} className="font-medium hover:underline">{a.title}</Link>
                  <div className="text-xs text-zinc-500">{a.rnp_code || a.code}{a.holder && ` · ${t("อยู่กับ {name}", { name: a.holder })}`}</div>
                </div>
                <AssetStatus status={a.status} />
                {editable && (
                  <form action={bookingRemoveAsset}>
                    <input type="hidden" name="booking_id" value={b.id} />
                    <input type="hidden" name="asset_id" value={a.id} />
                    <button className="btn-secondary btn-sm" title={t("นำออก")}>✕</button>
                  </form>
                )}
              </li>
            ))}
            {assets.length === 0 && <li className="px-5 py-8 text-center text-sm text-zinc-500">{t("ยังไม่มีทรัพย์สิน")}</li>}
          </ul>
          {editable && (
            <form action={bookingAddAssets} className="grid gap-2 border-t border-zinc-100 p-4 sm:grid-cols-[1fr_auto]">
              <input type="hidden" name="booking_id" value={b.id} />
              <select name="asset_ids" className="input" defaultValue="">
                <option value="">+ {t("เลือกทรัพย์สิน")}</option>
                {available.map((a) => <option key={a.id} value={a.id}>{a.title} ({a.rnp_code || a.code})</option>)}
              </select>
              <button className="btn-secondary">{t("เพิ่ม")}</button>
            </form>
          )}
        </div>

        <div className="card p-5">
          {editable ? (
            <form action={updateBooking} className="space-y-3">
              <h2 className="font-semibold">{t("รายละเอียด")}</h2>
              <input type="hidden" name="id" value={b.id} />
              <Field label={t("ชื่อ")}><input name="name" defaultValue={b.name} className="input" /></Field>
              <Field label={t("ผู้ยืม")}>
                <PersonPicker name="custodian_id" defaultValue={b.custodian_id} options={members.map((m) => ({ id: m.id, label: personLabel(m) }))} />
              </Field>
              <Field label={t("เริ่ม")}><input type="datetime-local" name="start_at" defaultValue={b.start_at} className="input" /></Field>
              <Field label={t("สิ้นสุด")}><input type="datetime-local" name="end_at" defaultValue={b.end_at} className="input" /></Field>
              <Field label={t("หมายเหตุ")}><textarea name="notes" defaultValue={b.notes ?? ""} rows={3} className="input" /></Field>
              <button className="btn-secondary w-full">{t("บันทึก")}</button>
            </form>
          ) : (
            <dl className="space-y-3 text-sm">
              <h2 className="font-semibold">{t("รายละเอียด")}</h2>
              <div><dt className="text-zinc-500">{t("หมายเหตุ")}</dt><dd className="whitespace-pre-line">{b.notes || "-"}</dd></div>
            </dl>
          )}
          <p className="mt-4 text-xs text-zinc-400">{t("สร้างโดย {name}", { name: b.creator ?? "-" })} · {fmtDateTime(b.created_at)}</p>
        </div>
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { all, get } from "@/lib/db";
import { MEMBERS_SQL, personLabel } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { AssetStatus, CategoryBadge, Flash, Thumb } from "@/components/ui";
import { BookingRow, MSection } from "@/components/mobile-ui";
import { addNote, assignCustody, releaseCustody, setHolder } from "../../../actions";

const ICON: Record<string, string> = {
  note: "📝", created: "✨", updated: "✏️", custody: "🙋", release: "↩️", checkout: "📤", checkin: "📥", location: "📍", booking: "📅",
};
const HISTORY = 15;

export default async function MobileAsset({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, fmtDate, fmtDateTime, fmtMoney } = await getI18n();
  const a = get<any>(
    `SELECT a.*, c.name cat, c.color, l.name loc, m.name custodian, h.name holder, h.employee_code holder_code FROM assets a
     LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN locations l ON l.id=a.location_id
     LEFT JOIN members m ON m.id=a.custodian_id LEFT JOIN members h ON h.id=a.holder_id WHERE a.id=?`,
    Number(id),
  );
  if (!a) notFound();
  const back = `/mobile/assets/${a.id}`;
  const tags = all<any>("SELECT t.name FROM tags t JOIN asset_tags at ON at.tag_id=t.id WHERE at.asset_id=? ORDER BY t.name", a.id);
  const custodians = all<any>(`${MEMBERS_SQL} WHERE m.is_custodian = 1 ORDER BY m.name`);
  const holders = all<any>(`${MEMBERS_SQL} ORDER BY m.name`);
  const showAll = sp.history === "all";
  const activity = all<any>(
    `SELECT ac.*, m.name actor FROM activities ac LEFT JOIN members m ON m.id=ac.actor_id WHERE ac.asset_id=? ORDER BY ac.id DESC ${showAll ? "" : `LIMIT ${HISTORY + 1}`}`,
    a.id,
  );
  const more = !showAll && activity.length > HISTORY;
  const bookings = all<any>(
    `SELECT b.*, m.name custodian, (SELECT COUNT(*) FROM booking_assets WHERE booking_id=b.id) n FROM bookings b
     JOIN booking_assets ba ON ba.booking_id=b.id LEFT JOIN members m ON m.id=b.custodian_id
     WHERE ba.asset_id=? AND b.status IN ('draft','reserved','ongoing') ORDER BY b.start_at`,
    a.id,
  );

  const details: [string, React.ReactNode][] = [
    [t("รหัสทรัพย์สิน RNP"), <span key="r" className="font-mono font-medium">{a.rnp_code || "-"}</span>],
    [t("รหัสในระบบ"), <span key="c" className="font-mono">{a.code}</span>],
    [t("หมวดหมู่"), <CategoryBadge key="cat" name={a.cat} color={a.color} />],
    [t("สถานที่"), a.loc ? `📍 ${a.loc}` : "-"],
    [t("ผู้ถือครอง"), a.holder ? <span key="h">{a.holder}{a.holder_code && <span className="ml-1 font-mono text-xs text-zinc-500">{a.holder_code}</span>}</span> : "-"],
    [t("ผู้ดูแล"), a.custodian ?? "-"],
    [t("หมายเลขซีเรียล"), a.serial_number ? <span key="s" className="font-mono">{a.serial_number}</span> : "-"],
    [t("มูลค่า"), fmtMoney(a.value)],
    [t("วันที่ซื้อ"), fmtDate(a.purchase_date)],
    [t("แท็ก"), tags.length ? tags.map((tg) => <span key={tg.name} className="ml-1 inline-block rounded bg-zinc-100 px-2 py-0.5 text-xs">{tg.name}</span>) : "-"],
  ];

  return (
    <>
      <Link href="/mobile/assets" className="-ml-2 mb-1 inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-orange-700">‹ {t("ทรัพย์สิน")}</Link>
      <Flash sp={sp} />

      <section className="card mb-4 overflow-hidden">
        {a.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/uploads/${a.image}`} alt={a.title} className="max-h-72 w-full bg-zinc-50 object-contain" />
        )}
        <div className="flex items-start gap-3 p-4">
          {!a.image && <Thumb image={null} title={a.title} size={56} />}
          <div className="min-w-0 flex-1">
            <div className="font-mono text-sm text-zinc-500">{a.rnp_code || a.code}</div>
            <h1 className="text-xl font-semibold leading-snug">{a.title}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <AssetStatus status={a.status} />
              {a.custodian && <span className="text-sm text-zinc-600">{t("โดย {name}", { name: a.custodian })}</span>}
            </div>
          </div>
        </div>
        {a.description && <p className="whitespace-pre-line border-t border-zinc-100 px-4 py-3 text-sm text-zinc-700">{a.description}</p>}
      </section>

      <MSection title={t("รายละเอียด")} flush>
        <dl className="divide-y divide-zinc-100 text-sm">
          {details.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 px-4 py-3">
              <dt className="shrink-0 text-zinc-500">{k}</dt><dd className="min-w-0 break-words text-right">{v}</dd>
            </div>
          ))}
        </dl>
      </MSection>

      <MSection title={t("เพิ่มบันทึก")}>
        <form action={addNote} className="space-y-2">
          <input type="hidden" name="asset_id" value={a.id} />
          <input type="hidden" name="back" value={back} />
          <textarea name="note" rows={2} required className="input text-base" placeholder={t("เพิ่มบันทึก เช่น ส่งซ่อม, ตรวจสภาพแล้ว...")} />
          <button className="btn-primary w-full py-3 text-base">📝 {t("บันทึก")}</button>
        </form>
      </MSection>

      <MSection title={t("ผู้ถือครอง")}>
        <form action={setHolder} className="space-y-2">
          <input type="hidden" name="asset_id" value={a.id} />
          <input type="hidden" name="back" value={back} />
          <select name="holder_id" className="input h-12 text-base" defaultValue={a.holder_id ?? ""}>
            <option value="">{t("— ไม่ระบุ —")}</option>
            {holders.map((m) => <option key={m.id} value={m.id}>{personLabel(m)}</option>)}
          </select>
          <button className="btn-secondary w-full py-3 text-base">{t("บันทึกผู้ถือครอง")}</button>
        </form>
      </MSection>

      <MSection title={t("ผู้ดูแล (Custody)")}>
        {a.status === "available" && (
          <form action={assignCustody} className="space-y-2">
            <input type="hidden" name="asset_id" value={a.id} />
            <input type="hidden" name="back" value={back} />
            <select name="member_id" className="input h-12 text-base" required defaultValue="">
              <option value="" disabled>{t("เลือกจากรายชื่อผู้ดูแล")}</option>
              {custodians.map((m) => <option key={m.id} value={m.id}>{personLabel(m)}</option>)}
            </select>
            <button className="btn-primary w-full py-3 text-base">🙋 {t("มอบหมายให้ดูแล")}</button>
          </form>
        )}
        {a.status === "in_custody" && (
          <form action={releaseCustody} className="space-y-3">
            <input type="hidden" name="asset_id" value={a.id} />
            <input type="hidden" name="back" value={back} />
            <p className="text-sm">{t("ปัจจุบันอยู่กับ")} <b>{a.custodian}</b></p>
            <button className="btn-primary w-full py-3 text-base">↩️ {t("รับคืน")}</button>
          </form>
        )}
        {a.status === "checked_out" && <p className="text-sm text-zinc-600">{t("ถูกยืมผ่านการจอง โดย")} <b>{a.custodian}</b> — {t("รับคืนได้ที่หน้าการจอง")}</p>}
        {["maintenance", "retired"].includes(a.status) && <p className="text-sm text-zinc-600">{t("ไม่สามารถมอบหมายได้ระหว่างสถานะนี้")}</p>}
      </MSection>

      {bookings.length > 0 && (
        <MSection title={t("การจองที่เกี่ยวข้อง")} flush>
          <ul className="divide-y divide-zinc-100">{bookings.map((b) => <li key={b.id}><BookingRow b={b} /></li>)}</ul>
        </MSection>
      )}

      <MSection title={t("บันทึกและประวัติ")}>
        <ol className="relative space-y-4 border-l border-zinc-200 pl-6">
          {activity.slice(0, showAll ? undefined : HISTORY).map((x) => (
            <li key={x.id}>
              <span className="absolute -left-3 flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm ring-1 ring-zinc-200">{ICON[x.type] ?? "•"}</span>
              <div className={`text-sm ${x.type === "note" ? "rounded-lg bg-amber-50 px-3 py-2" : ""}`}>{x.type === "note" ? x.message : t(x.message)}</div>
              <div className="mt-0.5 text-xs text-zinc-400">{x.actor ?? t("ระบบ")} · {fmtDateTime(x.created_at)}</div>
            </li>
          ))}
        </ol>
        {more && <Link href={`${back}?history=all`} className="btn-secondary mt-4 w-full py-3">{t("ดูประวัติทั้งหมด")}</Link>}
      </MSection>

      <div className="grid grid-cols-2 gap-3">
        <Link href={`/bookings/new?asset=${a.id}`} className="btn-secondary py-3">📅 {t("จอง")}</Link>
        <Link href={`/assets/${a.id}/edit`} className="btn-secondary py-3">✏️ {t("แก้ไข")}</Link>
      </div>
      <Link href={`/assets/${a.id}`} className="mt-3 block py-2 text-center text-sm text-zinc-500 underline">{t("เปิดในเวอร์ชันเต็ม")}</Link>
    </>
  );
}

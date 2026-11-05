import { ConfirmButton } from "@/components/confirm-button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { all, get } from "@/lib/db";
import { bookingDisplayStatus } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { assetQr } from "@/lib/qr";
import { AssetStatus, BookingStatus, CategoryBadge, Flash, Thumb } from "@/components/ui";
import { addNote, assignCustody, deleteAsset, releaseCustody, setHolder } from "../../actions";

const ICON: Record<string, string> = {
  note: "📝", created: "✨", updated: "✏️", custody: "🙋", release: "↩️", checkout: "📤", checkin: "📥", location: "📍", booking: "📅",
};

export default async function AssetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, fmtDate, fmtDateTime, fmtMoney } = await getI18n();
  const a = get<any>(
    `SELECT a.*, c.name cat, c.color, l.name loc, m.name custodian, m.employee_code custodian_code, h.name holder, h.employee_code holder_code FROM assets a
     LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN locations l ON l.id=a.location_id
     LEFT JOIN members m ON m.id=a.custodian_id LEFT JOIN members h ON h.id=a.holder_id WHERE a.id=?`,
    Number(id),
  );
  if (!a) notFound();
  const tags = all<any>("SELECT t.* FROM tags t JOIN asset_tags at ON at.tag_id=t.id WHERE at.asset_id=?", a.id);
  const custodians = all<any>("SELECT * FROM members WHERE is_custodian = 1 ORDER BY name");
  // Holders: everyone in the holder list, whatever their system role.
  const holders = all<any>("SELECT * FROM members ORDER BY name");
  const person = (m: any) => `${m.employee_code ? `${m.employee_code} · ` : ""}${m.name}${m.department ? ` (${m.department})` : ""}`;
  const activity = all<any>(
    "SELECT ac.*, m.name actor FROM activities ac LEFT JOIN members m ON m.id=ac.actor_id WHERE ac.asset_id=? ORDER BY ac.id DESC",
    a.id,
  );
  const bookings = all<any>(
    `SELECT b.*, m.name custodian FROM bookings b JOIN booking_assets ba ON ba.booking_id=b.id
     LEFT JOIN members m ON m.id=b.custodian_id WHERE ba.asset_id=? AND b.status IN ('draft','reserved','ongoing') ORDER BY b.start_at`,
    a.id,
  );
  const qr = await assetQr(a.code);

  const details: [string, React.ReactNode][] = [
    [t("รหัสทรัพย์สิน RNP"), <span key="r" className="font-mono font-medium">{a.rnp_code || "-"}</span>],
    [t("รหัสในระบบ"), <span key="c" className="font-mono">{a.code}</span>],
    [t("หมวดหมู่"), <CategoryBadge key="cat" name={a.cat} color={a.color} />],
    [t("สถานที่"), a.loc ? <Link key="l" className="hover:underline" href={`/locations/${a.location_id}`}>📍 {a.loc}</Link> : "-"],
    [t("ผู้ถือครอง"), a.holder ? <Link key="h" className="hover:underline" href={`/members/${a.holder_id}`}>{a.holder}{a.holder_code && <span className="ml-1 font-mono text-xs text-zinc-500">{a.holder_code}</span>}</Link> : "-"],
    [t("ผู้ดูแล"), a.custodian ? <Link key="m" className="hover:underline" href={`/members/${a.custodian_id}`}>{a.custodian}{a.custodian_code && <span className="ml-1 font-mono text-xs text-zinc-500">{a.custodian_code}</span>}</Link> : "-"],
    [t("หมายเลขซีเรียล"), a.serial_number || "-"],
    [t("มูลค่า"), fmtMoney(a.value)],
    [t("วันที่ซื้อ"), fmtDate(a.purchase_date)],
    [t("แท็ก"), tags.length ? tags.map((tg) => <span key={tg.id} className="mr-1 rounded bg-zinc-100 px-2 py-0.5 text-xs">{tg.name}</span>) : "-"],
  ];

  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><Link href="/assets" className="hover:underline">{t("ทรัพย์สิน")}</Link> / {a.rnp_code || a.code}</div>
      <Flash sp={sp} />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Thumb image={a.image} title={a.title} size={72} />
          <div>
            {a.rnp_code && <div className="font-mono text-sm text-zinc-500">{a.rnp_code}</div>}
            <h1 className="text-2xl font-semibold">{a.title}</h1>
            <div className="mt-1 flex items-center gap-2"><AssetStatus status={a.status} />{a.custodian && <span className="text-sm text-zinc-600">{t("โดย {name}", { name: a.custodian })}</span>}</div>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href={`/bookings/new?asset=${a.id}`} className="btn-secondary">📅 {t("จอง")}</Link>
          <Link href={`/assets/${a.id}/edit`} className="btn-secondary">{t("แก้ไข")}</Link>
          <form action={deleteAsset}>
            <input type="hidden" name="id" value={a.id} />
            <ConfirmButton>{t("ลบ")}</ConfirmButton>
          </form>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {a.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/uploads/${a.image}`} alt={a.title} className="card max-h-96 w-full object-contain p-2" />
          )}
          <div className="card p-5">
            <h2 className="mb-3 font-semibold">{t("รายละเอียด")}</h2>
            {a.description && <p className="mb-4 whitespace-pre-line text-sm text-zinc-700">{a.description}</p>}
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {details.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-zinc-100 pb-2">
                  <dt className="text-zinc-500">{k}</dt><dd className="text-right">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 font-semibold">{t("บันทึกและประวัติ")}</h2>
            <form action={addNote} className="mb-5 flex gap-2">
              <input type="hidden" name="asset_id" value={a.id} />
              <input name="note" className="input" placeholder={t("เพิ่มบันทึก เช่น ส่งซ่อม, ตรวจสภาพแล้ว...")} />
              <button className="btn-primary whitespace-nowrap">{t("บันทึก")}</button>
            </form>
            <ol className="relative space-y-4 border-l border-zinc-200 pl-6">
              {activity.map((x) => (
                <li key={x.id}>
                  <span className="absolute -left-3 flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm ring-1 ring-zinc-200">{ICON[x.type] ?? "•"}</span>
                  <div className={`text-sm ${x.type === "note" ? "rounded-lg bg-amber-50 px-3 py-2" : ""}`}>{x.type === "note" ? x.message : t(x.message)}</div>
                  <div className="mt-0.5 text-xs text-zinc-400">{x.actor ?? t("ระบบ")} · {fmtDateTime(x.created_at)}</div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h2 className="mb-3 font-semibold">{t("ผู้ถือครอง")}</h2>
            <form action={setHolder} className="space-y-2">
              <input type="hidden" name="asset_id" value={a.id} />
              <select name="holder_id" className="input" defaultValue={a.holder_id ?? ""}>
                <option value="">{t("— ไม่ระบุ —")}</option>
                {holders.map((m) => <option key={m.id} value={m.id}>{person(m)}</option>)}
              </select>
              <button className="btn-primary w-full">{t("บันทึกผู้ถือครอง")}</button>
              <Link href="/members" className="block text-center text-xs text-zinc-500 hover:underline">{t("จัดการรายชื่อผู้ถือครอง")}</Link>
            </form>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 font-semibold">{t("ผู้ดูแล (Custody)")}</h2>
            {a.status === "available" && (
              <form action={assignCustody} className="space-y-2">
                <input type="hidden" name="asset_id" value={a.id} />
                <select name="member_id" className="input" required defaultValue="">
                  <option value="" disabled>{t("เลือกจากรายชื่อผู้ดูแล")}</option>
                  {custodians.map((m) => <option key={m.id} value={m.id}>{person(m)}</option>)}
                </select>
                <button className="btn-primary w-full">{t("มอบหมายให้ดูแล")}</button>
                <Link href="/custodians" className="block text-center text-xs text-zinc-500 hover:underline">{t("จัดการรายชื่อผู้ดูแล")}</Link>
              </form>
            )}
            {a.status === "in_custody" && (
              <form action={releaseCustody} className="space-y-3">
                <input type="hidden" name="asset_id" value={a.id} />
                <p className="text-sm">{t("ปัจจุบันอยู่กับ")} <b>{a.custodian}</b></p>
                <button className="btn-secondary w-full">{t("รับคืน")}</button>
              </form>
            )}
            {a.status === "checked_out" && <p className="text-sm text-zinc-600">{t("ถูกยืมผ่านการจอง โดย")} <b>{a.custodian}</b> — {t("รับคืนได้ที่หน้าการจอง")}</p>}
            {["maintenance", "retired"].includes(a.status) && <p className="text-sm text-zinc-600">{t("ไม่สามารถมอบหมายได้ระหว่างสถานะนี้")}</p>}
          </div>

          <div className="card p-5">
            <h2 className="mb-3 font-semibold">QR Code</h2>
            <div className="flex flex-col items-center">
              <div className="w-40" dangerouslySetInnerHTML={{ __html: qr.svg }} />
              <div className="mt-2 font-mono text-sm">{a.rnp_code || a.code}</div>
              <a href={`/labels?ids=${a.id}`} className="btn-secondary btn-sm mt-3">🖨️ {t("พิมพ์ป้าย")}</a>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 font-semibold">{t("การจองที่เกี่ยวข้อง")}</h2>
            {bookings.length === 0 ? <p className="text-sm text-zinc-500">{t("ไม่มีการจอง")}</p> : (
              <ul className="space-y-2">
                {bookings.map((b) => (
                  <li key={b.id}>
                    <Link href={`/bookings/${b.id}`} className="block rounded-lg border border-zinc-100 p-2.5 text-sm hover:bg-zinc-50">
                      <div className="flex items-center justify-between"><span className="font-medium">{b.name}</span><BookingStatus status={bookingDisplayStatus(b)} /></div>
                      <div className="text-xs text-zinc-500">{b.custodian ?? "-"} · {fmtDateTime(b.start_at)} → {fmtDateTime(b.end_at)}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

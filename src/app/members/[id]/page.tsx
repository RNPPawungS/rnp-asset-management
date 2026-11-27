import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { all, get } from "@/lib/db";
import { BOOKING_STATUS, MEMBERS_SQL, ROLES, bookingDisplayStatus } from "@/lib/util";
import { DepartmentSelect } from "@/components/department-select";
import { getI18n } from "@/lib/i18n/server";
import { AssetList } from "@/components/asset-table";
import { BookingStatus, Field, Flash } from "@/components/ui";
import { deleteMember, saveMember } from "../../actions";
import { fieldData, ListTools } from "@/components/list-tools";

export default async function HolderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, fmtDateTime } = await getI18n();
  const m = get<any>(`${MEMBERS_SQL} WHERE m.id=?`, Number(id));
  if (!m) notFound();
  const held = all<any>("SELECT a.*, c.name custodian FROM assets a LEFT JOIN members c ON c.id=a.custodian_id WHERE a.holder_id=? ORDER BY a.title", m.id);
  const cared = all<any>("SELECT * FROM assets WHERE custodian_id=? ORDER BY title", m.id);
  const bookings = all<any>("SELECT * FROM bookings WHERE custodian_id=? ORDER BY start_at DESC", m.id);
  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><Link href="/members" className="hover:underline">{t("ผู้ถือครอง@@plural")}</Link> / {m.name}</div>
      <Flash sp={sp} />
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          {m.employee_code && <div className="font-mono text-sm text-zinc-500">{m.employee_code}</div>}
          <h1 className="text-2xl font-semibold">{m.name}</h1>
          <p className="text-sm text-zinc-500">
            {t(ROLES[m.role])}{m.is_custodian ? ` · ${t("ผู้ดูแลทรัพย์สิน")}` : ""} · {[m.position, m.department].filter(Boolean).join(" · ") || "-"} · {m.email || "-"}{m.phone ? ` · ${m.phone}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
        <a href={`/members/${m.id}/acknowledgement`} target="_blank" className="btn-primary">🖨️ {t("พิมพ์ใบรับทราบการถือครองทรัพย์สิน")}</a>
        {held.length > 0
          ? <span className="max-w-56 text-right text-xs text-zinc-500">{t("ลบได้เมื่อไม่มีทรัพย์สินที่ถือครองแล้ว (ตอนนี้ {n} รายการ)", { n: held.length })}</span>
          : <form action={deleteMember}><input type="hidden" name="id" value={m.id} /><ConfirmButton message={t("ลบ {name} ออกจากรายชื่อผู้ถือครอง?", { name: m.name })}>{t("ลบผู้ถือครอง")}</ConfirmButton></form>}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card">
            <div className="border-b border-zinc-100 px-5 py-3 font-semibold">{t("ทรัพย์สินที่ถือครอง ({n})", { n: held.length })}</div>
            <AssetList id="held-assets" assets={held} />
          </div>
          <div className="card">
            <div className="border-b border-zinc-100 px-5 py-3 font-semibold">{t("ทรัพย์สินที่ดูแล / ยืมอยู่ ({n})", { n: cared.length })}</div>
            <AssetList id="cared-assets" assets={cared} />
          </div>
          <div className="card">
            <div className="border-b border-zinc-100 px-5 py-3 font-semibold">{t("ประวัติการจอง")}</div>
            {bookings.length === 0 ? <div className="px-5 py-6 text-center text-sm text-zinc-500">{t("ยังไม่มีการจอง")}</div> : (
            <ListTools id="member-bookings" fields={[t("ชื่อการจอง"), t("สถานะ"), t("เริ่ม")]}>
            <ul className="divide-y divide-zinc-100">
              {bookings.map((b) => (
                <li key={b.id} {...fieldData([b.name, t(BOOKING_STATUS[bookingDisplayStatus(b)]?.label ?? b.status), fmtDateTime(b.start_at)], [null, null, b.start_at])}><Link href={`/bookings/${b.id}`} className="flex items-center justify-between px-5 py-3 text-sm hover:bg-zinc-50">
                  <span><b>{b.name}</b><span className="block text-xs text-zinc-500">{fmtDateTime(b.start_at)} → {fmtDateTime(b.end_at)}</span></span>
                  <BookingStatus status={bookingDisplayStatus(b)} />
                </Link></li>
              ))}
            </ul>
            </ListTools>
            )}
          </div>
        </div>
        <form action={saveMember} className="card h-fit space-y-3 p-5">
          <h2 className="font-semibold">{t("แก้ไขข้อมูล")}</h2>
          <input type="hidden" name="id" value={m.id} />
          <Field label={t("รหัสพนักงาน")}><input name="employee_code" defaultValue={m.employee_code ?? ""} className="input font-mono" /></Field>
          <Field label={t("ชื่อ-นามสกุล")}><input name="name" defaultValue={m.name} required className="input" /></Field>
          <Field label={t("ตำแหน่ง")}><input name="position" defaultValue={m.position ?? ""} className="input" /></Field>
          <Field label={t("แผนก")}><DepartmentSelect defaultValue={m.department_id} subDefault={m.sub_department_id} /></Field>
          <Field label={t("เบอร์โทร")}><input name="phone" defaultValue={m.phone ?? ""} className="input" /></Field>
          <Field label={t("อีเมล")}><input name="email" defaultValue={m.email ?? ""} className="input" /></Field>
          <Field label={t("บทบาทในระบบ")}>
            <select name="role" className="input" defaultValue={m.role}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
          </Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_custodian" defaultChecked={!!m.is_custodian} className="accent-orange-600" /> {t("อยู่ในรายชื่อผู้ดูแล")}</label>
          <button className="btn-secondary w-full">{t("บันทึก")}</button>
        </form>
      </div>
    </>
  );
}

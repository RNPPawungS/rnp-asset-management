import Link from "next/link";
import { ColumnFilter, ListTools } from "@/components/list-tools";
import { all } from "@/lib/db";
import { ROLES } from "@/lib/util";
import { Field, Flash, PageHeader } from "@/components/ui";
import { MasterNote } from "@/components/master-note";
import { deleteMember, saveMember } from "../actions";
import { ConfirmButton } from "@/components/confirm-button";
import { currentUser } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";

export default async function Holders({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const me = await currentUser();
  const members = all<any>(
    `SELECT m.*, (SELECT COUNT(*) FROM assets WHERE holder_id=m.id) held,
       (SELECT COUNT(*) FROM assets WHERE custodian_id=m.id) cared
     FROM members m ORDER BY m.name`,
  );
  return (
    <>
      <PageHeader
        title={t("ผู้ถือครอง@@plural")}
        subtitle={t("ข้อมูลหลัก · บุคคลที่ถือครอง ดูแล หรือยืมทรัพย์สินได้ ผู้ดูแลทุกคนเป็นส่วนหนึ่งของรายชื่อนี้")}
        actions={<>
          <Link href="/members/import" className="btn-secondary">📥 {t("นำเข้า CSV")}</Link>
          <Link href="/custodians" className="btn-secondary">🛡️ {t("รายชื่อผู้ดูแล")}</Link>
        </>}
      />
      <Flash sp={sp} />
      <MasterNote />
      <div className="grid gap-6 lg:grid-cols-3">
        <ListTools id="member-list" className="card h-fit overflow-hidden lg:col-span-2">
          <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-100">
            <thead className="bg-zinc-50">
              <tr><th className="th"><ColumnFilter label={t("รหัสพนักงาน")} /></th><th className="th">{t("ชื่อ")}</th><th className="th">{t("แผนก")}</th><th className="th text-right">{t("ถือครอง")}</th><th className="th text-right">{t("ดูแล / ยืม")}</th><th className="th w-20"></th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-zinc-50" data-item="" data-key={m.employee_code ?? ""}>
                  <td className="td whitespace-nowrap font-mono text-xs">{m.employee_code || "-"}</td>
                  <td className="td">
                    <Link href={`/members/${m.id}`} className="font-medium hover:underline">{m.name}</Link>
                    {m.is_custodian ? <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-800">{t("ผู้ดูแล")}</span> : null}
                    <div className="text-xs text-zinc-500">{t(ROLES[m.role])}{m.email ? ` · ${m.email}` : ""}</div>
                  </td>
                  <td className="td">{m.department || "-"}</td>
                  <td className="td text-right"><Link href={`/assets?holder=${m.id}`} className="hover:underline">{m.held}</Link></td>
                  <td className="td text-right"><Link href={`/assets?custodian=${m.id}`} className="hover:underline">{m.cared}</Link></td>
                  <td className="td text-right">
                    {m.held > 0 || m.id === me.id
                      ? <span className="text-xs text-zinc-400" title={m.held > 0 ? t("ต้องเปลี่ยนผู้ถือครองของทรัพย์สินก่อนจึงจะลบได้") : t("ผู้ใช้ที่กำลังใช้งานอยู่")}>{t("ลบไม่ได้")}</span>
                      : <form action={deleteMember}>
                          <input type="hidden" name="id" value={m.id} /><input type="hidden" name="back" value="list" />
                          <ConfirmButton className="btn-danger btn-sm" message={t("ลบ {name} ออกจากรายชื่อผู้ถือครอง?", { name: m.name })}>{t("ลบ")}</ConfirmButton>
                        </form>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </ListTools>
        <form action={saveMember} className="card h-fit space-y-3 p-5">
          <h2 className="font-semibold">{t("เพิ่มผู้ถือครอง")}</h2>
          <Field label={t("รหัสพนักงาน")}><input name="employee_code" className="input font-mono" placeholder={t("เช่น EMP-0500")} /></Field>
          <Field label={t("ชื่อ-นามสกุล *")}><input name="name" required className="input" /></Field>
          <Field label={t("แผนก")}><input name="department" className="input" /></Field>
          <Field label={t("เบอร์โทร")}><input name="phone" className="input" /></Field>
          <Field label={t("อีเมล")} hint={t("อีเมล Google ขององค์กร ใช้สำหรับเข้าสู่ระบบ")}><input name="email" type="email" className="input" /></Field>
          <Field label={t("บทบาทในระบบ")}>
            <select name="role" className="input" defaultValue="staff">{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
          </Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_custodian" defaultChecked className="accent-orange-600" /> {t("อยู่ในรายชื่อผู้ดูแลด้วย")}</label>
          <button className="btn-primary w-full">{t("เพิ่ม")}</button>
        </form>
      </div>
    </>
  );
}

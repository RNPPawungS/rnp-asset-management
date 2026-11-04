import Link from "next/link";
import { ColumnFilter, ListTools } from "@/components/list-tools";
import { all } from "@/lib/db";
import { Empty, Field, Flash, PageHeader } from "@/components/ui";
import { addCustodian, removeCustodian } from "../actions";
import { getI18n } from "@/lib/i18n/server";


export default async function Custodians({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t, fmtMoney } = await getI18n();
  const custodians = all<any>(
    `SELECT m.*, COUNT(a.id) n, COALESCE(SUM(a.value), 0) v FROM members m
     LEFT JOIN assets a ON a.custodian_id = m.id AND a.status = 'in_custody'
     WHERE m.is_custodian = 1 GROUP BY m.id ORDER BY m.name`,
  );
  const others = all<any>("SELECT * FROM members WHERE is_custodian = 0 ORDER BY name");
  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><Link href="/members" className="hover:underline">{t("ผู้ถือครอง@@plural")}</Link> / {t("รายชื่อผู้ดูแล")}</div>
      <PageHeader title={t("รายชื่อผู้ดูแล")} subtitle={t("ข้อมูลหลัก · ผู้ถือครองที่รับผิดชอบดูแลทรัพย์สินได้ (ถือครองทรัพย์สินเองได้ด้วย) ใช้ในฟอร์มทรัพย์สินและปุ่มมอบหมายผู้ดูแล")} />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-3">
        <ListTools id="custodian-list" className="card h-fit overflow-hidden lg:col-span-2">
          <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-100">
            <thead className="bg-zinc-50">
              <tr><th className="th"><ColumnFilter label={t("รหัสพนักงาน")} /></th><th className="th">{t("ผู้ดูแล")}</th><th className="th">{t("แผนก")}</th><th className="th">{t("เบอร์โทร")}</th><th className="th text-right">{t("ดูแลอยู่")}</th><th className="th"></th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {custodians.map((m) => (
                <tr key={m.id} className="hover:bg-zinc-50" data-item="" data-key={m.employee_code ?? ""}>
                  <td className="td whitespace-nowrap font-mono text-xs">{m.employee_code || "-"}</td>
                  <td className="td"><Link href={`/members/${m.id}`} className="font-medium hover:underline">{m.name}</Link><div className="text-xs text-zinc-500">{m.email || "-"}</div></td>
                  <td className="td">{m.department || "-"}</td>
                  <td className="td whitespace-nowrap">{m.phone || "-"}</td>
                  <td className="td text-right">
                    <Link href={`/assets?custodian=${m.id}`} className="hover:underline">{t("{n} รายการ", { n: m.n })}</Link>
                    {m.n > 0 && <div className="text-xs text-zinc-500">{fmtMoney(m.v)}</div>}
                  </td>
                  <td className="td text-right">
                    <form action={removeCustodian}>
                      <input type="hidden" name="id" value={m.id} />
                      <button className="btn-secondary btn-sm">{t("นำออก")}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {custodians.length === 0 && <Empty>{t("ยังไม่มีผู้ดูแล เพิ่มได้จากแบบฟอร์มด้านขวา")}</Empty>}
        </ListTools>
        <div className="space-y-6">
          {others.length > 0 && (
            <form action={addCustodian} className="card space-y-3 p-5">
              <h2 className="font-semibold">{t("เพิ่มจากผู้ถือครองที่มีอยู่")}</h2>
              <select name="member_id" required className="input" defaultValue="">
                <option value="" disabled>{t("เลือกผู้ถือครอง")}</option>
                {others.map((m) => <option key={m.id} value={m.id}>{m.employee_code ? `${m.employee_code} · ` : ""}{m.name}{m.department ? ` (${m.department})` : ""}</option>)}
              </select>
              <button className="btn-primary w-full">{t("เพิ่มเป็นผู้ดูแล")}</button>
            </form>
          )}
          <form action={addCustodian} className="card space-y-3 p-5">
            <h2 className="font-semibold">{t("เพิ่มผู้ดูแลใหม่")}</h2>
            <p className="text-xs text-zinc-500">{t("จะถูกเพิ่มเป็นผู้ถือครองด้วยโดยอัตโนมัติ")}</p>
            <Field label={t("รหัสพนักงาน")}><input name="employee_code" className="input font-mono" /></Field>
            <Field label={t("ชื่อ-นามสกุล *")}><input name="name" required className="input" /></Field>
            <Field label={t("แผนก")}><input name="department" className="input" /></Field>
            <Field label={t("เบอร์โทร")}><input name="phone" className="input" /></Field>
            <Field label={t("อีเมล")} hint={t("ใส่อีเมล Google ขององค์กร ถ้าต้องการให้เข้าสู่ระบบได้ด้วย")}><input name="email" type="email" className="input" /></Field>
            <button className="btn-primary w-full">{t("เพิ่มผู้ดูแล")}</button>
          </form>
        </div>
      </div>
    </>
  );
}

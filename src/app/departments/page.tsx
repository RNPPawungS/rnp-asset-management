import Link from "next/link";
import { ListTools } from "@/components/list-tools";
import { all } from "@/lib/db";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { MasterNote } from "@/components/master-note";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteDepartment, saveDepartment } from "../actions";
import { getI18n } from "@/lib/i18n/server";

export default async function Departments({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const depts = all<any>("SELECT d.*, COUNT(m.id) n FROM departments d LEFT JOIN members m ON m.department_id=d.id GROUP BY d.id ORDER BY d.name");
  return (
    <>
      <PageHeader title={t("แผนก@@plural")} subtitle={t("ข้อมูลหลัก · แผนกของผู้ถือครอง ใช้ในฟอร์มผู้ถือครองและการนำเข้า CSV")} />
      <Flash sp={sp} />
      <MasterNote />
      <ListTools id="department-list" className="card overflow-hidden">
        <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-zinc-100">
          <thead className="bg-zinc-50"><tr><th className="th">{t("ชื่อแผนก")}</th><th className="th text-right">{t("ผู้ถือครอง@@plural")}</th><th className="th w-48"></th></tr></thead>
          <tbody className="divide-y divide-zinc-100">
            {depts.map((d) => (
              <tr key={d.id} data-item="">
                <td className="td" data-v={d.name}><input form={`dept-${d.id}`} name="name" defaultValue={d.name} required className="input" aria-label={t("ชื่อแผนก")} /></td>
                <td className="td text-right" data-v={d.n}><Link href={`/members?department=${d.id}`} className="hover:underline">{d.n}</Link></td>
                <td className="td">
                  <div className="flex justify-end gap-2">
                    <form id={`dept-${d.id}`} action={saveDepartment}><input type="hidden" name="id" value={d.id} /><button className="btn-secondary btn-sm">{t("บันทึก")}</button></form>
                    <form action={deleteDepartment}><input type="hidden" name="id" value={d.id} /><ConfirmButton className="btn-danger btn-sm" message={t("ลบแผนก {name}?", { name: d.name })}>{t("ลบ")}</ConfirmButton></form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {depts.length === 0 && <Empty>{t("ยังไม่มีแผนก")}</Empty>}
        <form action={saveDepartment} className="flex flex-wrap gap-2 border-t border-zinc-100 p-4">
          <input name="name" placeholder={t("ชื่อแผนกใหม่")} required className="input max-w-sm" />
          <button className="btn-primary">{t("เพิ่มแผนก")}</button>
        </form>
      </ListTools>
    </>
  );
}

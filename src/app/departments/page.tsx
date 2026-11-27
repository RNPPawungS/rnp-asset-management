import Link from "next/link";
import { ListTools } from "@/components/list-tools";
import { all } from "@/lib/db";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { MasterNote } from "@/components/master-note";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteDepartment, deleteSubDepartment, saveDepartment, saveSubDepartment } from "../actions";
import { getI18n } from "@/lib/i18n/server";

type Sub = { id: number; department_id: number; name: string; n: number };

export default async function Departments({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const depts = all<any>("SELECT d.*, COUNT(m.id) n FROM departments d LEFT JOIN members m ON m.department_id=d.id GROUP BY d.id ORDER BY d.name");
  const subs = all<Sub>("SELECT s.*, COUNT(m.id) n FROM sub_departments s LEFT JOIN members m ON m.sub_department_id=s.id GROUP BY s.id ORDER BY s.name");
  return (
    <>
      <PageHeader title={t("แผนก@@plural")} subtitle={t("ข้อมูลหลัก · แผนกและแผนกย่อยของผู้ถือครอง ใช้ในฟอร์มผู้ถือครองและการนำเข้า CSV")} />
      <Flash sp={sp} />
      <MasterNote />
      <ListTools id="department-list" className="card overflow-hidden">
        <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-zinc-100">
          <thead className="bg-zinc-50"><tr><th className="th">{t("ชื่อแผนก")}</th><th className="th text-right">{t("ผู้ถือครอง@@plural")}</th><th className="th w-48"></th></tr></thead>
          <tbody className="divide-y divide-zinc-100">
            {depts.map((d) => {
              const mine = subs.filter((s) => s.department_id === d.id);
              return (
                <tr key={d.id} data-item="" className="align-top">
                  <td className="td" data-v={[d.name, ...mine.map((s) => s.name)].join(" ")}>
                    <input form={`dept-${d.id}`} name="name" defaultValue={d.name} required className="input" aria-label={t("ชื่อแผนก")} />
                    {/* Sub-departments (แผนกย่อย) of this department */}
                    <div className="mt-2 space-y-1.5 border-l-2 border-orange-100 pl-3">
                      {mine.map((s) => (
                        <div key={s.id} className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-zinc-400">└</span>
                          <input form={`sub-${s.id}`} name="name" defaultValue={s.name} required className="input max-w-xs flex-1 py-1! text-xs!" aria-label={t("ชื่อแผนกย่อย")} />
                          <Link href={`/members?department=${d.id}&sub=${s.id}`} className="text-xs text-zinc-500 hover:underline">{t("{n} คน", { n: s.n })}</Link>
                          <form id={`sub-${s.id}`} action={saveSubDepartment}><input type="hidden" name="id" value={s.id} /><button className="btn-secondary btn-sm">{t("บันทึก")}</button></form>
                          <form action={deleteSubDepartment}><input type="hidden" name="id" value={s.id} /><ConfirmButton className="btn-danger btn-sm" message={t("ลบแผนกย่อย {name}?", { name: s.name })}>{t("ลบ")}</ConfirmButton></form>
                        </div>
                      ))}
                      {/* Keyed by the count so the box empties after an add (the page re-renders in place). */}
                      <form key={`add-${mine.length}`} action={saveSubDepartment} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="department_id" value={d.id} />
                        <span className="text-xs text-zinc-400">＋</span>
                        <input name="name" placeholder={t("เพิ่มแผนกย่อยใน {name}", { name: d.name })} required className="input max-w-xs flex-1 py-1! text-xs!" />
                        <button className="btn-secondary btn-sm">{t("เพิ่มแผนกย่อย")}</button>
                      </form>
                    </div>
                  </td>
                  <td className="td text-right" data-v={d.n}><Link href={`/members?department=${d.id}`} className="hover:underline">{d.n}</Link></td>
                  <td className="td">
                    <div className="flex justify-end gap-2">
                      <form id={`dept-${d.id}`} action={saveDepartment}><input type="hidden" name="id" value={d.id} /><button className="btn-secondary btn-sm">{t("บันทึก")}</button></form>
                      <form action={deleteDepartment}><input type="hidden" name="id" value={d.id} /><ConfirmButton className="btn-danger btn-sm" message={mine.length ? t("ลบแผนก {name} และแผนกย่อยทั้งหมด?", { name: d.name }) : t("ลบแผนก {name}?", { name: d.name })}>{t("ลบ")}</ConfirmButton></form>
                    </div>
                  </td>
                </tr>
              );
            })}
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

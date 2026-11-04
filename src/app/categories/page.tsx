import Link from "next/link";
import { ColumnFilter, ListTools } from "@/components/list-tools";
import { all } from "@/lib/db";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { MasterNote } from "@/components/master-note";
import { deleteCategory, saveCategory } from "../actions";
import { getI18n } from "@/lib/i18n/server";


export default async function Categories({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const cats = all<any>("SELECT c.*, COUNT(a.id) n FROM categories c LEFT JOIN assets a ON a.category_id=c.id GROUP BY c.id ORDER BY c.name");
  return (
    <>
      <PageHeader title={t("หมวดหมู่@@plural")} subtitle={t("ข้อมูลหลัก · จัดกลุ่มทรัพย์สินเพื่อค้นหาและสรุปผล")} />
      <Flash sp={sp} />
      <MasterNote />
      <ListTools id="category-list" className="card overflow-hidden">
        <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-zinc-100">
          <thead className="bg-zinc-50"><tr><th className="th w-16">{t("สี")}</th><th className="th"><ColumnFilter label={t("ชื่อหมวดหมู่")} /></th><th className="th text-right">{t("ทรัพย์สิน")}</th><th className="th w-48"></th></tr></thead>
          <tbody className="divide-y divide-zinc-100">
            {cats.map((c) => (
              <tr key={c.id} data-item="" data-key={c.name}>
                <td className="td"><input form={`cat-${c.id}`} type="color" name="color" defaultValue={c.color} className="h-9 w-12 rounded border border-zinc-300" aria-label={t("สี")} /></td>
                <td className="td"><input form={`cat-${c.id}`} name="name" defaultValue={c.name} required className="input" aria-label={t("ชื่อหมวดหมู่")} /></td>
                <td className="td text-right"><Link href={`/assets?category=${c.id}`} className="hover:underline">{c.n}</Link></td>
                <td className="td">
                  <div className="flex justify-end gap-2">
                    <form id={`cat-${c.id}`} action={saveCategory}><input type="hidden" name="id" value={c.id} /><button className="btn-secondary btn-sm">{t("บันทึก")}</button></form>
                    <form action={deleteCategory}><input type="hidden" name="id" value={c.id} /><button className="btn-danger btn-sm">{t("ลบ")}</button></form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {cats.length === 0 && <Empty>{t("ยังไม่มีหมวดหมู่")}</Empty>}
        <form action={saveCategory} className="flex flex-wrap gap-2 border-t border-zinc-100 p-4">
          <input type="color" name="color" defaultValue="#ea580c" className="h-9 w-12 rounded border border-zinc-300" aria-label={t("สี")} />
          <input name="name" placeholder={t("ชื่อหมวดหมู่ใหม่")} required className="input max-w-sm" />
          <button className="btn-primary">{t("เพิ่มหมวดหมู่")}</button>
        </form>
      </ListTools>
    </>
  );
}

import Link from "next/link";
import { ColumnFilter, ListTools } from "@/components/list-tools";
import { all } from "@/lib/db";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { MasterNote } from "@/components/master-note";
import { deleteTag, saveTag } from "../actions";
import { getI18n } from "@/lib/i18n/server";


export default async function Tags({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const tags = all<any>("SELECT t.*, COUNT(at.asset_id) n FROM tags t LEFT JOIN asset_tags at ON at.tag_id=t.id GROUP BY t.id ORDER BY t.name");
  return (
    <>
      <PageHeader title={t("แท็ก")} subtitle={t("ข้อมูลหลัก · ป้ายกำกับเพิ่มเติม ทรัพย์สินหนึ่งรายการมีได้หลายแท็ก")} />
      <Flash sp={sp} />
      <MasterNote />
      <ListTools id="tag-list" className="card overflow-hidden">
        <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-zinc-100">
          <thead className="bg-zinc-50"><tr><th className="th"><ColumnFilter label={t("ชื่อแท็ก")} /></th><th className="th text-right">{t("ทรัพย์สิน")}</th><th className="th w-48"></th></tr></thead>
          <tbody className="divide-y divide-zinc-100">
            {tags.map((tg) => (
              <tr key={tg.id} data-item="" data-key={tg.name}>
                <td className="td"><input form={`tag-${tg.id}`} name="name" defaultValue={tg.name} required className="input" aria-label={t("ชื่อแท็ก")} /></td>
                <td className="td text-right"><Link href={`/assets?tag=${tg.id}`} className="hover:underline">{tg.n}</Link></td>
                <td className="td">
                  <div className="flex justify-end gap-2">
                    <form id={`tag-${tg.id}`} action={saveTag}><input type="hidden" name="id" value={tg.id} /><button className="btn-secondary btn-sm">{t("บันทึก")}</button></form>
                    <form action={deleteTag}><input type="hidden" name="id" value={tg.id} /><button className="btn-danger btn-sm">{t("ลบ")}</button></form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {tags.length === 0 && <Empty>{t("ยังไม่มีแท็ก")}</Empty>}
        <form action={saveTag} className="flex flex-wrap gap-2 border-t border-zinc-100 p-4">
          <input name="name" placeholder={t("ชื่อแท็กใหม่")} required className="input max-w-sm" />
          <button className="btn-primary">{t("เพิ่มแท็ก")}</button>
        </form>
      </ListTools>
    </>
  );
}

import Link from "next/link";
import { all } from "@/lib/db";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { MasterNote } from "@/components/master-note";
import { deleteTag, saveTag } from "../actions";

export default async function Tags({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tags = all<any>("SELECT t.*, COUNT(at.asset_id) n FROM tags t LEFT JOIN asset_tags at ON at.tag_id=t.id GROUP BY t.id ORDER BY t.name");
  return (
    <>
      <PageHeader title="แท็ก" subtitle="ข้อมูลหลัก · ป้ายกำกับเพิ่มเติม ทรัพย์สินหนึ่งรายการมีได้หลายแท็ก" />
      <Flash sp={sp} />
      <MasterNote />
      <div className="card overflow-x-auto">
        <table className="min-w-full divide-y divide-zinc-100">
          <thead className="bg-zinc-50"><tr><th className="th">ชื่อแท็ก</th><th className="th text-right">ทรัพย์สิน</th><th className="th w-48"></th></tr></thead>
          <tbody className="divide-y divide-zinc-100">
            {tags.map((t) => (
              <tr key={t.id}>
                <td className="td"><input form={`tag-${t.id}`} name="name" defaultValue={t.name} required className="input" aria-label="ชื่อแท็ก" /></td>
                <td className="td text-right"><Link href={`/assets?tag=${t.id}`} className="hover:underline">{t.n}</Link></td>
                <td className="td">
                  <div className="flex justify-end gap-2">
                    <form id={`tag-${t.id}`} action={saveTag}><input type="hidden" name="id" value={t.id} /><button className="btn-secondary btn-sm">บันทึก</button></form>
                    <form action={deleteTag}><input type="hidden" name="id" value={t.id} /><button className="btn-danger btn-sm">ลบ</button></form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {tags.length === 0 && <Empty>ยังไม่มีแท็ก</Empty>}
        <form action={saveTag} className="flex flex-wrap gap-2 border-t border-zinc-100 p-4">
          <input name="name" placeholder="ชื่อแท็กใหม่" required className="input max-w-sm" />
          <button className="btn-primary">เพิ่มแท็ก</button>
        </form>
      </div>
    </>
  );
}

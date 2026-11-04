import Link from "next/link";
import { fieldData, ListTools } from "@/components/list-tools";
import { all } from "@/lib/db";
import { Empty, Field, Flash, PageHeader } from "@/components/ui";
import { MasterNote } from "@/components/master-note";
import { saveLocation } from "../actions";
import { getI18n } from "@/lib/i18n/server";


export default async function Locations({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t, fmtMoney } = await getI18n();
  const locs = all<any>("SELECT l.*, COUNT(a.id) n, COALESCE(SUM(a.value),0) v FROM locations l LEFT JOIN assets a ON a.location_id=l.id GROUP BY l.id ORDER BY l.name");
  return (
    <>
      <PageHeader title={t("สถานที่@@plural")} subtitle={t("ข้อมูลหลัก · สถานที่จัดเก็บและใช้งานทรัพย์สิน")} />
      <Flash sp={sp} />
      <MasterNote />
      <div className="grid gap-6 lg:grid-cols-3">
        <ListTools id="location-list" standalone fields={[t("ชื่อสถานที่"), t("รายละเอียด"), t("ที่อยู่"), t("ทรัพย์สิน")]} className="lg:col-span-2">
        <div className="grid gap-4 sm:grid-cols-2">
          {locs.map((l) => (
            <Link key={l.id} href={`/locations/${l.id}`} className="card p-5 transition hover:shadow-md" {...fieldData([l.name, l.description, l.address, l.n])}>
              <div className="font-semibold">📍 {l.name}</div>
              <div className="text-sm text-zinc-500">{l.description}</div>
              {l.address && <div className="mt-1 text-xs text-zinc-400">{l.address}</div>}
              <div className="mt-3 text-sm">{t("{n} รายการ", { n: l.n })} · {fmtMoney(l.v)}</div>
            </Link>
          ))}
          {locs.length === 0 && <div className="card sm:col-span-2"><Empty>{t("ยังไม่มีสถานที่")}</Empty></div>}
        </div>
        </ListTools>
        <form action={saveLocation} className="card h-fit space-y-3 p-5">
          <h2 className="font-semibold">{t("เพิ่มสถานที่")}</h2>
          <Field label={t("ชื่อสถานที่")}><input name="name" required className="input" /></Field>
          <Field label={t("รายละเอียด")}><input name="description" className="input" /></Field>
          <Field label={t("ที่อยู่")}><input name="address" className="input" /></Field>
          <button className="btn-primary w-full">{t("เพิ่ม")}</button>
        </form>
      </div>
    </>
  );
}

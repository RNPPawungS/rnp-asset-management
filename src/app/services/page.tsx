import Link from "next/link";
import { all } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { ListTools } from "@/components/list-tools";
import { DueBadge, RefDocs, type ServiceDoc } from "@/components/service-ui";

export default async function Services({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t, fmtDate, fmtCost } = await getI18n();
  // Nearest due date first; items without one go last.
  const services = all<any>("SELECT * FROM recurring_services ORDER BY due_date IS NULL, due_date, id");
  const docs = new Map<number, ServiceDoc[]>();
  for (const d of all<ServiceDoc>("SELECT * FROM service_docs ORDER BY id")) docs.set(d.service_id, [...(docs.get(d.service_id) ?? []), d]);
  return (
    <>
      <PageHeader
        title={t("ค่าบริการ")}
        subtitle={t("{n} รายการ", { n: services.length })}
        actions={<Link href="/services/new" className="btn-primary">+ {t("เพิ่มค่าบริการ")}</Link>}
      />
      <Flash sp={sp} />
      <ListTools id="service-list" className="card overflow-hidden" emptyText={t("ไม่พบค่าบริการตามเงื่อนไข")}>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-100">
            <thead className="bg-zinc-50">
              <tr>
                <th className="th">{t("รายละเอียด@@service")}</th>
                <th className="th">{t("ผู้ให้บริการ")}</th>
                <th className="th text-right">{t("ค่าบริการล่าสุด")}</th>
                <th className="th">{t("กำหนดชำระ")}</th>
                <th className="th" data-nofilter="">{t("เอกสารอ้างอิง")}</th>
                <th className="th" data-nofilter=""></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {services.map((s) => (
                <tr key={s.id} className="hover:bg-zinc-50" data-item="">
                  <td className="td" data-v={s.description}>
                    <Link href={`/services/${s.id}`} className="font-medium text-zinc-900 hover:underline">{s.description}</Link>
                  </td>
                  <td className="td">{s.vendor ?? "-"}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums" data-s={s.latest_cost == null ? "" : String(s.latest_cost).padStart(15, "0")}>{fmtCost(s.latest_cost)}</td>
                  <td className="td whitespace-nowrap" data-s={s.due_date ?? "9999"} data-v={fmtDate(s.due_date)}>
                    <div>{fmtDate(s.due_date)}</div>
                    <DueBadge date={s.due_date} />
                  </td>
                  <td className="td text-sm"><RefDocs docs={docs.get(s.id) ?? []} compact /></td>
                  <td className="td text-right"><Link href={`/services/${s.id}/edit`} className="btn-secondary btn-sm">{t("แก้ไข")}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {services.length === 0 && <Empty>{t("ยังไม่มีค่าบริการ")}</Empty>}
        </div>
      </ListTools>
    </>
  );
}

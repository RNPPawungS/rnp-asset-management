import { notFound } from "next/navigation";
import { get } from "@/lib/db";
import { Flash, PageHeader } from "@/components/ui";
import { ServiceForm } from "@/components/service-ui";
import { saveService } from "../../../actions";
import { getI18n } from "@/lib/i18n/server";

export default async function EditService({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t } = await getI18n();
  const s = get<any>("SELECT * FROM recurring_services WHERE id = ?", Number(id));
  if (!s) notFound();
  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><a href="/services" className="hover:underline">{t("ค่าบริการ")}</a> / <a href={`/services/${s.id}`} className="hover:underline">{s.vendor || s.description}</a></div>
      <PageHeader title={t("แก้ไขค่าบริการ")} />
      <Flash sp={sp} />
      <ServiceForm action={saveService} service={s} />
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { get } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";
import { Flash } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { DueBadge, RefDoc } from "@/components/service-ui";
import { deleteService } from "../../actions";

export default async function ServicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, fmtDate, fmtDateTime } = await getI18n();
  const s = get<any>("SELECT * FROM recurring_services WHERE id = ?", Number(id));
  if (!s) notFound();
  const rows: [string, React.ReactNode][] = [
    [t("รายละเอียด@@service"), <span key="d" className="whitespace-pre-line">{s.description}</span>],
    [t("ผู้ให้บริการ"), s.vendor || "-"],
    [t("กำหนดชำระ"), <span key="due" className="inline-flex flex-wrap items-center gap-2">{fmtDate(s.due_date)} <DueBadge date={s.due_date} /></span>],
    [t("เอกสารอ้างอิง"), <RefDoc key="ref" s={s} />],
  ];
  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><Link href="/services" className="hover:underline">{t("ค่าบริการ")}</Link> / {s.vendor || s.description}</div>
      <Flash sp={sp} />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{s.description}</h1>
          {s.vendor && <p className="mt-1 text-sm text-zinc-500">{s.vendor}</p>}
        </div>
        <div className="flex gap-2">
          <Link href={`/services/${s.id}/edit`} className="btn-secondary">{t("แก้ไข")}</Link>
          <form action={deleteService}>
            <input type="hidden" name="id" value={s.id} />
            <ConfirmButton>{t("ลบ")}</ConfirmButton>
          </form>
        </div>
      </div>
      <div className="card max-w-3xl p-5">
        <dl className="divide-y divide-zinc-100 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
              <dt className="text-zinc-500">{k}</dt><dd className="sm:col-span-2">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-zinc-400">{t("แก้ไขล่าสุด {time}", { time: fmtDateTime(s.updated_at) })}</p>
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { get } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";
import { Flash } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { X_BTN, LinkInputs } from "@/components/service-doc-input";
import { DueBadge, FilesInput, RefDocs, docView, serviceDocs } from "@/components/service-ui";
import { deleteService, removeServiceDoc, uploadServiceDoc } from "../../actions";

export default async function ServicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t, fmtDate, fmtDateTime, fmtCost } = await getI18n();
  const s = get<any>("SELECT * FROM recurring_services WHERE id = ?", Number(id));
  if (!s) notFound();
  const docs = serviceDocs(s.id);
  const rows: [string, React.ReactNode][] = [
    [t("รายละเอียด@@service"), <span key="d" className="whitespace-pre-line">{s.description}</span>],
    [t("ผู้ให้บริการ"), s.vendor || "-"],
    [t("ค่าบริการล่าสุด"), <span key="cost" className="tabular-nums">{fmtCost(s.latest_cost)}</span>],
    [t("กำหนดชำระ"), <span key="due" className="inline-flex flex-wrap items-center gap-2">{fmtDate(s.due_date)} <DueBadge date={s.due_date} /></span>],
    [t("เอกสารอ้างอิง"), <RefDocs key="ref" docs={docs} />],
  ];

  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><Link href="/services" className="hover:underline">{t("ค่าบริการ")}</Link> / {s.vendor || s.description}</div>
      <Flash sp={sp} />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold">{s.description}</h1>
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

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-1 font-semibold">{t("รายละเอียด")}</h2>
          <dl className="divide-y divide-zinc-100 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                <dt className="text-zinc-500">{k}</dt><dd className="min-w-0 sm:col-span-2">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-zinc-400">{t("แก้ไขล่าสุด {time}", { time: fmtDateTime(s.updated_at) })}</p>
        </div>

        <div className="card p-5">
          <h2 className="mb-3 font-semibold">{t("เอกสารอ้างอิง")}{docs.length > 0 && <span className="ml-1 font-normal text-zinc-500">({docs.length})</span>}</h2>
          {docs.length === 0 ? <p className="mb-4 text-sm text-zinc-500">{t("ยังไม่มีเอกสารอ้างอิง")}</p> : (
            <ul className="mb-4 space-y-2">
              {docs.map((d) => {
                const v = docView(d, t("ไฟล์แนบ"));
                return (
                  <li key={d.id} className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm">
                    <a href={v.href} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 break-all text-orange-700 hover:underline">{v.icon} {v.label}</a>
                    <form action={removeServiceDoc}>
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="doc_id" value={d.id} />
                      <ConfirmButton className={X_BTN} message={t("ลบเอกสารนี้?")}><span aria-label={t("ลบเอกสาร")} title={t("ลบเอกสาร")}>✕</span></ConfirmButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
          <form action={uploadServiceDoc} className="space-y-3 border-t border-zinc-100 pt-4">
            <input type="hidden" name="id" value={s.id} />
            <label className="block">
              <span className="label">{t("เพิ่มไฟล์")}</span>
              <FilesInput />
            </label>
            <div>
              <span className="label">{t("เพิ่มลิงก์")}</span>
              <LinkInputs />
            </div>
            <button className="btn-primary w-full">⬆ {t("อัปโหลด")}</button>
            <p className="text-xs text-zinc-500">{t("แนบได้หลายไฟล์ (PDF รูปภาพ Word Excel) และหลายลิงก์ กด ✕ เพื่อลบทีละรายการ")}</p>
          </form>
        </div>
      </div>
    </>
  );
}

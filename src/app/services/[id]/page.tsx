import Link from "next/link";
import { notFound } from "next/navigation";
import { get } from "@/lib/db";
import { DOC_EXTS } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { Flash } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { DueBadge, RefDoc, docHref } from "@/components/service-ui";
import { deleteService, removeServiceDoc, uploadServiceDoc } from "../../actions";

const X = "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-red-50 hover:text-red-600";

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
  // One row per document, each with its own ✕.
  const docs: { what: "file" | "url"; icon: string; label: string; href: string; external?: boolean }[] = [];
  if (s.ref_file) docs.push({ what: "file", icon: "📎", label: s.ref_file_name ?? t("ไฟล์แนบ"), href: docHref(s) });
  if (s.ref_url) docs.push({ what: "url", icon: "🔗", label: s.ref_url, href: s.ref_url, external: true });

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
          <h2 className="mb-3 font-semibold">{t("เอกสารอ้างอิง")}</h2>
          {docs.length === 0 ? <p className="mb-4 text-sm text-zinc-500">{t("ยังไม่มีเอกสารอ้างอิง")}</p> : (
            <ul className="mb-4 space-y-2">
              {docs.map((d) => (
                <li key={d.what} className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm">
                  <a href={d.href} target="_blank" rel={d.external ? "noopener noreferrer" : "noopener"} className="min-w-0 flex-1 break-all text-orange-700 hover:underline">{d.icon} {d.label}</a>
                  <form action={removeServiceDoc}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="what" value={d.what} />
                    <ConfirmButton className={X} message={t("ลบเอกสารนี้?")}><span aria-label={t("ลบเอกสาร")} title={t("ลบเอกสาร")}>✕</span></ConfirmButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={uploadServiceDoc} className="space-y-3 border-t border-zinc-100 pt-4">
            <input type="hidden" name="id" value={s.id} />
            <label className="block">
              <span className="label">{s.ref_file ? t("อัปโหลดไฟล์ใหม่แทนไฟล์เดิม") : t("อัปโหลดไฟล์")}</span>
              <input name="ref_file" type="file" accept={DOC_EXTS.join(",")} className="input file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1" />
            </label>
            <label className="block">
              <span className="label">{s.ref_url ? t("เปลี่ยนลิงก์") : t("ลิงก์")}</span>
              <input name="ref_url" type="url" className="input" placeholder="https://drive.google.com/..." />
            </label>
            <button className="btn-primary w-full">⬆ {t("อัปโหลด")}</button>
            <p className="text-xs text-zinc-500">{t("แนบไฟล์ (PDF รูปภาพ Word Excel) หรือวางลิงก์ หรือทั้งสองอย่าง")}</p>
          </form>
        </div>
      </div>
    </>
  );
}

import { all } from "@/lib/db";
import { DOC_EXTS, daysUntil } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { Field } from "./ui";
import { CurrentDocs, LinkInputs } from "./service-doc-input";

export type ServiceDoc = { id: number; service_id: number; file: string | null; name: string | null; url: string | null };

/** Reference documents of one ค่าบริการ, oldest first. */
export const serviceDocs = (serviceId: number) => all<ServiceDoc>("SELECT * FROM service_docs WHERE service_id = ? ORDER BY id", serviceId);

/** How a document is shown and opened: files open from the uploads folder under their original name. */
export function docView(d: ServiceDoc, fileFallback: string) {
  if (d.file) return { id: d.id, icon: "📎", label: d.name ?? fileFallback, href: `/uploads/${d.file}?name=${encodeURIComponent(d.name ?? d.file)}` };
  return { id: d.id, icon: "🔗", label: d.url ?? "", href: d.url ?? "#" };
}

/** Due-date status next to a ค่าบริการ: overdue, due today, or due within 30 days. */
export async function DueBadge({ date }: { date?: string | null }) {
  const { t } = await getI18n();
  const d = daysUntil(date);
  if (d == null || d > 30) return null;
  const [cls, text] =
    d < 0 ? ["bg-red-100 text-red-800", t("เกินกำหนด {n} วัน", { n: -d })]
    : d === 0 ? ["bg-red-100 text-red-800", t("ครบกำหนดวันนี้")]
    : ["bg-amber-100 text-amber-800", t("อีก {n} วัน", { n: d })];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{text}</span>;
}

/** Reference documents as links. `compact` (list page) shows a link's host and at most 3, then "+n". */
export async function RefDocs({ docs, compact }: { docs: ServiceDoc[]; compact?: boolean }) {
  const { t } = await getI18n();
  if (!docs.length) return <span className="text-zinc-400">-</span>;
  const shown = compact ? docs.slice(0, 3) : docs;
  const host = (u: string) => { try { return new URL(u).host; } catch { return u; } };
  return (
    <div className={compact ? "space-y-0.5" : "space-y-1.5"}>
      {shown.map((d) => {
        const v = docView(d, t("ไฟล์แนบ"));
        return (
          <a key={d.id} href={v.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-orange-700 hover:underline">
            {v.icon} <span className={compact ? "max-w-48 truncate" : "break-all"}>{compact && d.url ? host(d.url) : v.label}</span>
          </a>
        );
      })}
      {docs.length > shown.length && <div className="text-xs text-zinc-500">{t("และอีก {n} รายการ", { n: docs.length - shown.length })}</div>}
    </div>
  );
}

/** Pick several files at once (PDF, image, Word, Excel). */
export async function FilesInput() {
  return <input name="ref_file" type="file" multiple accept={DOC_EXTS.join(",")} className="input file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1" />;
}

export async function ServiceForm({ action, service }: { action: (fd: FormData) => Promise<void>; service?: any }) {
  const { t } = await getI18n();
  const docs = service ? serviceDocs(service.id).map((d) => docView(d, t("ไฟล์แนบ"))) : [];
  return (
    <form action={action} className="card grid gap-5 p-4 sm:p-6 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {service && <input type="hidden" name="id" value={service.id} />}
      <div className="col-span-full">
        <Field label={t("รายละเอียด *")}>
          <textarea name="description" rows={3} required defaultValue={service?.description ?? ""} className="input" placeholder={t("เช่น อินเทอร์เน็ตสำนักงานใหญ่ (รายเดือน)")} />
        </Field>
      </div>
      <Field label={t("ผู้ให้บริการ")}>
        <input name="vendor" defaultValue={service?.vendor ?? ""} className="input" placeholder={t("เช่น AIS Business")} />
      </Field>
      <Field label={t("ค่าบริการล่าสุด (บาท)")}>
        <input name="latest_cost" type="number" step="0.01" min="0" defaultValue={service?.latest_cost ?? ""} className="input" placeholder="0.00" />
      </Field>
      <Field label={t("กำหนดชำระ")}>
        <input name="due_date" type="date" defaultValue={service?.due_date ?? ""} className="input" />
      </Field>
      <div className="col-span-full rounded-lg border border-zinc-200 p-4">
        <span className="label">{t("เอกสารอ้างอิง")}{docs.length > 0 && <span className="ml-1 font-normal text-zinc-500">({docs.length})</span>}</span>
        <p className="mb-3 text-xs text-zinc-500">{t("แนบได้หลายไฟล์ (PDF รูปภาพ Word Excel) และหลายลิงก์ กด ✕ เพื่อลบทีละรายการ")}</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {docs.length > 0 && <div className="lg:col-span-2"><CurrentDocs docs={docs} /></div>}
          <Field label={t("เพิ่มไฟล์")}><FilesInput /></Field>
          <div><span className="label">{t("เพิ่มลิงก์")}</span><LinkInputs /></div>
        </div>
      </div>
      <div className="col-span-full flex justify-end gap-2">
        <a href={service ? `/services/${service.id}` : "/services"} className="btn-secondary">{t("ยกเลิก")}</a>
        <button className="btn-primary">{t("บันทึก")}</button>
      </div>
    </form>
  );
}

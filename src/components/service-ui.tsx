import { DOC_EXTS, daysUntil } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { Field } from "./ui";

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

/** The reference document of a ค่าบริการ: an uploaded file, a link, or both. */
export async function RefDoc({ s, compact }: { s: any; compact?: boolean }) {
  const { t } = await getI18n();
  if (!s.ref_file && !s.ref_url) return <span className="text-zinc-400">-</span>;
  const host = s.ref_url ? (() => { try { return new URL(s.ref_url).host; } catch { return s.ref_url; } })() : "";
  return (
    <div className={compact ? "space-y-0.5" : "space-y-1.5"}>
      {s.ref_file && (
        <a href={`/uploads/${s.ref_file}?name=${encodeURIComponent(s.ref_file_name ?? s.ref_file)}`} target="_blank" rel="noopener" className="flex items-center gap-1.5 text-orange-700 hover:underline">
          📎 <span className={compact ? "max-w-48 truncate" : "break-all"}>{s.ref_file_name ?? t("ไฟล์แนบ")}</span>
        </a>
      )}
      {s.ref_url && (
        <a href={s.ref_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-orange-700 hover:underline">
          🔗 <span className={compact ? "max-w-48 truncate" : "break-all"}>{compact ? host : s.ref_url}</span>
        </a>
      )}
    </div>
  );
}

export async function ServiceForm({ action, service }: { action: (fd: FormData) => Promise<void>; service?: any }) {
  const { t } = await getI18n();
  return (
    <form action={action} className="card grid max-w-3xl gap-5 p-4 sm:p-6 md:grid-cols-2">
      {service && <input type="hidden" name="id" value={service.id} />}
      <div className="col-span-full">
        <Field label={t("รายละเอียด *")}>
          <textarea name="description" rows={3} required defaultValue={service?.description ?? ""} className="input" placeholder={t("เช่น อินเทอร์เน็ตสำนักงานใหญ่ (รายเดือน)")} />
        </Field>
      </div>
      <Field label={t("ผู้ให้บริการ")}>
        <input name="vendor" defaultValue={service?.vendor ?? ""} className="input" placeholder={t("เช่น AIS Business")} />
      </Field>
      <Field label={t("กำหนดชำระ")}>
        <input name="due_date" type="date" defaultValue={service?.due_date ?? ""} className="input" />
      </Field>
      <div className="col-span-full rounded-lg border border-zinc-200 p-4">
        <span className="label">{t("เอกสารอ้างอิง")}</span>
        <p className="mb-3 text-xs text-zinc-500">{t("แนบไฟล์ (PDF รูปภาพ Word Excel) หรือวางลิงก์ หรือทั้งสองอย่าง")}</p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={t("ไฟล์")} hint={service?.ref_file ? t("อัปโหลดใหม่เพื่อแทนที่ไฟล์เดิม") : undefined}>
            <input name="ref_file" type="file" accept={DOC_EXTS.join(",")} className="input file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1" />
            {service?.ref_file && (
              <div className="mt-2 space-y-1 text-sm text-zinc-600">
                <RefDoc s={{ ref_file: service.ref_file, ref_file_name: service.ref_file_name }} />
                <label className="flex items-center gap-2"><input type="checkbox" name="remove_ref_file" /> {t("ลบไฟล์เดิม")}</label>
              </div>
            )}
          </Field>
          <Field label={t("ลิงก์")}>
            <input name="ref_url" type="url" defaultValue={service?.ref_url ?? ""} className="input" placeholder="https://drive.google.com/..." />
          </Field>
        </div>
      </div>
      <div className="col-span-full flex justify-end gap-2">
        <a href={service ? `/services/${service.id}` : "/services"} className="btn-secondary">{t("ยกเลิก")}</a>
        <button className="btn-primary">{t("บันทึก")}</button>
      </div>
    </form>
  );
}

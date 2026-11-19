import { all } from "@/lib/db";
import { PersonPicker } from "@/components/person-picker";
import { currentUser, MEMBERS_SQL, nowLocal, personLabel } from "@/lib/util";
import { Field, Flash, PageHeader } from "@/components/ui";
import { createBooking } from "../../actions";
import { getI18n } from "@/lib/i18n/server";

function plusDays(local: string, d: number) {
  const t = new Date(local + ":00Z");
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 16);
}

export default async function NewBooking({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const me = await currentUser();
  const members = all<any>(`${MEMBERS_SQL} ORDER BY m.name`);
  const assets = all<any>("SELECT * FROM assets WHERE status != 'retired' ORDER BY title");
  const start = nowLocal().slice(0, 11) + "09:00";
  return (
    <>
      <PageHeader title={t("สร้างการจอง")} subtitle={t("บันทึกเป็นร่างก่อน แล้วกดยืนยันการจองเมื่อพร้อม")} />
      <Flash sp={sp} />
      <form action={createBooking} className="card grid gap-5 p-4 sm:p-6 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        <div className="col-span-full"><Field label={t("ชื่อการจอง *")}><input name="name" required className="input" placeholder={t("เช่น ถ่ายทำงานสัมมนาประจำปี")} /></Field></div>
        <Field label={t("ผู้ยืม")}>
          <PersonPicker name="custodian_id" defaultValue={me.id} options={members.map((m) => ({ id: m.id, label: personLabel(m) }))} />
        </Field>
        <Field label={t("เริ่ม *")}><input type="datetime-local" name="start_at" required defaultValue={start} className="input" /></Field>
        <Field label={t("สิ้นสุด *")}><input type="datetime-local" name="end_at" required defaultValue={plusDays(start, 1).slice(0, 11) + "18:00"} className="input" /></Field>
        <div className="col-span-full"><Field label={t("หมายเหตุ")}><textarea name="notes" rows={2} className="input" /></Field></div>
        <div className="col-span-full">
          <span className="label">{t("เลือกทรัพย์สิน")}</span>
          <div className="grid max-h-80 gap-1 overflow-y-auto rounded-lg border border-zinc-200 p-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {assets.map((a) => (
              <label key={a.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-zinc-50 has-[:checked]:bg-orange-50">
                <input type="checkbox" name="asset_ids" value={a.id} defaultChecked={sp.asset === String(a.id)} className="accent-orange-600" />
                <span>{a.title}</span>
                <span className="ml-auto font-mono text-xs text-zinc-400">{a.rnp_code || a.code}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 col-span-full">
          <a href="/bookings" className="btn-secondary">{t("ยกเลิก")}</a>
          <button className="btn-primary">{t("บันทึกร่าง")}</button>
        </div>
      </form>
    </>
  );
}

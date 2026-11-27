import { all } from "@/lib/db";
import { PersonPicker } from "@/components/person-picker";
import { ASSET_STATUS, MEMBERS_SQL, personLabel } from "@/lib/util";
import { Field } from "./ui";
import { ScanInput } from "./scan-input";
import { getI18n } from "@/lib/i18n/server";
import { RnpCodeFields } from "./rnp-code-fields";
import { RNP_PREFIX, rnpTable, rnpYears, thisYear } from "@/lib/rnp-code";

export async function AssetForm({ action, asset, tagIds = [] }: { action: (fd: FormData) => Promise<void>; asset?: any; tagIds?: number[] }) {
  const { t } = await getI18n();
  const categories = all<any>("SELECT * FROM categories ORDER BY name");
  const locations = all<any>("SELECT * FROM locations ORDER BY name");
  // The custodian list, plus the asset's current holder in case they were since removed from it.
  const custodians = all<any>(`${MEMBERS_SQL} WHERE m.is_custodian = 1 OR m.id = ? ORDER BY m.name`, asset?.custodian_id ?? 0);
  const holders = all<any>(`${MEMBERS_SQL} ORDER BY m.name`);
  const person = personLabel;
  const tags = all<any>("SELECT * FROM tags ORDER BY name");
  const locked = asset?.status === "checked_out";
  return (
    <form action={action} className="card grid gap-5 p-4 sm:p-6 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {asset && <input type="hidden" name="id" value={asset.id} />}
      {asset && (
        <Field label={t("รหัสในระบบ *")} hint={t("ใช้ในลิงก์ QR ถ้าแก้แล้ว ป้าย QR ที่พิมพ์ด้วยรหัสเดิมยังสแกนเปิดได้ แต่ควรพิมพ์ป้ายใหม่")}>
          <input
            name="code" required defaultValue={asset.code} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9._\-]*"
            title={t("รหัสในระบบใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และ - _ . (ไม่เกิน 40 ตัว)")}
            className="input font-mono uppercase" autoComplete="off"
          />
        </Field>
      )}
      {asset ? (
        <Field label={t("รหัสทรัพย์สิน RNP")}>
          <input name="rnp_code" defaultValue={asset.rnp_code ?? ""} className="input font-mono" placeholder={t("เช่น RNP-IT-2026-01-0001")} />
        </Field>
      ) : (
        <RnpCodeFields categories={categories} years={rnpYears()} defaultYear={thisYear()} table={rnpTable()} prefix={RNP_PREFIX} />
      )}
      <Field label={t("ชื่อทรัพย์สิน *")}>
        <input name="title" required defaultValue={asset?.title} className="input" placeholder={t("เช่น MacBook Pro 14 นิ้ว")} />
      </Field>
      <div className="col-span-full">
        <Field label={t("รายละเอียด")}>
          <textarea name="description" rows={3} defaultValue={asset?.description ?? ""} className="input" />
        </Field>
      </div>
      {asset && (
        <Field label={t("หมวดหมู่")}>
          <select name="category_id" defaultValue={asset.category_id ?? ""} className="input">
            <option value="">{t("— ไม่ระบุ —")}</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
      )}
      <Field label={t("สถานที่")}>
        <select name="location_id" defaultValue={asset?.location_id ?? ""} className="input">
          <option value="">{t("— ไม่ระบุ —")}</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </Field>
      <Field label={t("ผู้ถือครอง")} hint={t("ผู้ที่ใช้งานหรือครอบครองทรัพย์สินนี้ (เมนูข้อมูลหลัก > ผู้ถือครอง)")}>
        <PersonPicker name="holder_id" defaultValue={asset?.holder_id} emptyLabel={t("— ไม่ระบุ —")} options={holders.map((m) => ({ id: m.id, label: person(m) }))} />
      </Field>
      <Field
        label={t("ผู้ดูแล")}
        hint={locked ? t("ทรัพย์สินถูกยืมผ่านการจองอยู่ เปลี่ยนได้หลังเช็คอินคืน") : t("เลือกจากรายชื่อผู้ดูแล (เมนูข้อมูลหลัก > รายชื่อผู้ดูแล)")}
      >
        <PersonPicker name="custodian_id" defaultValue={asset?.custodian_id} emptyLabel={t("— ไม่มีผู้ดูแล —")} disabled={locked} options={custodians.map((m) => ({ id: m.id, label: person(m) }))} />
      </Field>
      <Field label={t("สถานะ")} hint={locked ? undefined : t("ถ้าเลือกผู้ดูแล สถานะจะเป็น \"มีผู้ดูแล\" อัตโนมัติ")}>
        <select name="status" defaultValue={asset && !["in_custody", "checked_out"].includes(asset.status) ? asset.status : "available"} className="input" disabled={locked}>
          {locked ? <option>{t(ASSET_STATUS.checked_out.label)}</option> : Object.entries(ASSET_STATUS)
            .filter(([k]) => !["in_custody", "checked_out"].includes(k))
            .map(([k, s]) => <option key={k} value={k}>{t(s.label)}</option>)}
        </select>
      </Field>
      <Field label={t("หมายเลขซีเรียล")}>
        <ScanInput name="serial_number" defaultValue={asset?.serial_number ?? ""} className="input" />
      </Field>
      <Field label={t("มูลค่า (บาท)")}>
        <input name="value" type="number" step="0.01" min="0" defaultValue={asset?.value ?? ""} className="input" />
      </Field>
      <Field label={t("วันที่ซื้อ")}>
        <input name="purchase_date" type="date" defaultValue={asset?.purchase_date ?? ""} className="input" />
      </Field>
      <Field label={t("รูปภาพ")} hint={asset?.image ? t("อัปโหลดใหม่เพื่อแทนที่รูปเดิม") : undefined}>
        <input name="image" type="file" accept="image/*" className="input file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1" />
        {asset?.image && (
          <label className="mt-2 flex items-center gap-2 text-sm text-zinc-600"><input type="checkbox" name="remove_image" /> {t("ลบรูปเดิม")}</label>
        )}
      </Field>
      <div className="col-span-full">
        <span className="label">{t("แท็ก")}</span>
        <div className="flex flex-wrap gap-2">
          {tags.map((tg) => (
            <label key={tg.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300 px-3 py-1 text-sm has-[:checked]:border-orange-500 has-[:checked]:bg-orange-50">
              <input type="checkbox" name="tags" value={tg.id} defaultChecked={tagIds.includes(tg.id)} className="accent-orange-600" />
              {tg.name}
            </label>
          ))}
          {tags.length === 0 && <span className="text-sm text-zinc-500">{t("ยังไม่มีแท็ก")}</span>}
        </div>
      </div>
      <div className="flex justify-end gap-2 col-span-full">
        <a href={asset ? `/assets/${asset.id}` : "/assets"} className="btn-secondary">{t("ยกเลิก")}</a>
        <button className="btn-primary">{t("บันทึก")}</button>
      </div>
    </form>
  );
}

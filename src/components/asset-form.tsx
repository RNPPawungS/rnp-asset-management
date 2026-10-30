import { all } from "@/lib/db";
import { ASSET_STATUS } from "@/lib/util";
import { Field } from "./ui";

export function AssetForm({ action, asset, tagIds = [] }: { action: (fd: FormData) => Promise<void>; asset?: any; tagIds?: number[] }) {
  const categories = all<any>("SELECT * FROM categories ORDER BY name");
  const locations = all<any>("SELECT * FROM locations ORDER BY name");
  // The custodian list, plus the asset's current holder in case they were since removed from it.
  const custodians = all<any>("SELECT * FROM members WHERE is_custodian = 1 OR id = ? ORDER BY name", asset?.custodian_id ?? 0);
  const holders = all<any>("SELECT * FROM members ORDER BY name");
  const person = (m: any) => `${m.employee_code ? `${m.employee_code} · ` : ""}${m.name}${m.department ? ` (${m.department})` : ""}`;
  const tags = all<any>("SELECT * FROM tags ORDER BY name");
  const locked = asset?.status === "checked_out";
  return (
    <form action={action} className="card grid gap-5 p-6 md:grid-cols-2">
      {asset && <input type="hidden" name="id" value={asset.id} />}
      <Field label="รหัสทรัพย์สิน RNP" hint={asset ? `รหัสในระบบ: ${asset.code}` : "รหัสในระบบ (AST-xxxxx) จะออกให้อัตโนมัติ"}>
        <input name="rnp_code" defaultValue={asset?.rnp_code ?? ""} className="input font-mono" placeholder="เช่น RNP-IT-68-0001" />
      </Field>
      <Field label="ชื่อทรัพย์สิน *">
        <input name="title" required defaultValue={asset?.title} className="input" placeholder="เช่น MacBook Pro 14 นิ้ว" />
      </Field>
      <div className="md:col-span-2">
        <Field label="รายละเอียด">
          <textarea name="description" rows={3} defaultValue={asset?.description ?? ""} className="input" />
        </Field>
      </div>
      <Field label="หมวดหมู่">
        <select name="category_id" defaultValue={asset?.category_id ?? ""} className="input">
          <option value="">— ไม่ระบุ —</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <Field label="สถานที่">
        <select name="location_id" defaultValue={asset?.location_id ?? ""} className="input">
          <option value="">— ไม่ระบุ —</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </Field>
      <Field label="ผู้ถือครอง" hint="ผู้ที่ใช้งานหรือครอบครองทรัพย์สินนี้ (เมนูข้อมูลหลัก > ผู้ถือครอง)">
        <select name="holder_id" defaultValue={asset?.holder_id ?? ""} className="input">
          <option value="">— ไม่ระบุ —</option>
          {holders.map((m) => <option key={m.id} value={m.id}>{person(m)}</option>)}
        </select>
      </Field>
      <Field
        label="ผู้ดูแล"
        hint={locked ? "ทรัพย์สินถูกยืมผ่านการจองอยู่ เปลี่ยนได้หลังเช็คอินคืน" : "เลือกจากรายชื่อผู้ดูแล (เมนูข้อมูลหลัก > รายชื่อผู้ดูแล)"}
      >
        <select name="custodian_id" defaultValue={asset?.custodian_id ?? ""} className="input" disabled={locked}>
          <option value="">— ไม่มีผู้ดูแล —</option>
          {custodians.map((m) => <option key={m.id} value={m.id}>{person(m)}</option>)}
        </select>
      </Field>
      <Field label="สถานะ" hint={locked ? undefined : "ถ้าเลือกผู้ดูแล สถานะจะเป็น \"มีผู้ดูแล\" อัตโนมัติ"}>
        <select name="status" defaultValue={asset && !["in_custody", "checked_out"].includes(asset.status) ? asset.status : "available"} className="input" disabled={locked}>
          {locked ? <option>{ASSET_STATUS.checked_out.label}</option> : Object.entries(ASSET_STATUS)
            .filter(([k]) => !["in_custody", "checked_out"].includes(k))
            .map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
      </Field>
      <Field label="หมายเลขซีเรียล">
        <input name="serial_number" defaultValue={asset?.serial_number ?? ""} className="input" />
      </Field>
      <Field label="มูลค่า (บาท)">
        <input name="value" type="number" step="0.01" min="0" defaultValue={asset?.value ?? ""} className="input" />
      </Field>
      <Field label="วันที่ซื้อ">
        <input name="purchase_date" type="date" defaultValue={asset?.purchase_date ?? ""} className="input" />
      </Field>
      <Field label="รูปภาพ" hint={asset?.image ? "อัปโหลดใหม่เพื่อแทนที่รูปเดิม" : undefined}>
        <input name="image" type="file" accept="image/*" className="input file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1" />
        {asset?.image && (
          <label className="mt-2 flex items-center gap-2 text-sm text-zinc-600"><input type="checkbox" name="remove_image" /> ลบรูปเดิม</label>
        )}
      </Field>
      <div className="md:col-span-2">
        <span className="label">แท็ก</span>
        <div className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300 px-3 py-1 text-sm has-[:checked]:border-orange-500 has-[:checked]:bg-orange-50">
              <input type="checkbox" name="tags" value={t.id} defaultChecked={tagIds.includes(t.id)} className="accent-orange-600" />
              {t.name}
            </label>
          ))}
          {tags.length === 0 && <span className="text-sm text-zinc-500">ยังไม่มีแท็ก</span>}
        </div>
      </div>
      <div className="flex justify-end gap-2 md:col-span-2">
        <a href={asset ? `/assets/${asset.id}` : "/assets"} className="btn-secondary">ยกเลิก</a>
        <button className="btn-primary">บันทึก</button>
      </div>
    </form>
  );
}

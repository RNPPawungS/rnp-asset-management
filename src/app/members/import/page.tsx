import { Flash, PageHeader } from "@/components/ui";
import { importMembers } from "../../actions";
import { getI18n } from "@/lib/i18n/server";


export default async function ImportMembers({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t("นำเข้าผู้ถือครองจาก CSV")} subtitle={t("เพิ่มรายชื่อพนักงานหลายคนพร้อมกัน ตรวจรหัสพนักงานซ้ำให้อัตโนมัติ")} />
      <Flash sp={sp} />
      <form action={importMembers} className="card space-y-4 p-6">
        <div className="space-y-3 rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600">
          <div>
            <div className="font-medium text-zinc-800">{t("แบบที่ 1: ไฟล์ส่งออกจาก NRMS")}</div>
            <code className="mt-1 block break-all rounded bg-white p-2 text-xs">Id,Name,Custodies<br />"cmsh…","24030|BusinessDevelopmentMgr|Thatsanee Sangsud","0"</code>
            <span className="mt-1 block text-xs">
              {t("คอลัมน์ Name แยกด้วย | เป็น รหัสพนักงาน | ตำแหน่ง | ชื่อ-นามสกุล (ถ้ามีมากกว่า 3 ส่วน ส่วนกลางทั้งหมดจะรวมเป็นตำแหน่ง) ส่วนคอลัมน์ Id และ Custodies ไม่ถูกนำเข้า")}
            </span>
          </div>
          <div>
            <div className="font-medium text-zinc-800">{t("แบบที่ 2: คอลัมน์ทั่วไป")}</div>
            <code className="mt-1 block break-all rounded bg-white p-2 text-xs">employee_code,name,position,phone,email,department,sub_department</code>
            <span className="mt-1 block text-xs">{t("คอลัมน์ department ใส่ชื่อแผนก ถ้ายังไม่มีในข้อมูลหลักจะเพิ่มแผนกใหม่ให้อัตโนมัติ")} {t("คอลัมน์ sub_department (ไม่บังคับ) ใส่ชื่อแผนกย่อยในแผนกนั้น และจะเพิ่มให้อัตโนมัติเช่นกัน")}</span>
          </div>
        </div>
        <label className="block">
          <span className="label">{t("เลือกไฟล์ .csv")}</span>
          <input type="file" name="file" accept=".csv,text/csv" className="input" />
        </label>
        <label className="block">
          <span className="label">{t("หรือวางข้อมูล CSV")}</span>
          <textarea name="csv" rows={8} className="input font-mono text-xs" placeholder={"employee_code,name,position,phone,email,department\n24030,Thatsanee Sangsud,BusinessDevelopmentMgr,,,Business Development"} />
        </label>
        <fieldset className="space-y-2 text-sm">
          <legend className="label">{t("ถ้ารหัสพนักงานมีอยู่ในระบบแล้ว")}</legend>
          <label className="flex items-center gap-2"><input type="radio" name="mode" value="skip" defaultChecked className="accent-orange-600" /> {t("ข้าม ไม่แก้ข้อมูลเดิม")}</label>
          <label className="flex items-center gap-2"><input type="radio" name="mode" value="update" className="accent-orange-600" /> {t("อัปเดตชื่อ ตำแหน่ง และแผนกตามไฟล์")}</label>
        </fieldset>
        <div className="flex justify-end gap-2">
          <a href="/members" className="btn-secondary">{t("ยกเลิก")}</a>
          <button className="btn-primary">{t("นำเข้า")}</button>
        </div>
      </form>
    </>
  );
}

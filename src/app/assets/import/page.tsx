import { Flash, PageHeader } from "@/components/ui";
import { importAssets } from "../../actions";
import { getI18n } from "@/lib/i18n/server";

export default async function ImportAssets({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t("นำเข้าทรัพย์สินจาก CSV")} subtitle={t("หมวดหมู่และสถานที่ที่ยังไม่มีในระบบจะถูกสร้างให้อัตโนมัติ")} />
      <Flash sp={sp} />
      <form action={importAssets} className="card space-y-4 p-6">
        <div className="rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600">
          {t("คอลัมน์ที่รองรับ (แถวแรกเป็นหัวตาราง):")}
          <code className="mt-2 block break-all rounded bg-white p-2 text-xs">title,description,category,location,serial_number,value,purchase_date,rnp_code,holder_code</code>
          <span className="mt-1 block text-xs">{t("holder_code คือรหัสพนักงานของผู้ถือครอง (ถ้ามี)")}</span>
          <span className="mt-1 block text-xs">{t("หมายเลขซีเรียลและรหัส RNP ต้องไม่ซ้ำกับทรัพย์สินที่มีอยู่หรือแถวอื่นในไฟล์ แถวที่ไม่ผ่านจะไม่ถูกนำเข้า และแสดงเหตุผลในหน้าผลการนำเข้า")}</span>
          <a href="/api/export?template=1" className="mt-2 inline-block text-orange-700 hover:underline">{t("ดาวน์โหลดไฟล์ตัวอย่าง")}</a>
        </div>
        <label className="block">
          <span className="label">{t("เลือกไฟล์ .csv")}</span>
          <input type="file" name="file" accept=".csv,text/csv" className="input" />
        </label>
        <label className="block">
          <span className="label">{t("หรือวางข้อมูล CSV")}</span>
          <textarea name="csv" rows={8} className="input font-mono text-xs" placeholder={"title,description,category,location,serial_number,value,purchase_date,rnp_code\niPad Air,,คอมพิวเตอร์,สำนักงานใหญ่ ชั้น 3,IPAD-01,24900,2025-05-01,RNP-IT-2025-01-0100"} />
        </label>
        <div className="flex justify-end gap-2">
          <a href="/assets" className="btn-secondary">{t("ยกเลิก")}</a>
          <button className="btn-primary">{t("นำเข้า")}</button>
        </div>
      </form>
    </>
  );
}

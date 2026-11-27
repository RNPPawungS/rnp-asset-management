import { Flash, PageHeader } from "@/components/ui";
import { importAssets } from "../../actions";
import { getI18n } from "@/lib/i18n/server";

const COLUMNS = [
  ["title", "ชื่อทรัพย์สิน (จำเป็น)"],
  ["description", "รายละเอียด เช่น สเปก สี หรือหมายเหตุ (ใช้หัวคอลัมน์ detail หรือ รายละเอียด ก็ได้)"],
  ["category", "หมวดหมู่ (ถ้ายังไม่มีจะสร้างให้)"],
  ["location", "สถานที่ (ถ้ายังไม่มีจะสร้างให้)"],
  ["serial_number", "หมายเลขซีเรียล (ห้ามซ้ำ)"],
  ["value", "มูลค่า (บาท)"],
  ["purchase_date", "วันที่ซื้อ รูปแบบ YYYY-MM-DD"],
  ["rnp_code", "รหัสทรัพย์สิน RNP (ห้ามซ้ำ)"],
  ["holder_code", "รหัสพนักงานของผู้ถือครอง (ถ้ามี)"],
] as const;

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
          <table className="mt-2 text-xs">
            <tbody>
              {COLUMNS.map(([c, label]) => (
                <tr key={c}><td className="whitespace-nowrap py-0.5 pr-3 font-mono text-zinc-800">{c}</td><td className="py-0.5">{t(label)}</td></tr>
              ))}
            </tbody>
          </table>
          <span className="mt-1 block text-xs">{t("หมายเลขซีเรียลและรหัส RNP ต้องไม่ซ้ำกับทรัพย์สินที่มีอยู่หรือแถวอื่นในไฟล์ แถวที่ไม่ผ่านจะไม่ถูกนำเข้า และแสดงเหตุผลในหน้าผลการนำเข้า")}</span>
          <a href="/api/export?template=1" className="mt-2 inline-block text-orange-700 hover:underline">{t("ดาวน์โหลดไฟล์ตัวอย่าง")}</a>
        </div>
        <label className="block">
          <span className="label">{t("เลือกไฟล์ .csv")}</span>
          <input type="file" name="file" accept=".csv,text/csv" className="input" />
        </label>
        <label className="block">
          <span className="label">{t("หรือวางข้อมูล CSV")}</span>
          <textarea name="csv" rows={8} className="input font-mono text-xs" placeholder={"title,description,category,location,serial_number,value,purchase_date,rnp_code\niPad Air,สีเทา 256GB,คอมพิวเตอร์,สำนักงานใหญ่ ชั้น 3,IPAD-01,24900,2025-05-01,RNP-IT-2025-01-0100"} />
        </label>
        <div className="flex justify-end gap-2">
          <a href="/assets" className="btn-secondary">{t("ยกเลิก")}</a>
          <button className="btn-primary">{t("นำเข้า")}</button>
        </div>
      </form>
    </>
  );
}

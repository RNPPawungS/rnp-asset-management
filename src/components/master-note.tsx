import { getI18n } from "@/lib/i18n/server";

export async function MasterNote() {
  const { t } = await getI18n();
  return (
    <p className="mb-4 rounded-lg bg-zinc-100 px-4 py-2.5 text-sm text-zinc-600">
      {t("แก้ชื่อแล้วทุกหน้าที่ใช้ข้อมูลนี้จะเปลี่ยนตามทันที ส่วนการลบทำได้เฉพาะรายการที่ไม่มีทรัพย์สินหรือข้อมูลอื่นอ้างถึงอยู่")}
    </p>
  );
}

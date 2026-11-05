import { all } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";

/** Department (แผนก) picker fed by the department master data. Posts `department_id`. */
export async function DepartmentSelect({ defaultValue }: { defaultValue?: number | null }) {
  const { t } = await getI18n();
  const departments = all<{ id: number; name: string }>("SELECT id, name FROM departments ORDER BY name");
  return (
    <>
      <select name="department_id" className="input" defaultValue={defaultValue ?? ""}>
        <option value="">{t("— ไม่ระบุ —")}</option>
        {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
      {departments.length === 0 && <a href="/departments" className="mt-1 block text-xs text-orange-700 hover:underline">{t("ยังไม่มีแผนก เพิ่มได้ที่หน้าแผนก")}</a>}
    </>
  );
}

import { all } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";

/**
 * Department (แผนก) picker fed by the department master data, with each department's
 * sub-departments (แผนกย่อย) listed under it. Posts `department_id` as "12" for a department
 * or "12:5" for sub-department 5 of department 12.
 */
export async function DepartmentSelect({ defaultValue, subDefault }: { defaultValue?: number | null; subDefault?: number | null }) {
  const { t } = await getI18n();
  const departments = all<{ id: number; name: string }>("SELECT id, name FROM departments ORDER BY name");
  const subs = all<{ id: number; department_id: number; name: string }>("SELECT id, department_id, name FROM sub_departments ORDER BY name");
  const value = defaultValue ? (subDefault ? `${defaultValue}:${subDefault}` : String(defaultValue)) : "";
  return (
    <>
      <select name="department_id" className="input" defaultValue={value}>
        <option value="">{t("— ไม่ระบุ —")}</option>
        {departments.map((d) => [
          <option key={d.id} value={d.id}>{d.name}</option>,
          ...subs.filter((s) => s.department_id === d.id).map((s) => (
            <option key={`${d.id}:${s.id}`} value={`${d.id}:${s.id}`}>{"   └ "}{d.name} / {s.name}</option>
          )),
        ])}
      </select>
      {departments.length === 0 && <a href="/departments" className="mt-1 block text-xs text-orange-700 hover:underline">{t("ยังไม่มีแผนก เพิ่มได้ที่หน้าแผนก")}</a>}
    </>
  );
}

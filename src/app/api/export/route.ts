import { all } from "@/lib/db";
import { ASSET_STATUS } from "@/lib/util";

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  let header = ["code", "rnp_code", "title", "description", "category", "location", "serial_number", "value", "purchase_date", "status", "holder_code", "holder", "holder_position", "holder_department", "holder_sub_department", "custodian_code", "custodian", "tags"];
  let rows: unknown[][] = [];
  if (sp.get("template")) {
    header = ["title", "description", "category", "location", "serial_number", "value", "purchase_date", "rnp_code", "holder_code"];
    rows = [["iPad Air", "สีเทา 256GB ใช้สำหรับฝ่ายขาย", "คอมพิวเตอร์", "สำนักงานใหญ่ ชั้น 3", "IPAD-01", "24900", "2025-05-01", "RNP-IT-2025-01-0100", "EMP-0102"]];
  } else {
    const where: string[] = [], params: unknown[] = [];
    if (sp.get("status")) { where.push("a.status=?"); params.push(sp.get("status")); }
    if (sp.get("category")) { where.push("a.category_id=?"); params.push(Number(sp.get("category"))); }
    if (sp.get("custodian")) { where.push("a.custodian_id=?"); params.push(Number(sp.get("custodian"))); }
    if (sp.get("holder")) { where.push("a.holder_id=?"); params.push(Number(sp.get("holder"))); }
    if (sp.get("tag")) { where.push("a.id IN (SELECT asset_id FROM asset_tags WHERE tag_id=?)"); params.push(Number(sp.get("tag"))); }
    if (sp.get("location")) { where.push("a.location_id=?"); params.push(Number(sp.get("location"))); }
    for (const term of (sp.get("q") ?? "").split(/\s+/).filter(Boolean)) {
      const cols = ["a.title", "a.code", "a.rnp_code", "a.serial_number", "a.description", "c.name", "l.name", "m.name", "m.employee_code", "h.name", "h.employee_code", "h.position", "hd.name", "hsd.name"];
      where.push(`(${cols.map((c) => `${c} LIKE ?`).join(" OR ")})`);
      params.push(...cols.map(() => `%${term}%`));
    }
    rows = all<any>(
      `SELECT a.code, a.rnp_code, a.title, a.description, c.name cat, l.name loc, a.serial_number, a.value, a.purchase_date, a.status, h.employee_code holder_code, h.name holder, h.position holder_position, hd.name holder_department, hsd.name holder_sub_department, m.employee_code custodian_code, m.name custodian,
         (SELECT GROUP_CONCAT(t.name, '; ') FROM asset_tags at JOIN tags t ON t.id=at.tag_id WHERE at.asset_id=a.id) tags
       FROM assets a LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN locations l ON l.id=a.location_id
       LEFT JOIN members m ON m.id=a.custodian_id LEFT JOIN members h ON h.id=a.holder_id LEFT JOIN departments hd ON hd.id=h.department_id LEFT JOIN sub_departments hsd ON hsd.id=h.sub_department_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY a.code`,
      ...params,
    ).map((r) => {
      const v = Object.values(r);
      v[9] = ASSET_STATUS[v[9] as string]?.label ?? v[9];
      return v;
    });
  }
  const csv = "﻿" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${sp.get("template") ? "assets-template" : "assets"}.csv"`,
    },
  });
}

import { appApi, body, idOrNull } from "@/lib/appauth";
import { createAssetOp } from "@/lib/ops";
import { all } from "@/lib/db";
import { ASSET_STATUS } from "@/lib/util";
import { assetRow } from "@/lib/app-json";

const PAGE = 30;

/** Asset list with the same search and status filter as /mobile/assets, a page at a time. */
export const GET = appApi((ctx, req) => {
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim();
  const status = ASSET_STATUS[sp.get("status") ?? ""] ? sp.get("status")! : "";
  const offset = Math.max(Number(sp.get("offset")) || 0, 0);
  const where: string[] = [];
  const args: unknown[] = [];
  if (status) { where.push("a.status = ?"); args.push(status); }
  for (const w of q.toLowerCase().split(/\s+/).filter(Boolean)) {
    where.push(`lower(a.title || ' ' || a.code || ' ' || COALESCE(a.rnp_code,'') || ' ' || COALESCE(a.serial_number,'') || ' ' ||
      COALESCE(a.description,'') || ' ' || COALESCE(c.name,'') || ' ' || COALESCE(l.name,'') || ' ' || COALESCE(h.name,'') || ' ' ||
      COALESCE(h.employee_code,'') || ' ' || COALESCE(m.name,'')) LIKE ?`);
    args.push(`%${w}%`);
  }
  const from = `FROM assets a LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN locations l ON l.id=a.location_id
    LEFT JOIN members m ON m.id=a.custodian_id LEFT JOIN members h ON h.id=a.holder_id
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`;
  const count = all<{ n: number }>(`SELECT COUNT(*) n ${from}`, ...args)[0].n;
  const items = all<any>(`SELECT a.*, l.name loc, h.name holder ${from} ORDER BY a.id DESC LIMIT ? OFFSET ?`, ...args, PAGE, offset);
  return {
    count,
    count_text: ctx.t("พบ {n} รายการ", { n: count }),
    statuses: [{ key: "", label: ctx.t("ทั้งหมด") }, ...Object.entries(ASSET_STATUS).map(([key, v]) => ({ key, label: ctx.t(v.label) }))],
    items: items.map((a) => assetRow(ctx, a)),
    next_offset: offset + items.length < count ? offset + items.length : null,
  };
});

/** New asset from the app: { title, category_id, year, rnp_code, rnp_auto, location_id, holder_id, serial_number, description }. */
export const POST = appApi(async (ctx, req) => {
  const b = await body(req);
  const s = (k: string) => String(b[k] ?? "").trim();
  const { id, rnp } = createAssetOp(ctx.me.id, {
    title: s("title"), rnp_code: s("rnp_code"), rnp_auto: s("rnp_auto"), year: Number(b.year) || 0,
    category_id: idOrNull(b.category_id), location_id: idOrNull(b.location_id), holder_id: idOrNull(b.holder_id),
    serial_number: s("serial_number"), description: s("description"),
  });
  return { ok: true, id, rnp_code: rnp || null, message: ctx.t("บันทึกทรัพย์สินแล้ว") + (rnp ? ` (${rnp})` : "") };
});

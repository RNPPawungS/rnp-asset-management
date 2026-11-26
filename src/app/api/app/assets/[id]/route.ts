import { appApi, body, idOrNull } from "@/lib/appauth";
import { all, get } from "@/lib/db";
import { OpError, addNoteOp, assignCustodyOp, releaseCustodyOp, setHolderOp } from "@/lib/ops";
import { activityRow, assetStatus, bookingRow } from "@/lib/app-json";

const HISTORY = 15;

/** One asset, as on /mobile/assets/[id]: details, holder, custody, related bookings and history. */
export const GET = appApi((ctx, req, { id }: { id: string }) => {
  const { t } = ctx;
  const a = get<any>(
    `SELECT a.*, c.name cat, c.color, l.name loc, m.name custodian, h.name holder, h.employee_code holder_code FROM assets a
     LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN locations l ON l.id=a.location_id
     LEFT JOIN members m ON m.id=a.custodian_id LEFT JOIN members h ON h.id=a.holder_id WHERE a.id=?`,
    Number(id),
  );
  if (!a) throw new OpError("ไม่พบทรัพย์สิน");
  const all_ = new URL(req.url).searchParams.get("history") === "all";
  const tags = all<{ name: string }>("SELECT t.name FROM tags t JOIN asset_tags at ON at.tag_id=t.id WHERE at.asset_id=? ORDER BY t.name", a.id);
  const activity = all<any>(
    `SELECT ac.*, m.name actor FROM activities ac LEFT JOIN members m ON m.id=ac.actor_id WHERE ac.asset_id=? ORDER BY ac.id DESC ${all_ ? "" : `LIMIT ${HISTORY + 1}`}`,
    a.id,
  );
  const bookings = all<any>(
    `SELECT b.*, m.name custodian, (SELECT COUNT(*) FROM booking_assets WHERE booking_id=b.id) n FROM bookings b
     JOIN booking_assets ba ON ba.booking_id=b.id LEFT JOIN members m ON m.id=b.custodian_id
     WHERE ba.asset_id=? AND b.status IN ('draft','reserved','ongoing') ORDER BY b.start_at`,
    a.id,
  );
  const d = (label: string, value: string | null | undefined, extra: Record<string, unknown> = {}) => ({ label: t(label), value: value || "-", ...extra });
  return {
    id: a.id, title: a.title, code: a.code, rnp_code: a.rnp_code ?? null, image: a.image ?? null,
    description: a.description ?? null, custodian: a.custodian ?? null, custodian_text: a.custodian ? t("โดย {name}", { name: a.custodian }) : null,
    holder_id: a.holder_id ?? null,
    holder_label: a.holder ? `${a.holder_code ? `${a.holder_code} · ` : ""}${a.holder}` : null,
    ...assetStatus(ctx, a.status),
    details: [
      d("รหัสทรัพย์สิน RNP", a.rnp_code, { mono: true }),
      d("รหัสในระบบ", a.code, { mono: true }),
      d("หมวดหมู่", a.cat, a.cat ? { color: a.color } : {}),
      d("สถานที่", a.loc ? `📍 ${a.loc}` : null),
      d("ผู้ถือครอง", a.holder ? `${a.holder}${a.holder_code ? ` · ${a.holder_code}` : ""}` : null),
      d("ผู้ดูแล", a.custodian),
      d("หมายเลขซีเรียล", a.serial_number, { mono: true }),
      d("มูลค่า", ctx.fmtMoney(a.value)),
      d("วันที่ซื้อ", ctx.fmtDate(a.purchase_date)),
      d("แท็ก", tags.map((x) => x.name).join(", ")),
    ],
    // What the custody section offers, by status (same rules as the web).
    custody:
      a.status === "available" ? { mode: "assign" }
      : a.status === "in_custody" ? { mode: "release", text: `${t("ปัจจุบันอยู่กับ")} ${a.custodian ?? "-"}` }
      : a.status === "checked_out" ? { mode: "info", text: `${t("ถูกยืมผ่านการจอง โดย")} ${a.custodian ?? "-"} — ${t("รับคืนได้ที่หน้าการจอง")}` }
      : { mode: "info", text: t("ไม่สามารถมอบหมายได้ระหว่างสถานะนี้") },
    bookings: bookings.map((b) => bookingRow(ctx, b)),
    activity: activity.slice(0, all_ ? undefined : HISTORY).map((x) => activityRow(ctx, x)),
    more_history: !all_ && activity.length > HISTORY,
  };
});

/** { action: "note", note } | { action: "holder", holder_id } | { action: "custody", member_id } | { action: "release" } */
export const POST = appApi(async (ctx, req, { id }: { id: string }) => {
  const b = await body(req);
  const assetId = Number(id);
  const me = ctx.me.id;
  let msg: string;
  switch (b.action) {
    case "note": msg = addNoteOp(me, assetId, String(b.note ?? "").trim()); break;
    case "holder": msg = setHolderOp(me, assetId, idOrNull(b.holder_id)); break;
    case "custody": msg = assignCustodyOp(me, assetId, idOrNull(b.member_id)); break;
    case "release": msg = releaseCustodyOp(me, assetId); break;
    default: throw new OpError("คำสั่งไม่ถูกต้อง");
  }
  return { ok: true, message: msg ? ctx.t(msg) : "" };
});

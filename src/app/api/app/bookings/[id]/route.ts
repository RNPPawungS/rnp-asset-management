import { appApi, body } from "@/lib/appauth";
import { all, get } from "@/lib/db";
import { OpError, bookingTransitionOp } from "@/lib/ops";
import { assetRow, bookingRow } from "@/lib/app-json";

/** One booking, as on /mobile/bookings/[id], with the actions its status allows. */
export const GET = appApi((ctx, _req, { id }: { id: string }) => {
  const { t } = ctx;
  const b = get<any>(
    `SELECT b.*, m.name custodian, m.phone, (SELECT COUNT(*) FROM booking_assets WHERE booking_id=b.id) n
     FROM bookings b LEFT JOIN members m ON m.id=b.custodian_id WHERE b.id=?`,
    Number(id),
  );
  if (!b) throw new OpError("ไม่พบการจอง");
  const assets = all<any>(
    `SELECT a.*, l.name loc, h.name holder FROM assets a JOIN booking_assets ba ON ba.asset_id=a.id
     LEFT JOIN locations l ON l.id=a.location_id LEFT JOIN members h ON h.id=a.holder_id
     WHERE ba.booking_id=? ORDER BY a.title`,
    b.id,
  );
  const steps = [["draft", "ร่าง"], ["reserved", "จองแล้ว"], ["ongoing", "กำลังยืม"], ["completed", "คืนแล้ว"]];
  const cur = steps.findIndex(([x]) => x === b.status);
  const actions: { action: string; label: string; primary: boolean }[] = [];
  if (b.status === "draft") actions.push({ action: "reserve", label: `✓ ${t("ยืนยันการจอง")}`, primary: true });
  if (b.status === "reserved") actions.push({ action: "checkout", label: `📤 ${t("เช็คเอาท์ (ส่งมอบของ)")}`, primary: true });
  if (b.status === "ongoing") actions.push({ action: "checkin", label: `📥 ${t("เช็คอิน (รับคืน)")}`, primary: true });
  if (["draft", "reserved"].includes(b.status)) actions.push({ action: "cancel", label: t("ยกเลิกการจอง"), primary: false });
  return {
    ...bookingRow(ctx, b),
    phone: b.phone ?? null,
    notes: b.notes ?? null,
    overdue: bookingRow(ctx, b).status === "overdue",
    steps: steps.map(([, label], i) => ({ label: t(label), done: b.status !== "cancelled" && i <= cur })),
    actions,
    assets_title: t("ทรัพย์สินในการจอง ({n})", { n: assets.length }),
    assets: assets.map((a) => assetRow(ctx, a)),
  };
});

/** { action: "reserve" | "checkout" | "checkin" | "cancel" } */
export const POST = appApi(async (ctx, req, { id }: { id: string }) => {
  const b = await body(req);
  return { ok: true, message: ctx.t(bookingTransitionOp(ctx.me.id, Number(id), String(b.action ?? ""))) };
});

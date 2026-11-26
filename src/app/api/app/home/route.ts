import { appApi } from "@/lib/appauth";
import { all, get } from "@/lib/db";
import { nowLocal } from "@/lib/util";
import { activityRow, bookingRow } from "@/lib/app-json";

/** The app's home tab, same content as /mobile. */
export const GET = appApi((ctx) => {
  const total = get<{ n: number }>("SELECT COUNT(*) n FROM assets WHERE status != 'retired'")!.n;
  const by = Object.fromEntries(all<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM assets GROUP BY status").map((r) => [r.status, r.n]));
  const bookings = all<any>(
    `SELECT b.*, m.name custodian, (SELECT COUNT(*) FROM booking_assets WHERE booking_id=b.id) n
     FROM bookings b LEFT JOIN members m ON m.id=b.custodian_id
     WHERE b.status IN ('reserved','ongoing') ORDER BY CASE WHEN b.status='ongoing' THEN 0 ELSE 1 END, b.start_at LIMIT 5`,
  );
  const overdue = get<{ n: number }>("SELECT COUNT(*) n FROM bookings WHERE status='ongoing' AND end_at < ?", nowLocal())!.n;
  const activity = all<any>(
    `SELECT ac.*, a.title, a.id aid, m.name actor FROM activities ac
     JOIN assets a ON a.id=ac.asset_id LEFT JOIN members m ON m.id=ac.actor_id
     ORDER BY ac.id DESC LIMIT 8`,
  );
  return {
    name: ctx.me.name,
    total,
    available: by.available ?? 0,
    checked_out: by.checked_out ?? 0,
    maintenance: by.maintenance ?? 0,
    overdue,
    overdue_text: overdue ? ctx.t("มีการยืม {n} รายการที่เกินกำหนดคืนแล้ว", { n: overdue }) : null,
    bookings: bookings.map((b) => bookingRow(ctx, b)),
    activity: activity.map((a) => activityRow(ctx, a)),
  };
});

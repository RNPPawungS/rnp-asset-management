import { appApi } from "@/lib/appauth";
import { all } from "@/lib/db";
import { nowLocal } from "@/lib/util";
import { bookingRow } from "@/lib/app-json";

const TABS: [string, string, string][] = [
  ["active", "กำลังดำเนินการ", "b.status IN ('draft','reserved','ongoing')"],
  ["ongoing", "กำลังยืม", "b.status = 'ongoing'"],
  ["overdue", "เกินกำหนดคืน", "b.status = 'ongoing' AND b.end_at < ?"],
  ["reserved", "จองแล้ว", "b.status = 'reserved'"],
  ["completed", "คืนแล้ว", "b.status = 'completed'"],
];

/** Bookings by tab, as on /mobile/bookings. */
export const GET = appApi((ctx, req) => {
  const status = new URL(req.url).searchParams.get("status");
  const tab = TABS.find(([k]) => k === status) ?? TABS[0];
  const items = all<any>(
    `SELECT b.*, m.name custodian, (SELECT COUNT(*) FROM booking_assets WHERE booking_id=b.id) n
     FROM bookings b LEFT JOIN members m ON m.id=b.custodian_id WHERE ${tab[2]}
     ORDER BY ${tab[0] === "completed" ? "b.end_at DESC LIMIT 50" : "CASE b.status WHEN 'ongoing' THEN 0 WHEN 'reserved' THEN 1 ELSE 2 END, b.start_at"}`,
    ...(tab[0] === "overdue" ? [nowLocal()] : []),
  );
  return {
    tab: tab[0],
    tabs: TABS.map(([key, label]) => ({ key, label: ctx.t(label) })),
    count_text: ctx.t("{n} รายการ", { n: items.length }),
    items: items.map((b) => bookingRow(ctx, b)),
  };
});

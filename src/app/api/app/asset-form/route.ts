import { appApi } from "@/lib/appauth";
import { all } from "@/lib/db";
import { RNP_PREFIX, rnpYears, thisYear } from "@/lib/rnp-code";

/** What the app's "เพิ่มทรัพย์สิน" screen offers: categories (with their เลขหมวด), years (ค.ศ.) and locations. */
export const GET = appApi((ctx) => {
  const categories = all<{ id: number; name: string; code: string | null }>("SELECT id, name, code FROM categories ORDER BY name");
  const locations = all<{ id: number; name: string }>("SELECT id, name FROM locations ORDER BY name");
  return {
    prefix: RNP_PREFIX,
    default_year: thisYear(),
    years: rnpYears(),
    categories: [
      { id: 0, label: ctx.t("— ไม่ระบุ —"), code: null },
      ...categories.map((c) => ({ id: c.id, label: c.code ? `${c.code} · ${c.name}` : c.name, code: c.code })),
    ],
    locations: [{ id: 0, label: ctx.t("— ไม่ระบุ —") }, ...locations.map((l) => ({ id: l.id, label: l.name }))],
  };
});

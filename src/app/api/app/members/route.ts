import { appApi } from "@/lib/appauth";
import { all } from "@/lib/db";
import { MEMBERS_SQL, personLabel } from "@/lib/util";

/** People for the app's pickers: ?custodians=1 for the custodian list (ผู้ดูแล), else every holder. */
export const GET = appApi((_ctx, req) => {
  const custodians = new URL(req.url).searchParams.get("custodians") === "1";
  const rows = all<any>(`${MEMBERS_SQL}${custodians ? " WHERE m.is_custodian = 1" : ""} ORDER BY m.name`);
  return { items: rows.map((m) => ({ id: m.id, label: personLabel(m) })) };
});

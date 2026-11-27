import { appApi } from "@/lib/appauth";
import { get } from "@/lib/db";
import { nextRnpCode } from "@/lib/rnp-code";

/** ?category_id=&year= -> the next RNP number of that category in that year, and a line saying the last one used. */
export const GET = appApi((ctx, req) => {
  const sp = new URL(req.url).searchParams;
  const categoryId = Number(sp.get("category_id")) || 0;
  const year = Number(sp.get("year")) || 0;
  if (!categoryId) return { code: "", hint: ctx.t("เลือกหมวดหมู่และปี ระบบจะกรอกเลขลำดับถัดไปให้") };
  const n = nextRnpCode(categoryId, year);
  if (!n) {
    const known = get("SELECT 1 FROM categories WHERE id = ?", categoryId);
    return { code: "", hint: ctx.t(known ? "หมวดหมู่นี้ยังไม่มีเลขหมวด ตั้งได้ที่เมนูข้อมูลหลัก > หมวดหมู่ หรือพิมพ์รหัสเอง" : "ไม่พบหมวดหมู่ที่เลือก") };
  }
  return {
    code: n.code, last: n.last, count: n.count,
    hint: n.last
      ? ctx.t("เลขล่าสุดของหมวดนี้ในปี {year}: {last} (มี {n} รายการ)", { year, last: n.last, n: n.count })
      : ctx.t("ยังไม่มีทรัพย์สินหมวดนี้ในปี {year} เริ่มที่เลข 0001", { year }),
  };
});

"use client";
import { useState } from "react";
import { useI18n } from "./i18n-client";

type Next = { code: string; last: string | null; count: number };

/**
 * New-asset form: หมวดหมู่ and ปีที่จัดทำ (ค.ศ.) dropdowns, and the RNP asset number that follows
 * from them. Picking a category and year fills in the next running number of that category in that
 * year (from `table`, worked out on the server), and says which number was used last. The number
 * can still be typed over; it is only refilled while it is the one the form filled in.
 */
export function RnpCodeFields({
  categories, years, defaultYear, table, prefix,
}: {
  categories: { id: number; name: string; code: string | null }[];
  years: number[];
  defaultYear: number;
  table: Record<string, Record<string, Next>>;
  prefix: string;
}) {
  const { t } = useI18n();
  const [cat, setCat] = useState("");
  const [year, setYear] = useState(String(defaultYear));
  const [code, setCode] = useState("");
  const [auto, setAuto] = useState("");

  const next = (c: string, y: string) => (c ? table[c]?.[y] : undefined);
  function pick(c: string, y: string) {
    setCat(c);
    setYear(y);
    const n = next(c, y);
    // Refill only while the box is empty or still holds the number filled in last time.
    if (code === "" || code === auto) {
      setCode(n?.code ?? "");
      setAuto(n?.code ?? "");
    }
  }

  const n = next(cat, year);
  const category = categories.find((c) => String(c.id) === cat);
  let hint: React.ReactNode = t("เลือกหมวดหมู่และปี ระบบจะกรอกเลขลำดับถัดไปให้ (รหัสในระบบ AST-xxxxx ออกให้อัตโนมัติ)");
  if (category && !category.code) hint = t("หมวดหมู่นี้ยังไม่มีเลขหมวด ตั้งได้ที่เมนูข้อมูลหลัก > หมวดหมู่ หรือพิมพ์รหัสเอง");
  else if (n) {
    hint = n.last
      ? t("เลขล่าสุดของหมวดนี้ในปี {year}: {last} (มี {n} รายการ)", { year, last: n.last, n: n.count })
      : t("ยังไม่มีทรัพย์สินหมวดนี้ในปี {year} เริ่มที่เลข 0001", { year });
  }
  const typedOver = !!n && code !== n.code;

  return (
    <>
      <label className="block">
        <span className="label">{t("หมวดหมู่")}</span>
        <select name="category_id" value={cat} onChange={(e) => pick(e.target.value, year)} className="input">
          <option value="">{t("— ไม่ระบุ —")}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.code ? `${c.code} · ${c.name}` : c.name}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="label">{t("ปีที่จัดทำ (ค.ศ.)")}</span>
        <select name="rnp_year" value={year} onChange={(e) => pick(cat, e.target.value)} className="input">
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </label>
      <div className="block">
        <label className="label" htmlFor="rnp_code">{t("รหัสทรัพย์สิน RNP")}</label>
        <div className="flex gap-2">
          <input
            id="rnp_code" name="rnp_code" value={code} onChange={(e) => setCode(e.target.value)}
            className="input font-mono" placeholder={`${prefix}-${year}-01-0001`} autoComplete="off"
          />
          {typedOver && (
            <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => { setCode(n!.code); setAuto(n!.code); }} title={t("ใช้เลขถัดไป")}>
              ↺ {n!.code.slice(-4)}
            </button>
          )}
        </div>
        <input type="hidden" name="rnp_auto" value={auto} />
        <span className="mt-1 block text-xs text-zinc-500">{hint}</span>
      </div>
    </>
  );
}

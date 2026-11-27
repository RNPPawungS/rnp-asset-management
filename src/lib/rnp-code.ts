import { all, codeFromName, get } from "./db";

export { codeFromName };

/**
 * RNP asset numbers (รหัสทรัพย์สิน RNP) are written as
 *   RNP-IT-<year, ค.ศ.>-<category number>-<running number>   e.g. RNP-IT-2026-03-0022
 * The running number restarts at 0001 for each category in each year. A category's number is
 * set on ข้อมูลหลัก > หมวดหมู่ (filled from a name such as "03-Input" when the category is made).
 */
export const RNP_PREFIX = (process.env.RNP_CODE_PREFIX || "RNP-IT").trim().toUpperCase();
const DIGITS = 4;
const PLACEHOLDER = 9999;

/** This year (ค.ศ.) in the organisation's timezone. */
export function thisYear() {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: process.env.APP_TZ || "Asia/Bangkok", year: "numeric" }).format(new Date()));
}

/** Years offered on the asset form: next year back to ten years ago, newest first. */
export function rnpYears(y = thisYear()) {
  return Array.from({ length: 12 }, (_, i) => y + 1 - i);
}

/** Category numbers are short: digits or letters, up to 4 characters. */
export function validCategoryCode(code: string) {
  return /^[A-Za-z0-9]{1,4}$/.test(code);
}

const head = (year: number, cat: string) => `${RNP_PREFIX}-${year}-${cat.toUpperCase()}-`;

/** The running number at the end of `code` when it belongs to this category and year, else null. */
function running(code: string, year: number, cat: string) {
  const h = head(year, cat);
  if (!code.toUpperCase().startsWith(h)) return null;
  const rest = code.slice(h.length);
  return /^\d+$/.test(rest) ? Number(rest) : null;
}

function taken(code: string) {
  return !!get(
    `SELECT 1 FROM assets WHERE upper(rnp_code) = upper(?) OR upper(code) = upper(?)
     UNION ALL SELECT 1 FROM asset_code_aliases WHERE code = ?`,
    code, code, code,
  );
}

export type RnpNext = { code: string; last: string | null; count: number };

/** The next free RNP number for a category and year, and the last one in use; null when the category has no number. */
export function nextRnpCode(categoryId: number | null, year: number): RnpNext | null {
  if (!categoryId || !Number.isInteger(year) || year < 1900 || year > 2999) return null;
  const cat = get<{ code: string | null }>("SELECT code FROM categories WHERE id = ?", categoryId)?.code;
  if (!cat) return null;
  const h = head(year, cat);
  const rows = all<{ rnp_code: string }>("SELECT rnp_code FROM assets WHERE upper(rnp_code) LIKE ? ESCAPE '\\'", h.replace(/[\\%_]/g, "\\$&") + "%");
  let max = 0, last: string | null = null, count = 0;
  for (const r of rows) {
    const n = running(r.rnp_code, year, cat);
    if (n === null) continue;
    count++;
    // 9999 marks a stand-in number (e.g. SAM-0066's RNP-IT-2025-07-9999 from the Shelf move), not the
    // end of the sequence, so it doesn't push the next number to 10000.
    if (n >= PLACEHOLDER) continue;
    if (n > max) { max = n; last = r.rnp_code; }
  }
  for (let n = max + 1; ; n++) {
    const code = h + String(n).padStart(DIGITS, "0");
    if (!taken(code)) return { code, last, count };
  }
}

/**
 * Every category's next number for every offered year, for the web form to fill in without a
 * round trip: { "<categoryId>": { "<year>": { code, last, count } } }.
 */
export function rnpTable(years = rnpYears()) {
  const out: Record<string, Record<string, RnpNext>> = {};
  for (const c of all<{ id: number; code: string | null }>("SELECT id, code FROM categories WHERE code IS NOT NULL AND code != ''")) {
    out[c.id] = {};
    for (const y of years) out[c.id][y] = nextRnpCode(c.id, y)!;
  }
  return out;
}

/**
 * The RNP number to save for a new asset. `auto` is the number the form filled in: when someone
 * else saved that number meanwhile, the next free one is used instead, so two people adding
 * assets at once never clash. A number typed by hand is kept as typed.
 */
export function resolveRnpCode(typed: string, auto: string, categoryId: number | null, year: number) {
  if (typed && auto && typed.toUpperCase() === auto.toUpperCase() && taken(typed)) {
    return nextRnpCode(categoryId, year)?.code ?? typed;
  }
  return typed;
}

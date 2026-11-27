import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { get } from "./db";
import { SESSION_COOKIE, verify } from "./session";
import { canSignIn } from "./auth";
import { LOCALE, type Lang } from "./i18n";

export type Member = { id: number; name: string; email: string | null; position: string | null; department_id?: number | null; sub_department_id?: number | null; role: string; is_custodian?: number };

export const ASSET_STATUS: Record<string, { label: string; cls: string }> = {
  available: { label: "พร้อมใช้งาน", cls: "bg-emerald-100 text-emerald-800" },
  in_custody: { label: "มีผู้ดูแล", cls: "bg-sky-100 text-sky-800" },
  checked_out: { label: "ถูกยืมออก", cls: "bg-amber-100 text-amber-800" },
  maintenance: { label: "ซ่อมบำรุง", cls: "bg-orange-100 text-orange-800" },
  retired: { label: "ปลดระวาง", cls: "bg-zinc-200 text-zinc-700" },
};

export const BOOKING_STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "ร่าง", cls: "bg-zinc-100 text-zinc-700" },
  reserved: { label: "จองแล้ว", cls: "bg-indigo-100 text-indigo-800" },
  ongoing: { label: "กำลังยืม", cls: "bg-amber-100 text-amber-800" },
  overdue: { label: "เกินกำหนดคืน", cls: "bg-red-100 text-red-800" },
  completed: { label: "คืนแล้ว", cls: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "ยกเลิก@@status", cls: "bg-zinc-200 text-zinc-600" },
};

export const ROLES: Record<string, string> = { admin: "ผู้ดูแลระบบ", staff: "เจ้าหน้าที่", member: "ผู้ใช้ทั่วไป" };

/** The signed-in member; redirects to /login when there is no valid session (or the member was deleted). */
export async function currentUser(): Promise<Member> {
  const session = await verify<{ uid: number }>((await cookies()).get(SESSION_COOKIE)?.value);
  const m = session && get<Member>("SELECT * FROM members WHERE id = ?", session.uid);
  if (!m) redirect("/login");
  // A session issued before the rules changed (outside the email domain, or no longer in the
  // custodian list) stops working at once: only administrators use the system.
  if (!canSignIn(m)) redirect("/api/auth/logout?denied=1");
  return m;
}

export const APP_TZ = process.env.APP_TZ || "Asia/Bangkok";

/** Current wall-clock time in the organisation's timezone, as "YYYY-MM-DDTHH:mm" (same shape as datetime-local inputs). */
export function nowLocal() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: APP_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function bookingDisplayStatus(b: { status: string; end_at: string }) {
  if (b.status === "ongoing" && b.end_at < nowLocal()) return "overdue";
  return b.status;
}

// Two kinds of timestamps live in the DB: SQLite datetime('now') values ("YYYY-MM-DD HH:MM:SS", UTC)
// and booking times from datetime-local inputs ("YYYY-MM-DDTHH:mm", already org wall time).
function parse(s: string): { d: Date; tz: string } {
  if (/^\d{4}-\d\d-\d\d \d/.test(s)) return { d: new Date(s.replace(" ", "T") + "Z"), tz: APP_TZ };
  if (/^\d{4}-\d\d-\d\dT\d/.test(s)) return { d: new Date(s + "Z"), tz: "UTC" };
  return { d: new Date(s + "T00:00:00Z"), tz: "UTC" };
}

export function fmtDate(s?: string | null, lang: Lang = "th") {
  if (!s) return "-";
  const { d, tz } = parse(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short", year: "numeric", timeZone: tz });
}

export function fmtDateTime(s?: string | null, lang: Lang = "th") {
  if (!s) return "-";
  const { d, tz } = parse(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleString(LOCALE[lang], {
    day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: tz,
  });
}

export function fmtMoney(n?: number | null, lang: Lang = "th") {
  if (n == null) return "-";
  return n.toLocaleString(LOCALE[lang], { style: "currency", currency: "THB", maximumFractionDigits: 0 });
}

/** Baht with up to 2 decimals, e.g. ฿12,840.50, for service costs. */
export function fmtCost(n?: number | null, lang: Lang = "th") {
  if (n == null) return "-";
  return n.toLocaleString(LOCALE[lang], { style: "currency", currency: "THB", minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
}

export function str(fd: FormData, k: string) {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
}
export function num(fd: FormData, k: string): number | null {
  const v = str(fd, k);
  return v === "" ? null : Number(v);
}

/**
 * Department columns for a query over `members m` joined with DEPT_JOIN: `department` is the label
 * shown everywhere ("แผนก / แผนกย่อย"), `department_name` and `sub_department` are the two parts.
 */
export const DEPT_COLS = "d.name || COALESCE(' / ' || sd.name, '') department, d.name department_name, sd.name sub_department";
export const DEPT_JOIN = "LEFT JOIN departments d ON d.id = m.department_id LEFT JOIN sub_departments sd ON sd.id = m.sub_department_id";

/** Holders with their department label (แผนก / แผนกย่อย) joined in as `department`. Add WHERE/ORDER BY using the `m.` alias. */
export const MEMBERS_SQL = `SELECT m.*, ${DEPT_COLS} FROM members m ${DEPT_JOIN}`;

/** "EMP-0102 · Name (Position · Department)" for holder pickers. */
export function personLabel(m: { employee_code?: string | null; name: string; position?: string | null; department?: string | null }) {
  const extra = [m.position, m.department].filter(Boolean).join(" · ");
  return `${m.employee_code ? `${m.employee_code} · ` : ""}${m.name}${extra ? ` (${extra})` : ""}`;
}

/** File types accepted as a ค่าบริการ reference document (quotation, invoice, contract...). */
export const DOC_EXTS = [".pdf", ".png", ".jpg", ".jpeg", ".webp", ".doc", ".docx", ".xls", ".xlsx"];

/** Days from today (Bangkok) until a YYYY-MM-DD due date; negative once it has passed. */
export function daysUntil(date?: string | null): number | null {
  if (!date) return null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: APP_TZ });
  return Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
}

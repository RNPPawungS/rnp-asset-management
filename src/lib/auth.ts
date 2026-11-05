import { CUSTODIAN_EMAIL, get, run } from "./db";
import type { Member } from "./util";

export const GOOGLE = {
  authUrl: process.env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth",
  tokenUrl: process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token",
  userinfoUrl: process.env.GOOGLE_USERINFO_URL || "https://openidconnect.googleapis.com/v1/userinfo",
};

export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
/** Pick-a-member login for local development/testing only. Never on in production unless explicitly enabled. */
export const devLoginEnabled = () =>
  process.env.AUTH_DEV_LOGIN === "1" || (process.env.NODE_ENV !== "production" && !googleEnabled());

const list = (v?: string) => (v || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

/**
 * When ALLOWED_EMAIL_DOMAINS is set, ONLY emails in those domains may use the system at all,
 * admins and people added by hand included. Unset means no domain restriction.
 */
export function emailAllowed(email?: string | null) {
  const domains = list(process.env.ALLOWED_EMAIL_DOMAINS);
  if (!domains.length) return true;
  return domains.includes((email || "").toLowerCase().split("@").at(-1) ?? "");
}

/**
 * Decide who may sign in with a verified Google email:
 * - the email's domain must pass emailAllowed (when ALLOWED_EMAIL_DOMAINS is set);
 * - an existing member with that email may sign in;
 * - otherwise a new member is created when the domain is allowed (or the email is in ADMIN_EMAILS
 *   and no domain restriction is set).
 * Emails in ADMIN_EMAILS are always given the admin role.
 */
export function resolveMember(email: string, name: string): { member?: Member; error?: string } {
  email = email.toLowerCase();
  const admins = list(process.env.ADMIN_EMAILS);
  const domains = list(process.env.ALLOWED_EMAIL_DOMAINS);
  if (!emailAllowed(email)) {
    return { error: `เข้าสู่ระบบได้เฉพาะอีเมล ${domains.map((d) => "@" + d).join(", ")} เท่านั้น` };
  }
  let m = get<Member>("SELECT * FROM members WHERE lower(email) = ?", email);
  if (!m) {
    const domain = email.split("@")[1];
    if (!admins.includes(email) && !domains.includes(domain)) {
      return { error: `บัญชี ${email} ยังไม่ได้รับสิทธิ์เข้าใช้งาน กรุณาติดต่อผู้ดูแลระบบ` };
    }
    const id = run("INSERT INTO members (name, email, role) VALUES (?,?,?)", name || email, email, "member").lastInsertRowid;
    m = get<Member>("SELECT * FROM members WHERE id = ?", id)!;
  }
  if (admins.includes(email) && m.role !== "admin") {
    run("UPDATE members SET role='admin' WHERE id=?", m.id);
    m.role = "admin";
  }
  // The IT account is the administrator (ผู้ดูแล) and always stays in the custodian list.
  if (email === CUSTODIAN_EMAIL) run("UPDATE members SET is_custodian = 1 WHERE id = ? AND is_custodian = 0", m.id);
  return { member: m };
}

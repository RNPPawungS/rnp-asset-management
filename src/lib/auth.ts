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

/** Accounts that are always administrators: the IT account plus anyone in ADMIN_EMAILS. */
export function isAdminEmail(email?: string | null) {
  const e = (email || "").trim().toLowerCase();
  return e === CUSTODIAN_EMAIL || list(process.env.ADMIN_EMAILS).includes(e);
}

/**
 * Only administrators (ผู้ดูแล, the custodian list) may use the system. Holders are names on
 * assets and bookings and never sign in. Checked at sign-in and on every request.
 */
export function canSignIn(m: { email?: string | null; is_custodian?: number | null }) {
  return emailAllowed(m.email) && (!!m.is_custodian || isAdminEmail(m.email));
}

/**
 * Decide who may sign in with a verified Google email:
 * - the email's domain must pass emailAllowed (when ALLOWED_EMAIL_DOMAINS is set);
 * - the member must be in the custodian list (ผู้ดูแล); everyone else is refused;
 * - the IT account and ADMIN_EMAILS are always let in, created on first sign-in if needed,
 *   and put in the custodian list. ADMIN_EMAILS are also given the admin role.
 */
export function resolveMember(email: string, name: string): { member?: Member; error?: string } {
  email = email.toLowerCase();
  const domains = list(process.env.ALLOWED_EMAIL_DOMAINS);
  if (!emailAllowed(email)) {
    return { error: `เข้าสู่ระบบได้เฉพาะอีเมล ${domains.map((d) => "@" + d).join(", ")} เท่านั้น` };
  }
  let m = get<Member>("SELECT * FROM members WHERE lower(email) = ?", email);
  if (isAdminEmail(email)) {
    if (!m) {
      const id = run("INSERT INTO members (name, email, role, is_custodian) VALUES (?,?,'admin',1)", name || email, email).lastInsertRowid;
      m = get<Member>("SELECT * FROM members WHERE id = ?", id)!;
    }
    if (list(process.env.ADMIN_EMAILS).includes(email) && m.role !== "admin") {
      run("UPDATE members SET role='admin' WHERE id=?", m.id);
      m.role = "admin";
    }
    if (!m.is_custodian) {
      run("UPDATE members SET is_custodian = 1 WHERE id = ?", m.id);
      m.is_custodian = 1;
    }
  }
  if (!m || !canSignIn(m)) {
    return { error: `บัญชี ${email} ไม่มีสิทธิ์เข้าใช้งาน เข้าสู่ระบบได้เฉพาะผู้ดูแล (Administrator) เท่านั้น` };
  }
  return { member: m };
}

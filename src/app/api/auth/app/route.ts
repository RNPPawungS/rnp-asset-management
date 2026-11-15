import { NextResponse } from "next/server";
import { createSession, sha256b64url, verify, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";
import { canSignIn } from "@/lib/auth";
import { get } from "@/lib/db";
import { baseUrl } from "@/lib/qr";

// Hand-off tokens already traded for a session (single process, tokens live two minutes).
const used = new Map<string, number>();

/** Called inside the Android app with the token from the browser sign-in and the app's own verifier. */
export async function GET(req: Request) {
  const base = await baseUrl();
  const params = new URL(req.url).searchParams;
  const data = await verify<{ hu: number; app: string; n: string; exp: number }>(params.get("t"));
  const verifier = params.get("v") ?? "";
  const now = Date.now() / 1000;
  for (const [n, exp] of used) if (exp < now) used.delete(n);
  if (!data?.hu || !data.app || !data.n || used.has(data.n) || data.app !== (await sha256b64url(verifier))) {
    return NextResponse.redirect(`${base}/login?err=${encodeURIComponent("การเข้าสู่ระบบจากแอปหมดอายุ กรุณาลองใหม่")}`);
  }
  used.set(data.n, data.exp);
  const m = get<{ id: number; email: string; is_custodian: number }>("SELECT id, email, is_custodian FROM members WHERE id = ?", data.hu);
  if (!m || !canSignIn(m)) return NextResponse.redirect(`${base}/login?err=${encodeURIComponent("บัญชีนี้ไม่ได้รับอนุญาตให้เข้าใช้งาน")}`);
  // The app says where to land after sign-in (its start page, /mobile); only same-site paths.
  const next = params.get("next") ?? "/";
  const res = NextResponse.redirect(`${base}${next.startsWith("/") && !next.startsWith("//") ? next : "/"}`);
  res.cookies.set(SESSION_COOKIE, await createSession(m.id), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE, secure: base.startsWith("https"),
  });
  return res;
}

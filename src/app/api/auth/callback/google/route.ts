import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { GOOGLE, googleEnabled, resolveMember } from "@/lib/auth";
import { createSession, randomToken, sign, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";
import { baseUrl } from "@/lib/qr";
import { logActivity } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";

function fail(base: string, msg: string) {
  const res = NextResponse.redirect(`${base}/login?err=${encodeURIComponent(msg)}`);
  res.cookies.delete("oauth_state");
  res.cookies.delete("oauth_next");
  res.cookies.delete("oauth_app");
  return res;
}

/** Hands a signed-in user back to the Android app, which trades this short-lived token for a session. */
async function appHandoff(memberId: number, challenge: string) {
  const t = await sign({ hu: memberId, app: challenge, n: randomToken(), exp: Math.floor(Date.now() / 1000) + 120 });
  const { t: tr, lang } = await getI18n();
  const link = `intent://auth?t=${encodeURIComponent(t)}#Intent;scheme=rnpassets;package=th.co.rnpexpress.assets;end`;
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${tr("กลับไปที่แอป")}</title><style>body{font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;background:#fff7ed}
div{text-align:center;padding:24px}a{display:inline-block;margin-top:16px;padding:12px 24px;border-radius:8px;background:#ea580c;color:#fff;text-decoration:none;font-weight:600}</style></head>
<body><div><p>${tr("เข้าสู่ระบบสำเร็จ")}</p><a href="${link}">${tr("กลับไปที่แอป RNP Assets")}</a></div><script>location.href=${JSON.stringify(link)}</script></body></html>`;
  const res = new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  res.cookies.delete("oauth_state");
  res.cookies.delete("oauth_next");
  res.cookies.delete("oauth_app");
  return res;
}

export async function GET(req: Request) {
  const base = await baseUrl();
  if (!googleEnabled()) return fail(base, "ยังไม่ได้ตั้งค่า Google OAuth");
  const params = new URL(req.url).searchParams;
  const jar = await cookies();
  const state = jar.get("oauth_state")?.value;
  if (params.get("error")) return fail(base, "ยกเลิกการเข้าสู่ระบบ");
  if (!state || state !== params.get("state")) return fail(base, "การเข้าสู่ระบบหมดอายุ กรุณาลองใหม่");

  const tokenRes = await fetch(GOOGLE.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.get("code") ?? "",
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${base}/api/auth/callback/google`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return fail(base, "ไม่สามารถยืนยันตัวตนกับ Google ได้");
  const { access_token } = await tokenRes.json();
  const infoRes = await fetch(GOOGLE.userinfoUrl, { headers: { Authorization: `Bearer ${access_token}` } });
  if (!infoRes.ok) return fail(base, "ไม่สามารถอ่านข้อมูลบัญชี Google ได้");
  const info: { email?: string; email_verified?: boolean; name?: string; hd?: string } = await infoRes.json();
  if (!info.email || !info.email_verified) return fail(base, "บัญชี Google นี้ยังไม่ได้ยืนยันอีเมล");
  if (process.env.GOOGLE_HOSTED_DOMAIN && info.hd !== process.env.GOOGLE_HOSTED_DOMAIN) {
    return fail(base, `กรุณาใช้บัญชี @${process.env.GOOGLE_HOSTED_DOMAIN}`);
  }

  const { member, error } = resolveMember(info.email, info.name ?? "");
  if (!member) return fail(base, error!);
  logActivity({ actorId: member.id, type: "login", message: `เข้าสู่ระบบด้วย Google (${info.email})` });

  const app = jar.get("oauth_app")?.value;
  if (app) return appHandoff(member.id, app);

  const next = jar.get("oauth_next")?.value || "/";
  const res = NextResponse.redirect(`${base}${next}`);
  res.cookies.set(SESSION_COOKIE, await createSession(member.id), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE, secure: base.startsWith("https"),
  });
  res.cookies.delete("oauth_state");
  res.cookies.delete("oauth_next");
  res.cookies.delete("oauth_app");
  return res;
}

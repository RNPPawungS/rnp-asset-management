import { NextResponse } from "next/server";
import { GOOGLE, googleEnabled } from "@/lib/auth";
import { randomToken } from "@/lib/session";
import { baseUrl } from "@/lib/qr";

export async function GET(req: Request) {
  if (!googleEnabled()) return NextResponse.redirect(`${await baseUrl()}/login?err=google_not_configured`);
  const state = randomToken();
  const params = new URL(req.url).searchParams;
  const next = params.get("next") || "/";
  // The Android app signs in through the phone's browser (Google blocks sign-in inside app web views)
  // and passes a code challenge so only the app that started the sign-in can finish it.
  const app = params.get("app");
  const url = new URL(GOOGLE.authUrl);
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${await baseUrl()}/api/auth/callback/google`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
    ...(process.env.GOOGLE_HOSTED_DOMAIN ? { hd: process.env.GOOGLE_HOSTED_DOMAIN } : {}),
  }).toString();
  const res = NextResponse.redirect(url);
  const opts = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 600, secure: url.protocol === "https:" && (await baseUrl()).startsWith("https") };
  res.cookies.set("oauth_state", state, opts);
  res.cookies.set("oauth_next", next.startsWith("/") && !next.startsWith("//") ? next : "/", opts);
  if (app && /^[A-Za-z0-9_-]{43}$/.test(app)) res.cookies.set("oauth_app", app, opts);
  else res.cookies.delete("oauth_app");
  return res;
}

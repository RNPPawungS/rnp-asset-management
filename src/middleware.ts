import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verify } from "@/lib/session";

// /api/app/ is the Android app's API: it signs in with its own bearer token (lib/appauth), not the cookie.
const PUBLIC = ["/login", "/api/auth/", "/api/app/"];

/** The address users see, which differs from req.url when running behind nginx. */
function origin(req: NextRequest) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return host ? `${req.headers.get("x-forwarded-proto") ?? "http"}://${host}` : req.nextUrl.origin;
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const h = new Headers(req.headers);
  h.set("x-pathname", pathname);
  if (!PUBLIC.some((p) => pathname.startsWith(p))) {
    const session = await verify(req.cookies.get(SESSION_COOKIE)?.value);
    if (!session) {
      if (req.method !== "GET") return new NextResponse("Unauthorized", { status: 401 });
      const url = new URL("/login", origin(req));
      url.search = new URLSearchParams({ next: pathname + search }).toString();
      return NextResponse.redirect(url);
    }
  }
  return NextResponse.next({ request: { headers: h } });
}

export const config = { matcher: ["/((?!_next|favicon|icon\\.png).*)"] };

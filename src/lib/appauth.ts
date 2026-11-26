import { NextResponse } from "next/server";
import { get, run } from "./db";
import { canSignIn } from "./auth";
import { randomToken, sign, verify } from "./session";
import { fmtDate, fmtDateTime, fmtMoney, type Member } from "./util";
import { makeT, toLang, type Lang } from "./i18n";
import { OpError } from "./ops";

/**
 * Sign-in for the native Android app, the same way the RNP Packing check app does it:
 * the app never sees Google. A signed-in administrator opens /app on the web, which shows a
 * pairing QR; the app scans it and trades the short-lived pair code for a long-lived app token,
 * sent on every API call as "Authorization: Bearer <token>".
 *
 * Every pairing is a row in app_devices, listed on /app where it can be signed out. A token
 * stops working when its device is signed out, or when its member may no longer sign in
 * (removed from the custodian list, outside the email domain).
 */
export const PAIR_TTL = 10 * 60; // seconds
const APP_TTL = 180 * 24 * 3600;
/** The QR holds a link the app opens; scanning it with the phone's own camera also opens the app. */
export const PAIR_SCHEME = "rnpassets://pair?c=";

// Pair codes already traded for a token (single process; codes live ten minutes).
const used = new Map<string, number>();

export async function pairCode(uid: number) {
  // pu / au, never uid: a pair code or app token must not pass as a web session cookie.
  return sign({ k: "pair", pu: uid, n: randomToken(), exp: Math.floor(Date.now() / 1000) + PAIR_TTL });
}

/** Pair code -> app token for a new device row; throws OpError when the code is no good. */
export async function redeemPairCode(code: string, deviceName: string) {
  const c = code.trim().replace(/^rnpassets:\/\/pair\?c=/, "");
  const data = await verify<{ k: string; pu: number; n: string; exp: number }>(c);
  const now = Date.now() / 1000;
  for (const [n, exp] of used) if (exp < now) used.delete(n);
  if (!data || data.k !== "pair" || !data.pu || used.has(data.n)) {
    throw new OpError("QR หมดอายุหรือถูกใช้ไปแล้ว กรุณาเปิดหน้า \"แอป Android\" บนเว็บแล้วสแกน QR ใหม่");
  }
  const m = get<Member>("SELECT * FROM members WHERE id = ?", data.pu);
  if (!m || !canSignIn(m)) throw new OpError("บัญชีนี้ไม่ได้รับอนุญาตให้เข้าใช้งาน");
  used.set(data.n, data.exp);
  const id = Number(run("INSERT INTO app_devices (member_id, name, last_seen_at) VALUES (?, ?, datetime('now'))", m.id, deviceName.slice(0, 80) || null).lastInsertRowid);
  const token = await sign({ k: "app", au: m.id, d: id, exp: Math.floor(Date.now() / 1000) + APP_TTL });
  return { token, member: m, deviceId: id };
}

export type AppCtx = {
  me: Member;
  deviceId: number;
  lang: Lang;
  t: ReturnType<typeof makeT>;
  fmtDate: (s?: string | null) => string;
  fmtDateTime: (s?: string | null) => string;
  fmtMoney: (n?: number | null) => string;
};

function jsonError(status: number, error: string, code: string) {
  return NextResponse.json({ error, code }, { status });
}

async function appContext(req: Request): Promise<AppCtx | Response> {
  const lang = toLang(req.headers.get("x-lang"));
  const t = makeT(lang);
  const h = req.headers.get("authorization") ?? "";
  const data = h.startsWith("Bearer ") ? await verify<{ k: string; au: number; d: number }>(h.slice(7).trim()) : null;
  const signIn = t("กรุณาเชื่อมต่อแอปใหม่ (สแกน QR จากหน้าเว็บ)");
  if (!data || data.k !== "app") return jsonError(401, signIn, "auth");
  const dev = get<{ member_id: number; revoked_at: string | null; last_seen_at: string | null }>(
    "SELECT member_id, revoked_at, last_seen_at FROM app_devices WHERE id = ?", data.d,
  );
  if (!dev || dev.revoked_at || dev.member_id !== data.au) return jsonError(401, signIn, "auth");
  const me = get<Member>("SELECT * FROM members WHERE id = ?", data.au);
  if (!me || !canSignIn(me)) return jsonError(403, t("บัญชีนี้ไม่ได้รับอนุญาตให้เข้าใช้งาน"), "auth");
  run("UPDATE app_devices SET last_seen_at = datetime('now') WHERE id = ? AND (last_seen_at IS NULL OR last_seen_at < datetime('now','-5 minutes'))", data.d);
  return {
    me, deviceId: data.d, lang, t,
    fmtDate: (s) => fmtDate(s, lang),
    fmtDateTime: (s) => fmtDateTime(s, lang),
    fmtMoney: (n) => fmtMoney(n, lang),
  };
}

/**
 * Wraps an app API handler: checks the bearer token, then returns the handler's value as JSON.
 * A refused change (OpError) answers 400 with the translated reason.
 */
export function appApi<P = Record<string, string>>(fn: (ctx: AppCtx, req: Request, params: P) => unknown | Promise<unknown>) {
  return async (req: Request, route: { params: Promise<P> }) => {
    const ctx = await appContext(req);
    if (ctx instanceof Response) return ctx;
    try {
      const out = await fn(ctx, req, await route.params);
      return out instanceof Response ? out : NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e instanceof OpError) return jsonError(400, ctx.t(e.message), "op");
      throw e;
    }
  };
}

export async function body(req: Request): Promise<Record<string, any>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? b : {};
  } catch {
    return {};
  }
}

export function idOrNull(v: unknown): number | null {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) || n <= 0 ? null : n;
}

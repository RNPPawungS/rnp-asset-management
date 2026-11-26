import { NextResponse } from "next/server";
import { body, redeemPairCode } from "@/lib/appauth";
import { OpError } from "@/lib/ops";
import { makeT, toLang } from "@/lib/i18n";
import { ROLES } from "@/lib/util";

/** Pair code (from the QR on /app) -> app token. The only app call made without a token. */
export async function POST(req: Request) {
  const t = makeT(toLang(req.headers.get("x-lang")));
  const b = await body(req);
  try {
    const { token, member } = await redeemPairCode(String(b.code ?? ""), String(b.device ?? ""));
    return NextResponse.json({ token, name: member.name, email: member.email, role: t(ROLES[member.role] ?? member.role) });
  } catch (e) {
    if (e instanceof OpError) return NextResponse.json({ error: t(e.message), code: "pair" }, { status: 400 });
    throw e;
  }
}

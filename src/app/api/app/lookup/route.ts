import { appApi } from "@/lib/appauth";
import { OpError, lookupCode } from "@/lib/ops";

/** A scanned label (".../qr/<code>") or a typed code -> { id } of the asset, or { search } to list matches. */
export const GET = appApi((_ctx, req) => {
  const raw = (new URL(req.url).searchParams.get("code") ?? "").trim();
  const m = raw.match(/\/qr\/([^/?#]+)/);
  const code = (m ? decodeURIComponent(m[1]) : raw).trim();
  if (!code) throw new OpError("กรุณาพิมพ์รหัส");
  const hit = lookupCode(code);
  if (!hit) throw new OpError(`ไม่พบทรัพย์สินที่มีรหัส "${code}"`);
  return hit;
});

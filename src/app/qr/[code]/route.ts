import { redirect } from "next/navigation";
import { all, get } from "@/lib/db";

/**
 * Opens an asset by its system code (AST-xxxxx), an earlier system code, or its RNP code; anything else becomes a search.
 * `?m=1` (sent by the scanner on the /mobile pages) keeps the user on the mobile pages.
 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code).trim();
  const base = new URL(req.url).searchParams.get("m") === "1" ? "/mobile" : "";
  const hits = all<{ id: number }>(
    "SELECT id FROM assets WHERE upper(code) = upper(?) OR upper(rnp_code) = upper(?) LIMIT 2",
    code, code,
  );
  if (hits.length === 1) redirect(`${base}/assets/${hits[0].id}`);
  // A label printed before the asset's system code was edited.
  const alias = get<{ asset_id: number }>("SELECT asset_id FROM asset_code_aliases WHERE code = ?", code);
  if (alias) redirect(`${base}/assets/${alias.asset_id}`);
  if (all("SELECT 1 FROM assets WHERE code LIKE ? OR rnp_code LIKE ? OR title LIKE ? LIMIT 1", `%${code}%`, `%${code}%`, `%${code}%`).length) {
    redirect(`${base}/assets?q=${encodeURIComponent(code)}`);
  }
  redirect(`${base}/scan?err=${encodeURIComponent(`ไม่พบทรัพย์สินที่มีรหัส "${code}"`)}`);
}

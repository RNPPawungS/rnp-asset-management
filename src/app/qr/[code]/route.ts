import { redirect } from "next/navigation";
import { all } from "@/lib/db";

/** Opens an asset by its system code (AST-xxxxx) or its RNP code; anything else becomes a search. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code).trim();
  const hits = all<{ id: number }>(
    "SELECT id FROM assets WHERE upper(code) = upper(?) OR upper(rnp_code) = upper(?) LIMIT 2",
    code, code,
  );
  if (hits.length === 1) redirect(`/assets/${hits[0].id}`);
  if (all("SELECT 1 FROM assets WHERE code LIKE ? OR rnp_code LIKE ? OR title LIKE ? LIMIT 1", `%${code}%`, `%${code}%`, `%${code}%`).length) {
    redirect(`/assets?q=${encodeURIComponent(code)}`);
  }
  redirect(`/scan?err=${encodeURIComponent(`ไม่พบทรัพย์สินที่มีรหัส "${code}"`)}`);
}

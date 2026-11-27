import { redirect } from "next/navigation";
import { lookupCode } from "@/lib/ops";

/**
 * Opens an asset by its system code (SAM-xxxx), an earlier system code, its RNP code or its serial
 * number (S/N); anything else that matches becomes a search. `?m=1` (sent by the scanner on the
 * /mobile pages) keeps the user on the mobile pages.
 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code).trim();
  const base = new URL(req.url).searchParams.get("m") === "1" ? "/mobile" : "";
  const hit = lookupCode(code);
  if (hit && "id" in hit) redirect(`${base}/assets/${hit.id}`);
  if (hit) redirect(`${base}/assets?q=${encodeURIComponent(hit.search)}`);
  redirect(`${base}/scan?err=${encodeURIComponent(`ไม่พบทรัพย์สินที่มีรหัส "${code}"`)}`);
}

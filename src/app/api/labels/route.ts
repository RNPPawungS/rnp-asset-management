import { all } from "@/lib/db";

// Label data for the label printer, in the organisation's label template (asset_list_v17.csv):
//   Name,Asset ID,RNP Asset No,S/N
const HEADER = ["Name", "Asset ID", "RNP Asset No", "S/N"];

/** Assets moved from Shelf keep their Shelf ID (SAM-xxxx) in the description; it is the Asset ID on their labels. */
const assetId = (a: { code: string; description?: string | null }) =>
  /Shelf ID:\s*([A-Za-z]+-\d+)/i.exec(a.description ?? "")?.[1] ?? a.code;

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const parseIds = (values: unknown[]) =>
  values.flatMap((v) => String(v ?? "").split(",")).map(Number).filter((n) => Number.isInteger(n) && n > 0);

async function csv(ids: number[]) {
  const rows = all<any>(
    `SELECT a.code, a.rnp_code, a.title, a.serial_number, a.description FROM assets a
     ${ids.length ? `WHERE a.id IN (${ids.map(() => "?").join(",")})` : ""} ORDER BY a.id DESC`,
    ...ids,
  );
  // Same order as the asset list (newest first), like the template.
  const body = rows.map((a) => [a.title, assetId(a), a.rnp_code, a.serial_number]);
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  // UTF-8 BOM so Excel and label software read Thai names correctly; LF line ends like the template.
  return new Response("\uFEFF" + [HEADER, ...body].map((r) => r.map(esc).join(",")).join("\n") + "\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="asset_list-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

/** ?ids=1,2,3 (or repeated ids=) exports those assets; no ids exports every asset. */
export async function GET(req: Request) {
  return csv(parseIds(new URL(req.url).searchParams.getAll("ids")));
}

/** The asset list posts the ids of the ticked (or currently shown) rows, which can be too many for a URL. */
export async function POST(req: Request) {
  const form = await req.formData();
  return csv(parseIds(form.getAll("ids")));
}

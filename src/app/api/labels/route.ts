import { all } from "@/lib/db";
import { baseUrl } from "@/lib/qr";

// Label data for label-printer software (BarTender, NiceLabel, Brother P-touch, Excel mail merge...):
// one row per asset with the text printed on the label and the URL its QR code must encode.
const HEADER = ["label_code", "rnp_code", "code", "title", "serial_number", "category", "location", "holder_code", "holder", "qr_url"];

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const parseIds = (values: unknown[]) =>
  values.flatMap((v) => String(v ?? "").split(",")).map(Number).filter((n) => Number.isInteger(n) && n > 0);

async function csv(ids: number[]) {
  const rows = all<any>(
    `SELECT a.code, a.rnp_code, a.title, a.serial_number, c.name cat, l.name loc, h.employee_code holder_code, h.name holder
     FROM assets a LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN locations l ON l.id=a.location_id
     LEFT JOIN members h ON h.id=a.holder_id
     ${ids.length ? `WHERE a.id IN (${ids.map(() => "?").join(",")})` : ""} ORDER BY a.code`,
    ...ids,
  );
  const base = await baseUrl();
  const body = rows.map((a) => [
    a.rnp_code || a.code, a.rnp_code, a.code, a.title, a.serial_number, a.cat, a.loc, a.holder_code, a.holder,
    `${base}/qr/${encodeURIComponent(a.code)}`,
  ]);
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  // UTF-8 BOM so Excel opens Thai text correctly.
  return new Response("﻿" + [HEADER, ...body].map((r) => r.map(esc).join(",")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="asset-labels-${stamp}.csv"`,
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

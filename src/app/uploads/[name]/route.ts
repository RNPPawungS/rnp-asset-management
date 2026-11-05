import fs from "node:fs";
import path from "node:path";
import { UPLOAD_DIR } from "@/lib/db";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
// Images and PDFs open in the browser; anything else downloads.
const INLINE = /^(image\/(jpeg|png|gif|webp)|application\/pdf)$/;

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = path.basename((await params).name);
  const file = path.join(UPLOAD_DIR, name);
  if (!fs.existsSync(file)) return new Response("Not found", { status: 404 });
  const type = TYPES[path.extname(name).toLowerCase()] ?? "application/octet-stream";
  // ?name= gives a downloaded document back its original file name.
  const original = new URL(req.url).searchParams.get("name");
  const disposition = `${INLINE.test(type) ? "inline" : "attachment"}${original ? `; filename*=UTF-8''${encodeURIComponent(path.basename(original))}` : ""}`;
  return new Response(fs.readFileSync(file), {
    headers: { "Content-Type": type, "Content-Disposition": disposition, "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}

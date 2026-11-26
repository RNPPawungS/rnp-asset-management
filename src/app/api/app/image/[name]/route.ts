import fs from "node:fs";
import path from "node:path";
import { appApi } from "@/lib/appauth";
import { UPLOAD_DIR } from "@/lib/db";

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp" };

/** Asset photos for the app (the web's /uploads needs a browser session). */
export const GET = appApi((_ctx, _req, { name }: { name: string }) => {
  const file = path.join(UPLOAD_DIR, path.basename(name));
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
  return new Response(fs.readFileSync(file), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400" } });
});

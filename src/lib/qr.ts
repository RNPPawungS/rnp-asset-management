import QRCode from "qrcode";
import { headers } from "next/headers";

export async function baseUrl() {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

/** QR codes encode a short /qr/<code> URL so any phone camera opens the asset page. */
export async function assetQr(code: string) {
  const url = `${await baseUrl()}/qr/${code}`;
  return { url, svg: await QRCode.toString(url, { type: "svg", margin: 1, width: 160 }) };
}

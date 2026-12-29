import QRCode from "qrcode";
import Link from "next/link";
import { all } from "@/lib/db";
import { baseUrl } from "@/lib/qr";
import { getI18n } from "@/lib/i18n/server";
import { TapeLabels } from "@/components/tape-labels";

/** Labels for the Brother P-touch D450: one page per label, sized to the tape. ?ids=1,2,3 or repeated ids=. */
export default async function BrotherLabels({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const ids = ([] as string[]).concat(sp.ids ?? []).flatMap((x) => x.split(",")).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  // Unlike the A4 QR sheet, no selection means no labels: printing every asset would waste a roll of tape.
  const assets = ids.length
    ? all<any>(`SELECT id, code, rnp_code, title, serial_number FROM assets WHERE id IN (${ids.map(() => "?").join(",")}) ORDER BY code`, ...ids)
    : [];
  if (!assets.length) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <p className="mb-4 text-zinc-600">{t("ยังไม่ได้เลือกทรัพย์สิน กรุณาติ๊กเลือกรายการที่ต้องการพิมพ์ฉลากก่อน")}</p>
        <Link href="/assets" className="btn-primary">{t("ทรัพย์สิน")}</Link>
      </div>
    );
  }
  const base = await baseUrl();
  const labels = assets.map((a) => {
    // Level L keeps the modules as large as possible on a 180 dpi, 15.8 mm high print area.
    const { modules } = QRCode.create(`${base}/qr/${a.code}`, { errorCorrectionLevel: "L" });
    let path = "";
    for (let y = 0; y < modules.size; y++)
      for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
    return { id: a.id as number, title: a.title as string, code: a.code as string, rnp: a.rnp_code as string | null, sn: a.serial_number as string | null, qrSize: modules.size, qrPath: path };
  });
  return <TapeLabels labels={labels} />;
}

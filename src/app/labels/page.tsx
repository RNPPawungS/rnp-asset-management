import QRCode from "qrcode";
import { all } from "@/lib/db";
import { baseUrl } from "@/lib/qr";
import { PrintButton } from "@/components/print-button";
import { getI18n } from "@/lib/i18n/server";


export default async function Labels({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const ids = ([] as string[]).concat(sp.ids ?? []).flatMap((x) => x.split(",")).map(Number).filter(Boolean);
  const assets = ids.length
    ? all<any>(`SELECT * FROM assets WHERE id IN (${ids.map(() => "?").join(",")}) ORDER BY code`, ...ids)
    : all<any>("SELECT * FROM assets ORDER BY code");
  const base = await baseUrl();
  const labels = await Promise.all(
    assets.map(async (a) => ({ ...a, svg: await QRCode.toString(`${base}/qr/${a.code}`, { type: "svg", margin: 0 }) })),
  );
  return (
    <>
      <div className="no-print mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("ป้าย QR")}</h1>
          <p className="text-sm text-zinc-500">{t(ids.length === 0 ? "{n} ป้าย (ทั้งหมด)" : "{n} ป้าย", { n: labels.length })} — {t("ติดบนทรัพย์สินเพื่อสแกนเปิดดูข้อมูล")}</p>
        </div>
        <PrintButton />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 print:grid-cols-3">
        {labels.map((a) => (
          <div key={a.id} className="flex break-inside-avoid items-center gap-3 rounded-lg border-2 border-dashed border-zinc-300 bg-white p-3">
            <div className="w-20 shrink-0" dangerouslySetInnerHTML={{ __html: a.svg }} />
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wide text-zinc-500">RNP Asset</div>
              <div className="truncate text-sm font-semibold">{a.title}</div>
              <div className="font-mono text-xs">{a.rnp_code || a.code}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

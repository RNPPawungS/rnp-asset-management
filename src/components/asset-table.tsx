import Link from "next/link";
import { AssetStatus, Empty, Thumb } from "./ui";
import { getI18n } from "@/lib/i18n/server";

/** Compact asset list used on location, member and custodian pages. */
export async function AssetList({ assets, extra }: { assets: any[]; extra?: (a: any) => React.ReactNode }) {
  const { t } = await getI18n();
  if (assets.length === 0) return <Empty>{t("ยังไม่มีทรัพย์สิน")}</Empty>;
  return (
    <ul className="divide-y divide-zinc-100">
      {assets.map((a) => (
        <li key={a.id} className="flex items-center gap-3 px-5 py-3">
          <Thumb image={a.image} title={a.title} />
          <div className="min-w-0 flex-1">
            <Link href={`/assets/${a.id}`} className="font-medium hover:underline">{a.title}</Link>
            <div className="text-xs text-zinc-500">{a.rnp_code || a.code}{a.custodian && ` · ${a.custodian}`}</div>
          </div>
          <AssetStatus status={a.status} />
          {extra?.(a)}
        </li>
      ))}
    </ul>
  );
}

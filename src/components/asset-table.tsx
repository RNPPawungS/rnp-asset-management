import Link from "next/link";
import { AssetStatus, Empty, Thumb } from "./ui";
import { getI18n } from "@/lib/i18n/server";
import { fieldData, ListTools } from "./list-tools";
import { ASSET_STATUS } from "@/lib/util";

/** Compact asset list used on location, member and custodian pages, paged and filterable by name. */
export async function AssetList({ id, assets, extra }: { id: string; assets: any[]; extra?: (a: any) => React.ReactNode }) {
  const { t } = await getI18n();
  if (assets.length === 0) return <Empty>{t("ยังไม่มีทรัพย์สิน")}</Empty>;
  return (
    <ListTools id={id} fields={[t("ชื่อทรัพย์สิน"), t("รหัส RNP"), t("ผู้ดูแล"), t("สถานะ")]}>
    <ul className="divide-y divide-zinc-100">
      {assets.map((a) => (
        <li key={a.id} className="flex items-center gap-3 px-5 py-3" {...fieldData([a.title, a.rnp_code || a.code, a.custodian, t(ASSET_STATUS[a.status]?.label ?? a.status)])}>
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
    </ListTools>
  );
}

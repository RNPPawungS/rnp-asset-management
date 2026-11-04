import { notFound } from "next/navigation";
import { all, get } from "@/lib/db";
import { AssetForm } from "@/components/asset-form";
import { Flash, PageHeader } from "@/components/ui";
import { updateAsset } from "../../../actions";
import { getI18n } from "@/lib/i18n/server";

export default async function EditAsset({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { t } = await getI18n();
  const asset = get<any>("SELECT * FROM assets WHERE id=?", Number(id));
  if (!asset) notFound();
  const tagIds = all<{ tag_id: number }>("SELECT tag_id FROM asset_tags WHERE asset_id=?", asset.id).map((t) => t.tag_id);
  return (
    <>
      <PageHeader title={t("แก้ไข: {title}", { title: asset.title })} subtitle={asset.code} />
      <Flash sp={sp} />
      <AssetForm action={updateAsset} asset={asset} tagIds={tagIds} />
    </>
  );
}

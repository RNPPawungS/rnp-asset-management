import { AssetForm } from "@/components/asset-form";
import { Flash, PageHeader } from "@/components/ui";
import { createAsset } from "../../actions";
import { getI18n } from "@/lib/i18n/server";

export default async function NewAsset({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t("เพิ่มทรัพย์สิน")} subtitle={t("ระบบจะออกรหัสทรัพย์สินและ QR ให้อัตโนมัติ")} />
      <Flash sp={sp} />
      <AssetForm action={createAsset} />
    </>
  );
}

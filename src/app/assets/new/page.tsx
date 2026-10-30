import { AssetForm } from "@/components/asset-form";
import { Flash, PageHeader } from "@/components/ui";
import { createAsset } from "../../actions";

export default async function NewAsset({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="เพิ่มทรัพย์สิน" subtitle="ระบบจะออกรหัสทรัพย์สินและ QR ให้อัตโนมัติ" />
      <Flash sp={sp} />
      <AssetForm action={createAsset} />
    </>
  );
}

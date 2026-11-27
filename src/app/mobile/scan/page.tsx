import { all } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";
import { Flash } from "@/components/ui";
import { Scanner } from "@/components/scanner";
import { MTitle } from "@/components/mobile-ui";

export default async function MobileScan({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  return (
    <>
      <MTitle title={t("สแกน QR")} sub={t("ส่องกล้องไปที่ป้าย QR บนทรัพย์สิน หรือพิมพ์รหัส")} />
      <Flash sp={sp} />
      <Scanner mobile codes={all("SELECT id, code, rnp_code, serial_number, title FROM assets ORDER BY code")} />
    </>
  );
}

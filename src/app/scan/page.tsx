import { all } from "@/lib/db";
import { Flash, PageHeader } from "@/components/ui";
import { Scanner } from "@/components/scanner";
import { getI18n } from "@/lib/i18n/server";


export default async function Scan({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t("สแกน QR")} subtitle={t("สแกนป้าย QR บนทรัพย์สินเพื่อเปิดดูข้อมูล หรือพิมพ์รหัสทรัพย์สิน RNP / รหัสในระบบ / S/N")} />
      <Flash sp={sp} />
      <Scanner codes={all("SELECT id, code, rnp_code, serial_number, title FROM assets ORDER BY code")} />
    </>
  );
}

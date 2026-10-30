import { all } from "@/lib/db";
import { Flash, PageHeader } from "@/components/ui";
import { Scanner } from "@/components/scanner";

export default async function Scan({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="สแกน QR" subtitle="สแกนป้าย QR บนทรัพย์สินเพื่อเปิดดูข้อมูล หรือพิมพ์รหัสทรัพย์สิน RNP / รหัสในระบบ" />
      <Flash sp={sp} />
      <Scanner codes={all("SELECT id, code, rnp_code, title FROM assets ORDER BY code")} />
    </>
  );
}

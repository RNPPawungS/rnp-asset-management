import { Flash, PageHeader } from "@/components/ui";
import { ServiceForm } from "@/components/service-ui";
import { saveService } from "../../actions";
import { getI18n } from "@/lib/i18n/server";

export default async function NewService({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t("เพิ่มค่าบริการ")} />
      <Flash sp={sp} />
      <ServiceForm action={saveService} />
    </>
  );
}

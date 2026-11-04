"use client";
import { useI18n } from "./i18n-client";
export function PrintButton() {
  const { t } = useI18n();
  return <button className="btn-primary" onClick={() => window.print()}>🖨️ {t("พิมพ์")}</button>;
}

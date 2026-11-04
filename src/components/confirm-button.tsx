"use client";
import { useI18n } from "./i18n-client";
export function ConfirmButton({ children, message, className = "btn-danger" }: { children: React.ReactNode; message?: string; className?: string }) {
  const { t } = useI18n();
  return <button className={className} onClick={(e) => { if (!confirm(message ?? t("ยืนยันการลบ?"))) e.preventDefault(); }}>{children}</button>;
}

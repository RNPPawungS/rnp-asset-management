"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "./i18n-client";

const ITEMS = [
  { href: "/mobile", label: "หน้าหลัก", icon: "🏠" },
  { href: "/mobile/assets", label: "ทรัพย์สิน", icon: "📦" },
  { href: "/mobile/scan", label: "สแกน", icon: "📷", main: true },
  { href: "/mobile/bookings", label: "การจอง", icon: "📅" },
  { href: "/mobile/more", label: "เพิ่มเติม", icon: "☰" },
];

/** Bottom tab bar of the phone pages: big thumb-sized targets, with the scanner raised in the middle. */
export function MobileNav() {
  const path = usePathname();
  const { t } = useI18n();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {ITEMS.map((i) => {
          const active = i.href === "/mobile" ? path === "/mobile" : path.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active ? "text-orange-700" : "text-zinc-500"}`}
              >
                {i.main ? (
                  <span className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-orange-600 text-2xl text-white shadow-lg ring-4 ring-white">{i.icon}</span>
                ) : (
                  <span className={`flex h-8 w-12 items-center justify-center rounded-full text-xl ${active ? "bg-orange-50" : ""}`}>{i.icon}</span>
                )}
                {t(i.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

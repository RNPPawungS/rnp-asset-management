"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LangSwitch, useI18n } from "./i18n-client";
import logo from "@/assets/rnp-logo.png";

type Item = { href: string; label: string; icon: string };

const groups: { title?: string; items: Item[] }[] = [
  {
    items: [
      { href: "/", label: "แดชบอร์ด", icon: "📊" },
      { href: "/assets", label: "ทรัพย์สิน", icon: "📦" },
      { href: "/services", label: "ค่าบริการ", icon: "🧾" },
      { href: "/bookings", label: "การจอง / ยืม-คืน", icon: "📅" },
      { href: "/scan", label: "สแกน QR", icon: "📷" },
      { href: "/app", label: "แอป Android", icon: "📱" },
    ],
  },
  {
    title: "ข้อมูลหลัก",
    items: [
      { href: "/members", label: "ผู้ถือครอง@@plural", icon: "👥" },
      { href: "/custodians", label: "รายชื่อผู้ดูแล", icon: "🛡️" },
      { href: "/departments", label: "แผนก@@plural", icon: "🏢" },
      { href: "/categories", label: "หมวดหมู่@@plural", icon: "🗂️" },
      { href: "/tags", label: "แท็ก", icon: "🏷️" },
      { href: "/locations", label: "สถานที่@@plural", icon: "📍" },
    ],
  },
];

export function Nav({ userSwitcher }: { userSwitcher: React.ReactNode }) {
  const path = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const links = (
    <nav className="space-y-4">
      {groups.map((g, gi) => (
        <div key={gi} className="space-y-0.5">
          {g.title && <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-zinc-400">{t(g.title)}</div>}
          {g.items.map((i) => {
            const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
            return (
              <Link
                key={i.href}
                href={i.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${
                  active ? "bg-orange-50 font-medium text-orange-700" : "text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                <span>{i.icon}</span>
                {t(i.label)}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
  return (
    <>
      <header className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3 lg:hidden">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <img src={logo.src} alt="RNP Express" className="h-7 w-auto" />
          <span className="text-sm text-zinc-600">Assets</span>
        </Link>
        <div className="flex items-center gap-2">
          <LangSwitch />
          <Link href="/mobile" className="btn-secondary btn-sm" title={t("เวอร์ชันมือถือ")}>📱 {t("เวอร์ชันมือถือ")}</Link>
          <button className="btn-secondary btn-sm" onClick={() => setOpen(!open)} aria-label={t("เมนู")}>☰</button>
        </div>
      </header>
      {open && <div className="no-print border-b border-zinc-200 bg-white p-3 lg:hidden">{links}<div className="mt-3">{userSwitcher}</div></div>}
      <aside className="no-print fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-zinc-200 bg-white p-4 lg:flex">
        <Link href="/" className="mb-6 block px-2">
          <img src={logo.src} alt="RNP Express" className="h-12 w-auto" />
          <div className="mt-1.5 text-xs font-medium uppercase tracking-wide text-zinc-500">Asset Management</div>
        </Link>
        {links}
        <div className="mt-auto border-t border-zinc-100 pt-4">
          <div className="mb-3 flex items-center justify-between px-1 text-xs text-zinc-500">
            <span>🌐 {t("ภาษา")}</span>
            <LangSwitch />
          </div>
          {userSwitcher}
        </div>
      </aside>
    </>
  );
}

export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

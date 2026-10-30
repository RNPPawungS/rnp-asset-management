"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Item = { href: string; label: string; icon: string };

const groups: { title?: string; items: Item[] }[] = [
  {
    items: [
      { href: "/", label: "แดชบอร์ด", icon: "📊" },
      { href: "/assets", label: "ทรัพย์สิน", icon: "📦" },
      { href: "/bookings", label: "การจอง / ยืม-คืน", icon: "📅" },
      { href: "/scan", label: "สแกน QR", icon: "📷" },
    ],
  },
  {
    title: "ข้อมูลหลัก",
    items: [
      { href: "/members", label: "ผู้ถือครอง", icon: "👥" },
      { href: "/custodians", label: "รายชื่อผู้ดูแล", icon: "🛡️" },
      { href: "/categories", label: "หมวดหมู่", icon: "🗂️" },
      { href: "/tags", label: "แท็ก", icon: "🏷️" },
      { href: "/locations", label: "สถานที่", icon: "📍" },
    ],
  },
];

export function Nav({ userSwitcher }: { userSwitcher: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = (
    <nav className="space-y-4">
      {groups.map((g, gi) => (
        <div key={gi} className="space-y-0.5">
          {g.title && <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-zinc-400">{g.title}</div>}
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
                {i.label}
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
        <Link href="/" className="font-semibold">🗂️ RNP Assets</Link>
        <button className="btn-secondary btn-sm" onClick={() => setOpen(!open)} aria-label="เมนู">☰</button>
      </header>
      {open && <div className="no-print border-b border-zinc-200 bg-white p-3 lg:hidden">{links}<div className="mt-3">{userSwitcher}</div></div>}
      <aside className="no-print fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-zinc-200 bg-white p-4 lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 px-2 text-lg font-semibold text-zinc-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white">R</span>
          RNP Assets
        </Link>
        {links}
        <div className="mt-auto border-t border-zinc-100 pt-4">{userSwitcher}</div>
      </aside>
    </>
  );
}

export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

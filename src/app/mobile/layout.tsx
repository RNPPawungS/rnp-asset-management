import type { Viewport } from "next";
import Link from "next/link";
import { currentUser } from "@/lib/util";
import { LangSwitch } from "@/components/i18n-client";
import { MobileNav } from "@/components/mobile-nav";
import logo from "@/assets/rnp-logo.png";

// Phone pages are portrait-first: no zooming out to a desktop width, and room for Android's gesture bar.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ea580c",
};

export default async function MobileLayout({ children }: { children: React.ReactNode }) {
  await currentUser(); // signed-in administrators only, same as the full site
  return (
    <div className="min-h-dvh bg-zinc-100">
      <header
        className="sticky top-0 z-20 border-b border-zinc-200 bg-white"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
          <Link href="/mobile" className="flex items-center gap-2">
            <img src={logo.src} alt="RNP Express" className="h-7 w-auto" />
            <span className="text-sm font-medium text-zinc-600">Assets</span>
          </Link>
          <LangSwitch />
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 pb-28 pt-4" style={{ paddingBottom: "calc(7rem + env(safe-area-inset-bottom))" }}>
        {children}
      </main>
      <MobileNav />
    </div>
  );
}

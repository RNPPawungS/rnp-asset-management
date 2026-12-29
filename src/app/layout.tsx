import "./globals.css";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { currentUser, ROLES } from "@/lib/util";
import { Nav } from "@/components/nav";
import { I18nProvider } from "@/components/i18n-client";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: "RNP Asset Management", description: t("ระบบจัดการทรัพย์สินภายในองค์กร") };
}
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") || "/";
  // Login (also the app's phone-browser sign-in), printable documents and the phone pages under /mobile (which bring their own layout) render without the sidebar.
  const bare = path.startsWith("/login") || path === "/app/login" || path === "/labels/brother" || path === "/mobile" || path.startsWith("/mobile/") || /^\/members\/\d+\/acknowledgement/.test(path);
  const { lang, t } = await getI18n();
  let sidebar: React.ReactNode = null;
  if (!bare) {
    const me = await currentUser();
    sidebar = (
      <Nav
        userSwitcher={
          <div className="flex items-center gap-3 px-1">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-100 font-semibold text-orange-700">{me.name.slice(0, 1)}</span>
            <div className="min-w-0 flex-1">
              <Link href={`/members/${me.id}`} className="block truncate text-sm font-medium hover:underline">{me.name}</Link>
              <div className="truncate text-xs text-zinc-500">{t(ROLES[me.role])} · {me.email}</div>
            </div>
            <form action="/api/auth/logout" method="post">
              <button className="btn-secondary btn-sm" title={t("ออกจากระบบ")}>{t("ออก")}</button>
            </form>
          </div>
        }
      />
    );
  }
  return (
    <html lang={lang}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen bg-zinc-50 text-zinc-900 antialiased">
        <I18nProvider lang={lang}>
          {bare ? children : (
            <>
              {sidebar}
              <main className="min-w-0 lg:pl-60">
                <div className="w-full min-w-0 p-4 sm:p-6 lg:p-8 2xl:px-10">{children}</div>
              </main>
            </>
          )}
        </I18nProvider>
      </body>
    </html>
  );
}

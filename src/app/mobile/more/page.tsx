import Link from "next/link";
import { currentUser, ROLES } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { LangSwitch } from "@/components/i18n-client";
import { MSection, MTitle } from "@/components/mobile-ui";

const FULL: [string, string, string][] = [
  ["/assets/new", "➕", "เพิ่มทรัพย์สิน"],
  ["/bookings/new", "📅", "สร้างการจอง"],
  ["/services", "🧾", "ค่าบริการ"],
  ["/members", "👥", "ผู้ถือครอง@@plural"],
  ["/locations", "📍", "สถานที่@@plural"],
  ["/app", "📱", "แอป Android"],
  ["/", "🖥️", "เปิดเวอร์ชันเต็ม"],
];

export default async function MobileMore() {
  const me = await currentUser();
  const { t } = await getI18n();
  return (
    <>
      <MTitle title={t("เพิ่มเติม")} />
      <section className="card mb-4 flex items-center gap-3 p-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-orange-100 text-lg font-semibold text-orange-700">{me.name.slice(0, 1)}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{me.name}</div>
          <div className="truncate text-xs text-zinc-500">{t(ROLES[me.role])} · {me.email}</div>
        </div>
      </section>
      <MSection>
        <div className="flex items-center justify-between">
          <span className="text-sm">🌐 {t("ภาษา")}</span>
          <LangSwitch />
        </div>
      </MSection>
      <MSection title={t("เวอร์ชันเต็ม")} flush>
        <ul className="divide-y divide-zinc-100">
          {FULL.map(([href, icon, label]) => (
            <li key={href}>
              <Link href={href} className="flex min-h-14 items-center gap-3 px-4 active:bg-orange-50">
                <span className="text-lg">{icon}</span><span className="flex-1">{t(label)}</span><span className="text-zinc-300">›</span>
              </Link>
            </li>
          ))}
        </ul>
      </MSection>
      <form action="/api/auth/logout" method="post">
        <button className="btn-danger w-full py-3 text-base">{t("ออกจากระบบ")}</button>
      </form>
    </>
  );
}

import { currentUser } from "@/lib/util";
import { PAIR_SCHEME, pairCode } from "@/lib/appauth";
import { getI18n } from "@/lib/i18n/server";
import { OpenApp } from "@/components/pair-countdown";
import logo from "@/assets/rnp-logo.png";

export const dynamic = "force-dynamic";

/**
 * Sign-in from the phone itself: the app opens this page in the phone's browser, the user signs
 * in with Google as usual, and the page hands a pair code back to the app via rnpassets://pair.
 */
export default async function AppLogin() {
  const me = await currentUser();
  const { t } = await getI18n();
  const link = PAIR_SCHEME + (await pairCode(me.id));
  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-100 p-4">
      <div className="card w-full max-w-sm space-y-4 p-6 text-center">
        <img src={logo.src} alt="RNP Express" className="mx-auto h-10 w-auto" />
        <p className="text-sm text-zinc-600">{t("เข้าสู่ระบบเป็น {name} แล้ว กดปุ่มด้านล่างเพื่อกลับไปที่แอป", { name: me.email || me.name })}</p>
        <OpenApp href={link} label={t("เปิดแอป RNP Assets")} />
      </div>
    </div>
  );
}

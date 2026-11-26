import QRCode from "qrcode";
import { all } from "@/lib/db";
import { currentUser } from "@/lib/util";
import { baseUrl } from "@/lib/qr";
import { PAIR_SCHEME, PAIR_TTL, pairCode } from "@/lib/appauth";
import { getI18n } from "@/lib/i18n/server";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { PairCountdown } from "@/components/pair-countdown";
import { revokeAppDevice } from "../actions";

export const dynamic = "force-dynamic";

/** แอป Android: install the app, pair a phone with a QR, and see / sign out paired phones. */
export default async function AppPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = await currentUser();
  const { t, fmtDateTime } = await getI18n();
  const base = await baseUrl();
  const link = PAIR_SCHEME + (await pairCode(me.id));
  const pairQr = await QRCode.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  const apk = `${base}/rnp-assets.apk`;
  const apkQr = await QRCode.toString(apk, { type: "svg", margin: 1 });
  const devices = all<any>(
    `SELECT d.*, m.name member FROM app_devices d JOIN members m ON m.id = d.member_id
     ORDER BY d.revoked_at IS NOT NULL, COALESCE(d.last_seen_at, d.created_at) DESC LIMIT 100`,
  );

  return (
    <>
      <PageHeader title={t("แอป Android")} subtitle={t("ติดตั้งแอป RNP Assets บนมือถือ แล้วเชื่อมต่อกับบัญชีของคุณด้วยการสแกน QR")} />
      <Flash sp={sp} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5 text-center">
          <h2 className="mb-1 font-semibold">1. {t("ติดตั้งแอป")}</h2>
          <p className="text-sm text-zinc-600">{t("สแกน QR นี้ด้วยกล้องมือถือ หรือเปิดลิงก์ในมือถือ")}</p>
          <div className="mx-auto my-3 w-44" dangerouslySetInnerHTML={{ __html: apkQr }} />
          <p className="break-all font-mono text-xs text-zinc-500">{apk}</p>
          <a href="/rnp-assets.apk" className="btn-secondary mt-3">⬇️ {t("ดาวน์โหลด rnp-assets.apk")}</a>
          <p className="mt-3 text-xs text-zinc-500">{t("ตอนติดตั้งให้อนุญาต \"ติดตั้งแอปที่ไม่รู้จัก\" ให้กับเบราว์เซอร์หรือตัวจัดการไฟล์")}</p>
        </section>
        <section className="card p-5 text-center">
          <h2 className="mb-1 font-semibold">2. {t("เชื่อมต่อแอป")}</h2>
          <p className="text-sm text-zinc-600">
            {t("เปิดแอป RNP Assets กด \"สแกน QR เพื่อเชื่อมต่อ\" แล้วส่องที่ QR นี้ แอปจะเข้าสู่ระบบเป็น {name}", { name: me.email || me.name })}
          </p>
          <div className="mx-auto my-3 w-52" dangerouslySetInnerHTML={{ __html: pairQr }} />
          <p className="text-xs text-zinc-500">
            {t("QR ใช้ได้ครั้งเดียว ภายใน")} <PairCountdown seconds={PAIR_TTL} /> {t("นาที")} · <a href="/app" className="text-orange-700 underline">{t("สร้าง QR ใหม่")}</a>
          </p>
          <p className="mt-2 text-xs text-zinc-500">{t("ถ้าจะใช้แอปบนมือถือเครื่องเดียวกับที่เปิดหน้านี้ ให้กด \"เข้าสู่ระบบผ่านเบราว์เซอร์\" ในแอปแทน")}</p>
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <div className="border-b border-zinc-100 px-4 py-3">
          <h2 className="font-semibold">{t("มือถือที่เชื่อมต่อแล้ว")}</h2>
          <p className="text-xs text-zinc-500">{t("กด \"ยกเลิกการเชื่อมต่อ\" เมื่อมือถือหายหรือเลิกใช้ แอปในเครื่องนั้นจะออกจากระบบทันที")}</p>
        </div>
        {devices.length === 0 ? <Empty>{t("ยังไม่มีมือถือที่เชื่อมต่อ")}</Empty> : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-zinc-100">
              <thead className="bg-zinc-50">
                <tr><th className="th">{t("เครื่อง")}</th><th className="th">{t("บัญชี")}</th><th className="th">{t("เชื่อมต่อเมื่อ")}</th><th className="th">{t("ใช้งานล่าสุด")}</th><th className="th"></th></tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {devices.map((d) => (
                  <tr key={d.id} className={d.revoked_at ? "text-zinc-400" : ""}>
                    <td className="td">📱 {d.name || "-"}</td>
                    <td className="td">{d.member}</td>
                    <td className="td whitespace-nowrap">{fmtDateTime(d.created_at)}</td>
                    <td className="td whitespace-nowrap">{fmtDateTime(d.last_seen_at)}</td>
                    <td className="td text-right">
                      {d.revoked_at ? <span className="text-xs">{t("ยกเลิกแล้ว")} {fmtDateTime(d.revoked_at)}</span> : (
                        <form action={revokeAppDevice}>
                          <input type="hidden" name="id" value={d.id} />
                          <ConfirmButton className="btn-secondary btn-sm" message={t("ยกเลิกการเชื่อมต่อมือถือเครื่องนี้?")}>{t("ยกเลิกการเชื่อมต่อ")}</ConfirmButton>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

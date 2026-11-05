import { all } from "@/lib/db";
import { canSignIn, devLoginEnabled, googleEnabled } from "@/lib/auth";
import { devLogin } from "../actions";
import { getI18n } from "@/lib/i18n/server";
import { LangSwitch } from "@/components/i18n-client";

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t } = await getI18n();
  const next = sp.next || "/";
  const err = sp.err === "google_not_configured" ? t("ยังไม่ได้ตั้งค่า Google OAuth (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)") : sp.err && t(sp.err);
  const members = devLoginEnabled() ? all<any>("SELECT * FROM members ORDER BY name").filter(canSignIn) : [];
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-orange-50 to-zinc-100 p-4">
      <div className="card relative w-full max-w-sm p-8">
        <LangSwitch className="absolute right-4 top-4" />
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-orange-600 text-xl font-semibold text-white">R</span>
          <h1 className="text-xl font-semibold">RNP Asset Management</h1>
          <p className="mt-1 text-sm text-zinc-500">{t("เข้าสู่ระบบด้วยบัญชี Google ขององค์กร")}</p>
        </div>
        {err && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{err}</div>}
        {sp.ok && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t(sp.ok)}</div>}
        {googleEnabled() ? (
          <a href={`/api/auth/google?next=${encodeURIComponent(next)}`} className="btn-secondary w-full py-2.5">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            {t("เข้าสู่ระบบด้วย Google")}
          </a>
        ) : (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("ยังไม่ได้ตั้งค่า Google OAuth ดูวิธีตั้งค่าใน README")}</p>
        )}
        {members.length > 0 && (
          <form action={devLogin} className="mt-6 space-y-2 border-t border-zinc-100 pt-5">
            <div className="text-xs text-zinc-500">{t("โหมดทดสอบ: เข้าสู่ระบบในนามผู้ใช้")}</div>
            <input type="hidden" name="next" value={next} />
            <select name="uid" className="input">
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.email})</option>)}
            </select>
            <button className="btn-secondary w-full">{t("เข้าสู่ระบบ (ทดสอบ)")}</button>
          </form>
        )}
      </div>
    </div>
  );
}

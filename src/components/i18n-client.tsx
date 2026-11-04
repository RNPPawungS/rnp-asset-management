"use client";
import { createContext, useContext, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LANG_COOKIE, LANGS, makeT, type Lang, type T } from "@/lib/i18n";

const Ctx = createContext<{ lang: Lang; t: T }>({ lang: "th", t: makeT("th") });

export function I18nProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const value = useMemo(() => ({ lang, t: makeT(lang) }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);

/** TH | EN toggle. The choice is kept in a cookie for a year, so it sticks on this device after sign-out too. */
export function LangSwitch({ className = "" }: { className?: string }) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  function choose(l: Lang) {
    if (l === lang) return;
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
    start(() => router.refresh());
  }
  return (
    <div
      role="group"
      aria-label={t("ภาษา")}
      title={t("ภาษา")}
      className={`inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs ${pending ? "opacity-60" : ""} ${className}`}
    >
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => choose(l.code)}
          aria-pressed={lang === l.code}
          title={l.label}
          className={`rounded-md px-2 py-1 font-medium transition ${
            lang === l.code ? "bg-white text-orange-700 shadow-sm" : "text-zinc-500 hover:text-zinc-800"
          }`}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}

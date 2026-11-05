import { cookies } from "next/headers";
import { fmtCost, fmtDate, fmtDateTime, fmtMoney } from "@/lib/util";
import { LANG_COOKIE, makeT, toLang, type Lang } from "./index";

export async function getLang(): Promise<Lang> {
  return toLang((await cookies()).get(LANG_COOKIE)?.value);
}

/** The signed-in user's language (from the `lang` cookie), with a translator and formatters bound to it. */
export async function getI18n() {
  const lang = await getLang();
  return {
    lang,
    t: makeT(lang),
    fmtDate: (s?: string | null) => fmtDate(s, lang),
    fmtDateTime: (s?: string | null) => fmtDateTime(s, lang),
    fmtMoney: (n?: number | null) => fmtMoney(n, lang),
    fmtCost: (n?: number | null) => fmtCost(n, lang),
  };
}

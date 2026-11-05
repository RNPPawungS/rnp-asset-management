// Interface language. Thai is the source language: every UI string is written in Thai and passed
// through t(), and en.ts maps each Thai string to its English version. A string missing from en.ts
// simply stays in Thai, so nothing breaks when new text is added before it is translated.
import { EN } from "./en";

export type Lang = "th" | "en";
export type Vars = Record<string, string | number | null | undefined>;
export type T = (s: string, vars?: Vars) => string;

export const LANG_COOKIE = "lang";
export const DEFAULT_LANG: Lang = "th";
export const LANGS: { code: Lang; short: string; label: string }[] = [
  { code: "th", short: "TH", label: "ไทย" },
  { code: "en", short: "EN", label: "English" },
];

export function toLang(v?: string | null): Lang {
  return v === "en" || v === "th" ? v : DEFAULT_LANG;
}

function fill(s: string, vars?: Vars) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? "") : m));
}

// Templates ("ลบ {name} แล้ว") also translate finished sentences, such as messages that reach a page
// through ?err= / ?ok= or activity history saved in the database, by matching the Thai pattern.
type Template = { key: string; names: string[]; re: RegExp };
let templates: Template[] | null = null;
function getTemplates() {
  if (templates) return templates;
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  templates = Object.keys(EN)
    .filter((k) => /\{\w+\}/.test(k))
    .map((key) => {
      const names: string[] = [];
      const parts = key.split(/\{(\w+)\}/);
      let src = "";
      parts.forEach((p, i) => {
        if (i % 2 === 0) src += esc(p);
        else {
          names.push(p);
          // {n}, {n2}… are counts; anything else is free text.
          src += /^n\d*$/.test(p) ? "(\\d[\\d,]*)" : "(.+?)";
        }
      });
      return { key, names, re: new RegExp(`^${src}$`, "s") };
    })
    // Most specific (longest fixed text) first.
    .sort((a, b) => b.key.replace(/\{\w+\}/g, "").length - a.key.replace(/\{\w+\}/g, "").length);
  return templates;
}

function matchTemplate(s: string, depth: number): string | null {
  if (depth > 3 || !/[฀-๿]/.test(s)) return null;
  for (const tp of getTemplates()) {
    const m = tp.re.exec(s);
    if (!m) continue;
    const vars: Vars = {};
    tp.names.forEach((n, i) => (vars[n] = toEnglish(m[i + 1], depth + 1)));
    return fill(EN[tp.key], vars);
  }
  return null;
}

function toEnglish(s: string, depth = 0): string {
  const hit = EN[s];
  if (hit !== undefined) return hit;
  return matchTemplate(s, depth) ?? s;
}

/** Thai text that needs a different English word in one place carries a context, "หมวดหมู่@@plural". */
const CTX = "@@";
function thai(s: string) {
  const i = s.indexOf(CTX);
  return i > 0 && s in EN ? s.slice(0, i) : s;
}

/** Translate a Thai UI string into `lang`, filling {placeholders} from `vars`. */
export function translate(lang: Lang, s: string, vars?: Vars): string {
  if (lang === "th" || !s) return fill(thai(s), vars);
  const hit = EN[s];
  if (hit !== undefined) return fill(hit, vars);
  // A finished sentence (no vars) may still match a template.
  return vars ? fill(thai(s), vars) : toEnglish(s);
}

export function makeT(lang: Lang): T {
  return (s, vars) => translate(lang, s, vars);
}

/** Locale for dates and money: both languages use the Gregorian (ค.ศ.) calendar; Thai would default to the Buddhist era, so it is forced with -u-ca-gregory. */
export const LOCALE: Record<Lang, string> = { th: "th-TH-u-ca-gregory", en: "en-GB" };

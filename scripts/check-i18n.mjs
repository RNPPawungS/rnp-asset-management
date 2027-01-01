// Checks that every Thai UI string has an English translation.
//   node scripts/check-i18n.mjs
// 1. every t("…") literal in src/ must be a key in src/lib/i18n/en.ts
// 2. every Thai message in actions / API routes (shown later through ?err= / ?ok= or the activity
//    history) must translate, either exactly or through a {placeholder} template.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const require = createRequire(import.meta.url);

// Load the i18n module by transpiling it on the fly (no build step needed).
function load(file, cache = {}) {
  if (cache[file]) return cache[file].exports;
  const src = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} };
  cache[file] = mod;
  new Function("exports", "require", "module", src)(mod.exports, (p) => (p.startsWith(".") ? load(path.resolve(path.dirname(file), p + ".ts"), cache) : require(p)), mod);
  return mod.exports;
}
const { EN } = load(path.join(root, "src/lib/i18n/en.ts"));
const { translate } = load(path.join(root, "src/lib/i18n/index.ts"));

const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(f.name) && !p.includes(`${path.sep}i18n${path.sep}`)) files.push(p);
  }
})(path.join(root, "src"));

const thai = /[฀-๿]/;
let missing = 0;
const report = (file, s, why) => { missing++; console.log(`${path.relative(root, file)}: ${why}: ${s}`); };

for (const file of files) {
  const src = fs.readFileSync(file, "utf8");
  // 1. t("…") / tr("…") literals
  for (const m of src.matchAll(/\btr?\(\s*"((?:[^"\\]|\\.)*)"/g)) {
    const key = JSON.parse(`"${m[1]}"`);
    if (thai.test(key) && !(key in EN)) report(file, key, "no English for t()");
  }
  // 2. Thai labels in constant tables, which pages pass through t()
  for (const m of src.matchAll(/label: "((?:[^"\\]|\\.)*)"|\["\w+", "((?:[^"\\]|\\.)*)"\]/g)) {
    const key = JSON.parse(`"${m[1] ?? m[2]}"`);
    if (thai.test(key) && !(key in EN)) report(file, key, "no English for label");
  }
}

// 3. Messages built at run time: fill each template literal with sample values and translate it.
// (api/export only holds sample CSV data, which is not UI text.)
const msgFiles = files.filter((f) => /actions\.ts$|[\\/]api[\\/]auth|qr[\\/]\[code\]|lib[\\/]auth\.ts$/.test(f));
for (const file of msgFiles) {
  const src = fs.readFileSync(file, "utf8");
  for (const m of src.matchAll(/(["`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
    let s = m[2];
    if (!thai.test(s) || s.includes("SELECT")) continue;
    if (m[1] === "`") s = s.replace(/\$\{[^}]*\}/g, (x) => (/\b(n|held|borrowed|length|seen\w*\.get)\b/.test(x) ? "3" : "X"));
    else try { s = JSON.parse(`"${s}"`); } catch { continue; }
    // Pieces glued onto a message (e.g. ` (ข้าม …)`) are covered by the full-sentence template.
    if (/^ \(ข้าม/.test(s) || /^\$\{label\}/.test(m[2]) || /^ลบ\$\{what\}/.test(m[2]) || s === "X 3 รายการ") continue;
    const en = translate("en", s);
    if (thai.test(en)) report(file, s, "message stays Thai");
  }
}

console.log(missing ? `\n${missing} untranslated string(s)` : "All Thai UI strings have English translations.");
process.exit(missing ? 1 : 0);

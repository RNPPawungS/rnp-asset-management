import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { seed } from "./seed";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
/** The only account kept in the custodian list (ผู้ดูแล / administrator) by the v2 data change. */
export const CUSTODIAN_EMAIL = "it@rnpexpress.co.th";

declare global {
  // eslint-disable-next-line no-var
  var __db: Database.Database | undefined;
}

function open() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  // Wait for another process (the running app, a backup) instead of failing straight away.
  const db = new Database(path.join(DATA_DIR, "assets.db"), { timeout: 15000 });
  db.pragma("busy_timeout = 15000");
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/schema.sql"), "utf8"));
  migrate(db);
  const { n } = db.prepare("SELECT COUNT(*) n FROM members").get() as { n: number };
  // Demo data is for trying the app out; production installs set SEED_DEMO=0 to start empty.
  if (n === 0 && process.env.SEED_DEMO !== "0") seed(db);
  return db;
}

/** A category number taken from the start of its name: "03-Input" -> "03" (see lib/rnp-code.ts). */
export function codeFromName(name: string) {
  return name.trim().match(/^(\d{1,4})(?=[\s._-]|$)/)?.[1] ?? null;
}

/** Adds columns introduced after a database was first created. */
function migrate(db: Database.Database) {
  const add = (table: string, col: string, def: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (cols.some((c) => c.name === col)) return;
    // Several processes (e.g. build workers) may open the same file at once; losing the race is fine.
    try { db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`); }
    catch (e) { if (!String(e).includes("duplicate column")) throw e; }
  };
  add("members", "phone", "TEXT");
  add("members", "is_custodian", "INTEGER NOT NULL DEFAULT 0");
  add("assets", "rnp_code", "TEXT");
  add("assets", "holder_id", "INTEGER REFERENCES members(id) ON DELETE SET NULL");
  add("members", "employee_code", "TEXT");
  // The old free-text "department" column always held job titles, so it becomes "position" (ตำแหน่ง)
  // with its data kept. Department (แผนก) is now a master-data list linked by department_id.
  const memberCols = (db.prepare("PRAGMA table_info(members)").all() as { name: string }[]).map((c) => c.name);
  if (memberCols.includes("department") && !memberCols.includes("position")) {
    try { db.exec("ALTER TABLE members RENAME COLUMN department TO position"); }
    catch (e) { if (!/no such column|duplicate column/.test(String(e))) throw e; }
  }
  add("members", "department_id", "INTEGER REFERENCES departments(id) ON DELETE SET NULL");
  add("recurring_services", "latest_cost", "REAL");
  add("categories", "code", "TEXT");
  add("members", "sub_department_id", "INTEGER REFERENCES sub_departments(id) ON DELETE SET NULL");

  // One-time data changes, tracked by PRAGMA user_version so each runs once per database.
  const steps: ((db: Database.Database) => void)[] = [
    // v1: every holder with the general "member" role becomes staff and joins the custodian list.
    (d) => d.exec("UPDATE members SET role = 'staff', is_custodian = 1 WHERE role = 'member'"),
    // v2: the custodian list (ผู้ดูแล = administrators) holds only the IT account. Employees leave it
    // and stay as holders. Assets an employee was looking after keep that person as their holder
    // (when none is set yet) and go back to "available". Booking loans (checked_out) are untouched.
    (d) => {
      const isIt = (col: string) => `lower(trim(COALESCE(${col}, ''))) = '${CUSTODIAN_EMAIL}'`;
      const assets = d.prepare(
        `SELECT a.id, a.custodian_id, m.name FROM assets a JOIN members m ON m.id = a.custodian_id
         WHERE a.status = 'in_custody' AND NOT ${isIt("m.email")}`,
      ).all() as { id: number; custodian_id: number; name: string }[];
      const release = d.prepare(
        "UPDATE assets SET holder_id = COALESCE(holder_id, ?), custodian_id = NULL, status = 'available', updated_at = datetime('now') WHERE id = ?",
      );
      const log = d.prepare("INSERT INTO activities (asset_id, type, message) VALUES (?, 'custody', ?)");
      for (const a of assets) {
        release.run(a.custodian_id, a.id);
        log.run(a.id, `รับคืนจาก ${a.name} (ปรับรายชื่อผู้ดูแลให้เหลือเฉพาะผู้ดูแลระบบ)`);
      }
      d.exec(`UPDATE members SET is_custodian = CASE WHEN ${isIt("email")} THEN 1 ELSE 0 END`);
    },
    // v3: the system role follows the custodian list: custodians are Administrators, and an
    // Administrator who is not in the list becomes Staff.
    (d) => d.exec("UPDATE members SET role = CASE WHEN is_custodian = 1 THEN 'admin' WHEN role = 'admin' THEN 'staff' ELSE role END"),
    // v4: a ค่าบริการ holds many reference documents; its single file and link move to service_docs.
    (d) => d.exec(`
      INSERT INTO service_docs (service_id, file, name) SELECT id, ref_file, ref_file_name FROM recurring_services WHERE ref_file IS NOT NULL;
      INSERT INTO service_docs (service_id, url) SELECT id, ref_url FROM recurring_services WHERE ref_url IS NOT NULL;
      UPDATE recurring_services SET ref_file = NULL, ref_file_name = NULL, ref_url = NULL;`),
    // v5: categories get the number used in RNP asset numbers, read from names like "03-Input".
    (d) => {
      const set = d.prepare("UPDATE categories SET code = ? WHERE id = ?");
      for (const c of d.prepare("SELECT id, name FROM categories WHERE code IS NULL").all() as { id: number; name: string }[]) {
        const code = codeFromName(c.name);
        if (code) set.run(code, c.id);
      }
    },
    // v6: system codes move from AST-xxxxx to SAM-xxxx, taken from the Shelf ID in the description.
    (d) => toSamCodes(d),
  ];
  db.transaction(() => {
    const v = db.pragma("user_version", { simple: true }) as number;
    for (let i = v; i < steps.length; i++) steps[i](db);
    if (v < steps.length) db.pragma(`user_version = ${steps.length}`);
  }).immediate();
}

/**
 * Opens the database on first use, never when a module is imported. `next build` imports every
 * route to collect page data, and its parallel workers used to race each other creating and
 * migrating the database ("database is locked"). Nothing at build time needs the data.
 */
export function getDb(): Database.Database {
  return globalThis.__db ?? (globalThis.__db = open());
}

/** Same as getDb(), usable as a plain object (`db.transaction(...)`); the file opens on first call. */
export const db: Database.Database = new Proxy({} as Database.Database, {
  get(_t, prop) {
    const real = getDb();
    const v = Reflect.get(real, prop, real);
    return typeof v === "function" ? v.bind(real) : v;
  },
});

export function all<T = any>(sql: string, ...params: unknown[]): T[] {
  return getDb().prepare(sql).all(...params) as T[];
}
export function get<T = any>(sql: string, ...params: unknown[]): T | undefined {
  return getDb().prepare(sql).get(...params) as T | undefined;
}
export function run(sql: string, ...params: unknown[]) {
  return getDb().prepare(sql).run(...params);
}

export function logActivity(a: {
  assetId?: number | null;
  bookingId?: number | null;
  actorId?: number | null;
  type: string;
  message: string;
}) {
  run(
    "INSERT INTO activities (asset_id, booking_id, actor_id, type, message) VALUES (?,?,?,?,?)",
    a.assetId ?? null,
    a.bookingId ?? null,
    a.actorId ?? null,
    a.type,
    a.message,
  );
}

/** True when `code` is free to use as a system code: not another asset's code or RNP code, nor an old code kept for printed labels. */
export function assetCodeFree(code: string, exceptId = 0) {
  return !get(
    `SELECT 1 FROM assets WHERE id != ? AND (upper(code) = upper(?) OR upper(rnp_code) = upper(?))
     UNION ALL SELECT 1 FROM asset_code_aliases WHERE asset_id != ? AND code = ?`,
    exceptId, code, code, exceptId, code,
  );
}

/**
 * System codes (รหัสในระบบ) are SAM-xxxx, the same numbers the assets had on Shelf. An asset moved
 * from Shelf keeps its Shelf ID in the description ("Shelf ID: SAM-0066"); that is its code.
 */
export const CODE_PREFIX = "SAM-";
const CODE_DIGITS = 4;

/** The SAM- code written in an asset's description ("Shelf ID: SAM-0066", or a bare SAM-0066), if any. */
export function samFromDescription(description?: string | null) {
  const s = description ?? "";
  const m = /Shelf ID:\s*(SAM-\d+)\b/i.exec(s) ?? /\b(SAM-\d+)\b/i.exec(s);
  return m ? m[1].toUpperCase() : null;
}

/** The highest SAM- number among `codes`. */
function maxSam(codes: Iterable<string>) {
  let max = 0;
  for (const c of codes) {
    const m = /^SAM-(\d+)$/i.exec(c ?? "");
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

const samCode = (n: number) => CODE_PREFIX + String(n).padStart(CODE_DIGITS, "0");

/**
 * The system code for a new asset: the SAM- code in its description when that is still free,
 * else one past the highest SAM- number in use (codes may have been edited by hand).
 */
export function nextAssetCode(description?: string | null) {
  const own = samFromDescription(description);
  if (own && assetCodeFree(own)) return own;
  const rows = all<{ code: string }>(
    "SELECT code FROM assets WHERE upper(code) GLOB 'SAM-[0-9]*' UNION ALL SELECT code FROM asset_code_aliases WHERE upper(code) GLOB 'SAM-[0-9]*'",
  );
  for (let n = maxSam(rows.map((r) => r.code)) + 1; ; n++) {
    const code = samCode(n);
    if (assetCodeFree(code)) return code;
  }
}

/**
 * Moves every asset onto a SAM- system code. An asset whose description holds its Shelf ID gets
 * that code; every other asset not already on SAM- gets the next free SAM- number, oldest first.
 * The old code is kept in asset_code_aliases so QR labels already printed with it still open the
 * asset, and the change is written to the asset's history. A Shelf ID already used by another
 * asset is left alone (that asset gets a new number instead) so no two assets share a code.
 */
function toSamCodes(d: Database.Database) {
  const assets = d.prepare("SELECT id, code, rnp_code, description FROM assets ORDER BY id").all() as
    { id: number; code: string; rnp_code: string | null; description: string | null }[];
  const aliases = d.prepare("SELECT code, asset_id FROM asset_code_aliases").all() as { code: string; asset_id: number }[];
  // Who holds each code (system code, RNP code or old code), compared ignoring case.
  const owner = new Map<string, number>();
  for (const a of assets) {
    owner.set(a.code.toUpperCase(), a.id);
    if (a.rnp_code) owner.set(a.rnp_code.toUpperCase(), a.id);
  }
  for (const x of aliases) if (!owner.has(x.code.toUpperCase())) owner.set(x.code.toUpperCase(), x.asset_id);
  const free = (code: string, id: number) => { const o = owner.get(code); return o === undefined || o === id; };

  const isSam = (code: string) => /^SAM-\d+$/i.test(code);
  const target = new Map<number, string>();
  // 1. Shelf IDs from the description, first come first served.
  for (const a of assets) {
    const own = samFromDescription(a.description);
    if (!own || own === a.code.toUpperCase() || !free(own, a.id)) continue;
    target.set(a.id, own);
    owner.set(own, a.id);
  }
  // 2. Everything else that is not on SAM- yet gets the next number after the highest in use.
  let n = maxSam(owner.keys());
  for (const a of assets) {
    if (target.has(a.id) || isSam(a.code)) continue;
    let code: string;
    do code = samCode(++n); while (!free(code, a.id));
    target.set(a.id, code);
    owner.set(code, a.id);
  }

  const dropAlias = d.prepare("DELETE FROM asset_code_aliases WHERE code = ?");
  const keepOld = d.prepare("INSERT OR REPLACE INTO asset_code_aliases (code, asset_id) VALUES (?, ?)");
  const setCode = d.prepare("UPDATE assets SET code = ?, updated_at = datetime('now') WHERE id = ?");
  const log = d.prepare("INSERT INTO activities (asset_id, type, message) VALUES (?, 'updated', ?)");
  for (const a of assets) {
    const code = target.get(a.id);
    if (!code) continue;
    dropAlias.run(code);
    keepOld.run(a.code, a.id);
    setCode.run(code, a.id);
    log.run(a.id, `เปลี่ยนรหัสในระบบจาก ${a.code} เป็น ${code}`);
  }
}

/**
 * The asset that already uses serial number `sn`, if any. Serial numbers must not repeat; they are
 * compared trimmed and ignoring case, and a blank one is allowed on any number of assets.
 */
export function serialOwner(sn: string, exceptId = 0) {
  const s = sn.trim();
  if (!s) return undefined;
  return get<{ id: number; code: string; title: string }>(
    "SELECT id, code, title FROM assets WHERE id != ? AND upper(trim(serial_number)) = upper(?) LIMIT 1", exceptId, s,
  );
}

/** The message shown when a serial number is already taken. */
export const serialTakenMsg = (sn: string, owner: { code: string; title: string }) =>
  `หมายเลขซีเรียล "${sn.trim()}" ถูกใช้กับทรัพย์สินอื่นแล้ว (${owner.code} ${owner.title})`;

/** Serial numbers that more than one asset shares (saved before duplicates were refused), with those assets. */
export function duplicateSerials() {
  return all<{ sn: string; assets: string }>(
    `SELECT MIN(trim(serial_number)) sn, GROUP_CONCAT(id || '|' || code, ',') assets FROM assets
     WHERE trim(COALESCE(serial_number, '')) != '' GROUP BY upper(trim(serial_number)) HAVING COUNT(*) > 1 ORDER BY sn`,
  ).map((r) => ({ sn: r.sn, assets: r.assets.split(",").map((x) => { const [id, code] = x.split("|"); return { id: Number(id), code }; }) }));
}

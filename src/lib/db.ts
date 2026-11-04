import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { seed } from "./seed";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

declare global {
  // eslint-disable-next-line no-var
  var __db: Database.Database | undefined;
}

function open() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const db = new Database(path.join(DATA_DIR, "assets.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/schema.sql"), "utf8"));
  migrate(db);
  const { n } = db.prepare("SELECT COUNT(*) n FROM members").get() as { n: number };
  // Demo data is for trying the app out; production installs set SEED_DEMO=0 to start empty.
  if (n === 0 && process.env.SEED_DEMO !== "0") seed(db);
  return db;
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

  // One-time data changes, tracked by PRAGMA user_version so each runs once per database.
  const steps: ((db: Database.Database) => void)[] = [
    // v1: every holder with the general "member" role becomes staff and joins the custodian list.
    (d) => d.exec("UPDATE members SET role = 'staff', is_custodian = 1 WHERE role = 'member'"),
  ];
  db.transaction(() => {
    const v = db.pragma("user_version", { simple: true }) as number;
    for (let i = v; i < steps.length; i++) steps[i](db);
    if (v < steps.length) db.pragma(`user_version = ${steps.length}`);
  }).immediate();
}

export const db: Database.Database = globalThis.__db ?? (globalThis.__db = open());

export function all<T = any>(sql: string, ...params: unknown[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}
export function get<T = any>(sql: string, ...params: unknown[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}
export function run(sql: string, ...params: unknown[]) {
  return db.prepare(sql).run(...params);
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

export function nextAssetCode() {
  const row = get<{ code: string }>("SELECT code FROM assets ORDER BY id DESC LIMIT 1");
  const n = row ? parseInt(row.code.replace(/\D/g, ""), 10) + 1 : 1;
  return "AST-" + String(n).padStart(5, "0");
}

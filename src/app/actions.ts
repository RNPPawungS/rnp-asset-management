"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db, all, get, run, logActivity, nextAssetCode, assetCodeFree, UPLOAD_DIR } from "@/lib/db";
import { currentUser, str, num, ASSET_STATUS, DOC_EXTS } from "@/lib/util";
import { canSignIn, devLoginEnabled } from "@/lib/auth";
import { createSession, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";
import { saveImportResult, type ImportRow } from "@/lib/import-results";

function fail(to: string, msg: string): never {
  redirect(`${to}${to.includes("?") ? "&" : "?"}err=${encodeURIComponent(msg)}`);
}

/** Where to return after a form: a same-site path from the form's "back" field (the mobile pages send one), else `fallback`. */
function backTo(fd: FormData, fallback: string) {
  const b = str(fd, "back");
  return b.startsWith("/") && !b.startsWith("//") ? b : fallback;
}

function done(to: string, msg?: string): never {
  revalidatePath("/", "layout");
  redirect(msg ? `${to}${to.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg)}` : to);
}

async function saveImage(fd: FormData): Promise<string | null> {
  const f = fd.get("image");
  if (!(f instanceof File) || f.size === 0) return null;
  if (!f.type.startsWith("image/")) return null;
  const ext = (path.extname(f.name) || ".jpg").toLowerCase().replace(/[^.a-z0-9]/g, "");
  const name = crypto.randomUUID() + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), Buffer.from(await f.arrayBuffer()));
  return name;
}

function memberName(id: number | null) {
  if (!id) return "-";
  return get<{ name: string }>("SELECT name FROM members WHERE id = ?", id)?.name ?? "-";
}

function setTags(assetId: number, fd: FormData) {
  run("DELETE FROM asset_tags WHERE asset_id = ?", assetId);
  for (const t of fd.getAll("tags")) run("INSERT OR IGNORE INTO asset_tags VALUES (?, ?)", assetId, Number(t));
}

/* ---------------- session ---------------- */

export async function devLogin(fd: FormData) {
  if (!devLoginEnabled()) fail("/login", "ปิดการเข้าสู่ระบบแบบทดสอบ");
  const m = get<{ id: number; email: string | null; is_custodian: number }>("SELECT id, email, is_custodian FROM members WHERE id = ?", Number(fd.get("uid")));
  if (!m) fail("/login", "ไม่พบผู้ใช้");
  if (!canSignIn(m)) fail("/login", "บัญชีนี้ไม่ได้รับอนุญาตให้เข้าใช้งาน");
  (await cookies()).set(SESSION_COOKIE, await createSession(m.id), { httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE });
  const next = str(fd, "next");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

/* ---------------- assets ---------------- */

/** RNP asset numbers are optional but must not repeat. */
function checkRnpCode(rnp: string, back: string, exceptId = 0) {
  if (rnp && get("SELECT 1 FROM assets WHERE rnp_code = ? AND id != ?", rnp, exceptId)) {
    fail(back, `รหัสทรัพย์สิน RNP "${rnp}" ถูกใช้กับทรัพย์สินอื่นแล้ว`);
  }
  // QR labels open an asset by either code, so an RNP code must not be another asset's system code.
  if (rnp && get("SELECT 1 FROM assets WHERE upper(code) = upper(?) AND id != ?", rnp, exceptId)) {
    fail(back, `รหัสทรัพย์สิน RNP "${rnp}" ซ้ำกับรหัสในระบบของทรัพย์สินอื่น`);
  }
}

/**
 * A system code typed on the edit form: required, short, no spaces or characters that break a QR
 * link (/ ? # %), and unique across system codes, RNP codes and old codes kept for printed labels.
 */
function checkSystemCode(code: string, back: string, exceptId: number) {
  if (!code) fail(back, "กรุณาระบุรหัสในระบบ");
  if (code.length > 40 || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(code)) {
    fail(back, "รหัสในระบบใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และ - _ . (ไม่เกิน 40 ตัว)");
  }
  if (!assetCodeFree(code, exceptId)) fail(back, `รหัสในระบบ "${code}" ถูกใช้กับทรัพย์สินอื่นแล้ว`);
}

/** The custodian picked on the asset form must be someone in the custodian list. */
function pickedCustodian(fd: FormData, back: string, current: number | null = null) {
  const id = num(fd, "custodian_id");
  if (id && id !== current && !get("SELECT 1 FROM members WHERE id = ? AND is_custodian = 1", id)) {
    fail(back, "ผู้ดูแลที่เลือกไม่อยู่ในรายชื่อผู้ดูแล");
  }
  return id;
}

const plainStatus = (s: string) => (["available", "maintenance", "retired"].includes(s) ? s : "available");

export async function createAsset(fd: FormData) {
  const me = await currentUser();
  const title = str(fd, "title");
  if (!title) fail("/assets/new", "กรุณาระบุชื่อทรัพย์สิน");
  const rnp = str(fd, "rnp_code");
  checkRnpCode(rnp, "/assets/new");
  const custodianId = pickedCustodian(fd, "/assets/new");
  const image = await saveImage(fd);
  const code = nextAssetCode();
  const r = run(
    `INSERT INTO assets (code,rnp_code,title,description,category_id,location_id,custodian_id,holder_id,serial_number,value,purchase_date,image,status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    code, rnp || null, title, str(fd, "description"), num(fd, "category_id"), num(fd, "location_id"), custodianId, num(fd, "holder_id"),
    str(fd, "serial_number"), num(fd, "value"), str(fd, "purchase_date") || null, image,
    custodianId ? "in_custody" : plainStatus(str(fd, "status")),
  );
  const id = Number(r.lastInsertRowid);
  setTags(id, fd);
  logActivity({ assetId: id, actorId: me.id, type: "created", message: "สร้างรายการทรัพย์สิน" });
  if (custodianId) logActivity({ assetId: id, actorId: me.id, type: "custody", message: `มอบหมายให้ ${memberName(custodianId)} ดูแล` });
  if (num(fd, "holder_id")) logActivity({ assetId: id, actorId: me.id, type: "custody", message: `กำหนดผู้ถือครองเป็น ${memberName(num(fd, "holder_id"))}` });
  done(`/assets/${id}`, "บันทึกทรัพย์สินแล้ว");
}

export async function updateAsset(fd: FormData) {
  const me = await currentUser();
  const id = Number(fd.get("id"));
  const before = get<any>("SELECT * FROM assets WHERE id = ?", id);
  if (!before) fail("/assets", "ไม่พบทรัพย์สิน");
  const back = `/assets/${id}/edit`;
  const title = str(fd, "title");
  if (!title) fail(back, "กรุณาระบุชื่อทรัพย์สิน");
  const rnp = str(fd, "rnp_code");
  checkRnpCode(rnp, back, id);
  const code = fd.has("code") ? str(fd, "code").toUpperCase() : before.code;
  if (code !== before.code) checkSystemCode(code, back, id);
  const image = (await saveImage(fd)) ?? (fd.get("remove_image") ? null : before.image);

  // While checked out through a booking, custody and status are owned by the booking.
  let status = before.status, custodianId = before.custodian_id;
  if (before.status !== "checked_out") {
    custodianId = pickedCustodian(fd, back, before.custodian_id);
    status = custodianId ? "in_custody" : plainStatus(str(fd, "status"));
  }
  const locationId = num(fd, "location_id");
  const holderId = num(fd, "holder_id");
  db.transaction(() => {
    if (code !== before.code) {
      // Keep the old code so QR labels already printed with it still open this asset.
      run("DELETE FROM asset_code_aliases WHERE code = ?", code);
      run("INSERT OR REPLACE INTO asset_code_aliases (code, asset_id) VALUES (?, ?)", before.code, id);
    }
    run(
      `UPDATE assets SET code=?,rnp_code=?,title=?,description=?,category_id=?,location_id=?,custodian_id=?,holder_id=?,serial_number=?,value=?,purchase_date=?,image=?,status=?,updated_at=datetime('now') WHERE id=?`,
      code, rnp || null, title, str(fd, "description"), num(fd, "category_id"), locationId, custodianId, holderId,
      str(fd, "serial_number"), num(fd, "value"), str(fd, "purchase_date") || null, image, status, id,
    );
  })();
  setTags(id, fd);
  if (code !== before.code) {
    logActivity({ assetId: id, actorId: me.id, type: "updated", message: `เปลี่ยนรหัสในระบบจาก ${before.code} เป็น ${code}` });
  }
  if (before.location_id !== locationId) {
    const loc = locationId ? get<{ name: string }>("SELECT name FROM locations WHERE id=?", locationId)?.name : "ไม่ระบุ";
    logActivity({ assetId: id, actorId: me.id, type: "location", message: `ย้ายสถานที่ไปที่ ${loc}` });
  }
  if (before.holder_id !== holderId) {
    logActivity({ assetId: id, actorId: me.id, type: "custody", message: holderId ? `เปลี่ยนผู้ถือครองเป็น ${memberName(holderId)}` : `ยกเลิกผู้ถือครอง (เดิม ${memberName(before.holder_id)})` });
  }
  if (before.custodian_id !== custodianId) {
    if (!custodianId) logActivity({ assetId: id, actorId: me.id, type: "release", message: `รับคืนจาก ${memberName(before.custodian_id)}` });
    else if (!before.custodian_id) logActivity({ assetId: id, actorId: me.id, type: "custody", message: `มอบหมายให้ ${memberName(custodianId)} ดูแล` });
    else logActivity({ assetId: id, actorId: me.id, type: "custody", message: `โอนการดูแลจาก ${memberName(before.custodian_id)} ให้ ${memberName(custodianId)}` });
  } else if (before.status !== status) {
    logActivity({ assetId: id, actorId: me.id, type: "updated", message: `เปลี่ยนสถานะเป็น ${ASSET_STATUS[status]?.label}` });
  }
  logActivity({ assetId: id, actorId: me.id, type: "updated", message: "แก้ไขรายละเอียดทรัพย์สิน" });
  done(`/assets/${id}`, "บันทึกการแก้ไขแล้ว");
}

export async function deleteAsset(fd: FormData) {
  const id = Number(fd.get("id"));
  run("DELETE FROM assets WHERE id = ?", id);
  done("/assets", "ลบทรัพย์สินแล้ว");
}

export async function addNote(fd: FormData) {
  const me = await currentUser();
  const id = Number(fd.get("asset_id"));
  const note = str(fd, "note");
  if (note) logActivity({ assetId: id, actorId: me.id, type: "note", message: note });
  done(backTo(fd, `/assets/${id}`));
}

export async function assignCustody(fd: FormData) {
  const me = await currentUser();
  const id = Number(fd.get("asset_id"));
  const memberId = num(fd, "member_id");
  const back = backTo(fd, `/assets/${id}`);
  const a = get<any>("SELECT * FROM assets WHERE id = ?", id);
  if (!a) fail(back, "ไม่พบทรัพย์สิน");
  if (!memberId) fail(back, "กรุณาเลือกผู้ดูแล");
  if (!get("SELECT 1 FROM members WHERE id = ? AND is_custodian = 1", memberId)) fail(back, "ผู้ดูแลที่เลือกไม่อยู่ในรายชื่อผู้ดูแล");
  if (a.status !== "available") fail(back, `ไม่สามารถมอบหมายได้ เพราะสถานะปัจจุบันคือ "${ASSET_STATUS[a.status].label}"`);
  run("UPDATE assets SET custodian_id=?, status='in_custody', updated_at=datetime('now') WHERE id=?", memberId, id);
  logActivity({ assetId: id, actorId: me.id, type: "custody", message: `มอบหมายให้ ${memberName(memberId)} ดูแล` });
  done(back, "มอบหมายผู้ดูแลแล้ว");
}

export async function releaseCustody(fd: FormData) {
  const me = await currentUser();
  const id = Number(fd.get("asset_id"));
  const back = backTo(fd, `/assets/${id}`);
  const a = get<any>("SELECT * FROM assets WHERE id = ?", id);
  if (!a || a.status !== "in_custody") fail(back, "ทรัพย์สินนี้ไม่ได้อยู่ในความดูแลของใคร");
  run("UPDATE assets SET custodian_id=NULL, status='available', updated_at=datetime('now') WHERE id=?", id);
  logActivity({ assetId: id, actorId: me.id, type: "release", message: `รับคืนจาก ${memberName(a.custodian_id)}` });
  done(back, "รับคืนทรัพย์สินแล้ว");
}

/** Bulk import from CSV: title,description,category,location,serial_number,value,purchase_date,rnp_code,holder_code */
export async function importAssets(fd: FormData) {
  const me = await currentUser();
  let text = str(fd, "csv");
  const f = fd.get("file");
  if (f instanceof File && f.size > 0) text = (await f.text()).replace(/^﻿/, "");
  const rows = parseCsv(text).filter((r) => r.some((c) => c.trim()));
  if (rows.length === 0) fail("/assets/import", "ไม่พบข้อมูลใน CSV");
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const body = header.includes("title") ? rows.slice(1) : rows;
  const col = (r: string[], name: string, fallback: number) => {
    const i = header.includes("title") ? header.indexOf(name) : fallback;
    return i >= 0 ? (r[i] ?? "").trim() : "";
  };
  const findOrCreate = (table: "categories" | "locations", name: string) => {
    if (!name) return null;
    const ex = get<{ id: number }>(`SELECT id FROM ${table} WHERE name = ?`, name);
    return ex ? ex.id : Number(run(`INSERT INTO ${table} (name) VALUES (?)`, name).lastInsertRowid);
  };
  let n = 0;
  const dupes: string[] = [];
  db.transaction(() => {
    for (const r of body) {
      const title = col(r, "title", 0);
      if (!title) continue;
      const rnp = col(r, "rnp_code", 7);
      if (rnp && get("SELECT 1 FROM assets WHERE rnp_code = ?", rnp)) { dupes.push(rnp); continue; }
      const value = col(r, "value", 5);
      const res = run(
        `INSERT INTO assets (code,rnp_code,holder_id,title,description,category_id,location_id,serial_number,value,purchase_date) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        nextAssetCode(), rnp || null,
        get<{ id: number }>("SELECT id FROM members WHERE employee_code = ?", col(r, "holder_code", 8))?.id ?? null, title, col(r, "description", 1), findOrCreate("categories", col(r, "category", 2)),
        findOrCreate("locations", col(r, "location", 3)), col(r, "serial_number", 4),
        value ? Number(value.replace(/,/g, "")) : null, col(r, "purchase_date", 6) || null,
      );
      logActivity({ assetId: Number(res.lastInsertRowid), actorId: me.id, type: "created", message: "นำเข้าจากไฟล์ CSV" });
      n++;
    }
  })();
  done("/assets", `นำเข้าทรัพย์สิน ${n} รายการ` + (dupes.length ? ` (ข้าม ${dupes.length} รายการที่รหัส RNP ซ้ำ: ${dupes.join(", ")})` : ""));
}

function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") q = true; // quotes only open at the start of a cell
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); out.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out;
}

/* ---------------- bookings ---------------- */

function conflicts(bookingId: number, startAt: string, endAt: string) {
  return all<{ title: string; booking: string }>(
    `SELECT a.title, b.name AS booking FROM booking_assets ba
       JOIN booking_assets other ON other.asset_id = ba.asset_id AND other.booking_id != ba.booking_id
       JOIN bookings b ON b.id = other.booking_id AND b.status IN ('reserved','ongoing')
       JOIN assets a ON a.id = ba.asset_id
     WHERE ba.booking_id = ? AND b.start_at < ? AND b.end_at > ?`,
    bookingId, endAt, startAt,
  );
}

export async function createBooking(fd: FormData) {
  const me = await currentUser();
  const name = str(fd, "name");
  const startAt = str(fd, "start_at");
  const endAt = str(fd, "end_at");
  if (!name || !startAt || !endAt) fail("/bookings/new", "กรุณากรอกชื่อ วันเริ่ม และวันสิ้นสุด");
  if (endAt <= startAt) fail("/bookings/new", "วันสิ้นสุดต้องอยู่หลังวันเริ่ม");
  const r = run(
    "INSERT INTO bookings (name, custodian_id, start_at, end_at, notes, created_by) VALUES (?,?,?,?,?,?)",
    name, num(fd, "custodian_id"), startAt, endAt, str(fd, "notes"), me.id,
  );
  const id = Number(r.lastInsertRowid);
  for (const a of fd.getAll("asset_ids")) run("INSERT OR IGNORE INTO booking_assets VALUES (?,?)", id, Number(a));
  logActivity({ bookingId: id, actorId: me.id, type: "booking", message: "สร้างการจอง" });
  done(`/bookings/${id}`, "สร้างการจองแล้ว");
}

export async function updateBooking(fd: FormData) {
  const id = Number(fd.get("id"));
  const b = get<any>("SELECT * FROM bookings WHERE id=?", id);
  if (!b || !["draft", "reserved"].includes(b.status)) fail(`/bookings/${id}`, "แก้ไขได้เฉพาะการจองที่ยังไม่เริ่มยืม");
  const startAt = str(fd, "start_at"), endAt = str(fd, "end_at");
  if (endAt <= startAt) fail(`/bookings/${id}`, "วันสิ้นสุดต้องอยู่หลังวันเริ่ม");
  if (b.status === "reserved") {
    const c = conflicts(id, startAt, endAt);
    if (c.length) fail(`/bookings/${id}`, `ช่วงเวลาชนกับการจองอื่น: ${c.map((x) => `${x.title} (${x.booking})`).join(", ")}`);
  }
  run("UPDATE bookings SET name=?, custodian_id=?, start_at=?, end_at=?, notes=? WHERE id=?",
    str(fd, "name") || b.name, num(fd, "custodian_id"), startAt, endAt, str(fd, "notes"), id);
  done(`/bookings/${id}`, "บันทึกแล้ว");
}

export async function bookingAddAssets(fd: FormData) {
  const id = Number(fd.get("booking_id"));
  const b = get<any>("SELECT * FROM bookings WHERE id=?", id);
  if (!b || !["draft", "reserved"].includes(b.status)) fail(`/bookings/${id}`, "เพิ่มทรัพย์สินได้เฉพาะการจองที่ยังไม่เริ่มยืม");
  const ids = fd.getAll("asset_ids").map(Number);
  if (!ids.length) fail(`/bookings/${id}`, "กรุณาเลือกทรัพย์สิน");
  for (const a of ids) run("INSERT OR IGNORE INTO booking_assets VALUES (?,?)", id, a);
  if (b.status === "reserved") {
    const c = conflicts(id, b.start_at, b.end_at);
    if (c.length) {
      for (const a of ids) run("DELETE FROM booking_assets WHERE booking_id=? AND asset_id=?", id, a);
      fail(`/bookings/${id}`, `ทรัพย์สินถูกจองในช่วงเวลาเดียวกันแล้ว: ${c.map((x) => `${x.title} (${x.booking})`).join(", ")}`);
    }
  }
  done(`/bookings/${id}`);
}

export async function bookingRemoveAsset(fd: FormData) {
  const id = Number(fd.get("booking_id"));
  const b = get<any>("SELECT * FROM bookings WHERE id=?", id);
  if (!b || !["draft", "reserved"].includes(b.status)) fail(`/bookings/${id}`, "แก้ไขรายการได้เฉพาะการจองที่ยังไม่เริ่มยืม");
  run("DELETE FROM booking_assets WHERE booking_id=? AND asset_id=?", id, Number(fd.get("asset_id")));
  done(`/bookings/${id}`);
}

export async function bookingTransition(fd: FormData) {
  const me = await currentUser();
  const id = Number(fd.get("booking_id"));
  const action = str(fd, "action");
  const back = backTo(fd, `/bookings/${id}`);
  const b = get<any>("SELECT * FROM bookings WHERE id=?", id);
  if (!b) fail("/bookings", "ไม่พบการจอง");
  const assets = all<any>("SELECT a.* FROM assets a JOIN booking_assets ba ON ba.asset_id=a.id WHERE ba.booking_id=?", id);
  const custodian = memberName(b.custodian_id);

  if (action === "reserve") {
    if (b.status !== "draft") fail(back, "ยืนยันการจองได้เฉพาะสถานะร่าง");
    if (!assets.length) fail(back, "กรุณาเพิ่มทรัพย์สินก่อนยืนยันการจอง");
    if (!b.custodian_id) fail(back, "กรุณาระบุผู้ยืมก่อนยืนยันการจอง");
    const c = conflicts(id, b.start_at, b.end_at);
    if (c.length) fail(back, `ทรัพย์สินถูกจองในช่วงเวลาเดียวกันแล้ว: ${c.map((x) => `${x.title} (${x.booking})`).join(", ")}`);
    run("UPDATE bookings SET status='reserved' WHERE id=?", id);
    for (const a of assets) logActivity({ assetId: a.id, bookingId: id, actorId: me.id, type: "booking", message: `ถูกจองใน "${b.name}" โดย ${custodian}` });
    done(back, "ยืนยันการจองแล้ว");
  }
  if (action === "checkout") {
    if (b.status !== "reserved") fail(back, "เช็คเอาท์ได้เฉพาะการจองที่ยืนยันแล้ว");
    const blocked = assets.filter((a) => a.status !== "available");
    if (blocked.length) fail(back, `ทรัพย์สินยังไม่พร้อมให้ยืม: ${blocked.map((a) => `${a.title} (${ASSET_STATUS[a.status].label})`).join(", ")}`);
    db.transaction(() => {
      run("UPDATE bookings SET status='ongoing' WHERE id=?", id);
      for (const a of assets) {
        run("UPDATE assets SET status='checked_out', custodian_id=?, updated_at=datetime('now') WHERE id=?", b.custodian_id, a.id);
        logActivity({ assetId: a.id, bookingId: id, actorId: me.id, type: "checkout", message: `เช็คเอาท์ให้ ${custodian} (การจอง "${b.name}")` });
      }
    })();
    done(back, "เช็คเอาท์เรียบร้อย");
  }
  if (action === "checkin") {
    if (b.status !== "ongoing") fail(back, "เช็คอินได้เฉพาะการจองที่กำลังยืม");
    db.transaction(() => {
      run("UPDATE bookings SET status='completed' WHERE id=?", id);
      for (const a of assets) {
        if (a.status !== "checked_out") continue;
        run("UPDATE assets SET status='available', custodian_id=NULL, updated_at=datetime('now') WHERE id=?", a.id);
        logActivity({ assetId: a.id, bookingId: id, actorId: me.id, type: "checkin", message: `เช็คอินคืนจาก ${custodian} (การจอง "${b.name}")` });
      }
    })();
    done(back, "รับคืนครบแล้ว การจองเสร็จสิ้น");
  }
  if (action === "cancel") {
    if (!["draft", "reserved"].includes(b.status)) fail(back, "ยกเลิกได้เฉพาะการจองที่ยังไม่เริ่มยืม");
    run("UPDATE bookings SET status='cancelled' WHERE id=?", id);
    done(back, "ยกเลิกการจองแล้ว");
  }
  if (action === "delete") {
    run("DELETE FROM bookings WHERE id=?", id);
    done("/bookings", "ลบการจองแล้ว");
  }
  fail(back, "คำสั่งไม่ถูกต้อง");
}

/* ---------------- master data (ข้อมูลหลัก) ----------------
 * Names are looked up by id everywhere they are shown, so renaming here updates every page.
 * Deleting is refused while anything still refers to the record: remove or reassign those first.
 */

function usage(id: number, checks: [sql: string, label: string][]) {
  return checks
    .map(([sql, label]) => [get<{ n: number }>(sql, id)!.n, label] as const)
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${label} ${n} รายการ`);
}

function refuseDelete(back: string, what: string, used: string[]): void {
  if (used.length) fail(back, `ลบ${what}ไม่ได้ เพราะยังถูกใช้อยู่ใน ${used.join(", ")} กรุณาลบหรือเปลี่ยนข้อมูลเหล่านั้นก่อน`);
}

export async function saveLocation(fd: FormData) {
  const id = num(fd, "id");
  const name = str(fd, "name");
  if (!name) fail(id ? `/locations/${id}` : "/locations", "กรุณาระบุชื่อสถานที่");
  if (id) {
    run("UPDATE locations SET name=?, description=?, address=? WHERE id=?", name, str(fd, "description"), str(fd, "address"), id);
    done(`/locations/${id}`, "บันทึกแล้ว");
  }
  run("INSERT INTO locations (name, description, address) VALUES (?,?,?)", name, str(fd, "description"), str(fd, "address"));
  done("/locations", "เพิ่มสถานที่แล้ว");
}

export async function deleteLocation(fd: FormData) {
  const id = Number(fd.get("id"));
  refuseDelete(`/locations/${id}`, "สถานที่", usage(id, [["SELECT COUNT(*) n FROM assets WHERE location_id=?", "ทรัพย์สิน"]]));
  run("DELETE FROM locations WHERE id=?", id);
  done("/locations", "ลบสถานที่แล้ว");
}

export async function saveCategory(fd: FormData) {
  const id = num(fd, "id");
  const name = str(fd, "name");
  if (!name) fail("/categories", "กรุณาระบุชื่อหมวดหมู่");
  if (get("SELECT 1 FROM categories WHERE name=? AND id != ?", name, id ?? 0)) fail("/categories", `มีหมวดหมู่ "${name}" อยู่แล้ว`);
  if (id) {
    run("UPDATE categories SET name=?, color=? WHERE id=?", name, str(fd, "color") || "#6366f1", id);
    done("/categories", "บันทึกหมวดหมู่แล้ว");
  }
  run("INSERT INTO categories (name, color) VALUES (?,?)", name, str(fd, "color") || "#6366f1");
  done("/categories", "เพิ่มหมวดหมู่แล้ว");
}

export async function deleteCategory(fd: FormData) {
  const id = Number(fd.get("id"));
  refuseDelete("/categories", "หมวดหมู่", usage(id, [["SELECT COUNT(*) n FROM assets WHERE category_id=?", "ทรัพย์สิน"]]));
  run("DELETE FROM categories WHERE id=?", id);
  done("/categories", "ลบหมวดหมู่แล้ว");
}

export async function saveTag(fd: FormData) {
  const id = num(fd, "id");
  const name = str(fd, "name");
  if (!name) fail("/tags", "กรุณาระบุชื่อแท็ก");
  if (get("SELECT 1 FROM tags WHERE name=? AND id != ?", name, id ?? 0)) fail("/tags", `มีแท็ก "${name}" อยู่แล้ว`);
  if (id) {
    run("UPDATE tags SET name=? WHERE id=?", name, id);
    done("/tags", "บันทึกแท็กแล้ว");
  }
  run("INSERT INTO tags (name) VALUES (?)", name);
  done("/tags", "เพิ่มแท็กแล้ว");
}

export async function deleteTag(fd: FormData) {
  const id = Number(fd.get("id"));
  refuseDelete("/tags", "แท็ก", usage(id, [["SELECT COUNT(*) n FROM asset_tags WHERE tag_id=?", "ทรัพย์สิน"]]));
  run("DELETE FROM tags WHERE id=?", id);
  done("/tags", "ลบแท็กแล้ว");
}

/** The posted department_id, if it names an existing department. */
function departmentId(fd: FormData) {
  const id = num(fd, "department_id");
  return id && get("SELECT 1 FROM departments WHERE id = ?", id) ? id : null;
}

/** Finds a department by name (ignoring case and surrounding spaces), creating it when missing. */
function findOrCreateDepartment(name: string) {
  const n = name.trim();
  if (!n) return null;
  const ex = get<{ id: number }>("SELECT id FROM departments WHERE lower(name) = lower(?)", n);
  return ex ? ex.id : Number(run("INSERT INTO departments (name) VALUES (?)", n).lastInsertRowid);
}

export async function saveDepartment(fd: FormData) {
  const id = num(fd, "id");
  const name = str(fd, "name");
  if (!name) fail("/departments", "กรุณาระบุชื่อแผนก");
  if (get("SELECT 1 FROM departments WHERE lower(name)=lower(?) AND id != ?", name, id ?? 0)) fail("/departments", `มีแผนก "${name}" อยู่แล้ว`);
  if (id) {
    run("UPDATE departments SET name=? WHERE id=?", name, id);
    done("/departments", "บันทึกแผนกแล้ว");
  }
  run("INSERT INTO departments (name) VALUES (?)", name);
  done("/departments", "เพิ่มแผนกแล้ว");
}

export async function deleteDepartment(fd: FormData) {
  const id = Number(fd.get("id"));
  refuseDelete("/departments", "แผนก", usage(id, [["SELECT COUNT(*) n FROM members WHERE department_id=?", "ผู้ถือครอง"]]));
  run("DELETE FROM departments WHERE id=?", id);
  done("/departments", "ลบแผนกแล้ว");
}

function checkEmployeeCode(code: string, back: string, exceptId = 0) {
  if (code && get("SELECT 1 FROM members WHERE employee_code = ? AND id != ?", code, exceptId)) {
    fail(back, `รหัสพนักงาน "${code}" ถูกใช้กับผู้ถือครองคนอื่นแล้ว`);
  }
}

export async function saveMember(fd: FormData) {
  const id = num(fd, "id");
  const back = id ? `/members/${id}` : "/members";
  const name = str(fd, "name");
  if (!name) fail(back, "กรุณาระบุชื่อผู้ถือครอง");
  const code = str(fd, "employee_code");
  checkEmployeeCode(code, back, id ?? 0);
  let role = ["admin", "staff", "member"].includes(str(fd, "role")) ? str(fd, "role") : "staff";
  let custodian = fd.get("is_custodian") ? 1 : 0;
  const before = id ? get<any>("SELECT * FROM members WHERE id=?", id) : undefined;
  // Custodian list and Administrator role go together: whichever of the two was changed wins.
  if (before && custodian !== (before.is_custodian ? 1 : 0)) role = custodian ? "admin" : "staff";
  else if (role === "admin") custodian = 1;
  else if (before?.role === "admin" && role !== before.role) custodian = 0;
  role = custodianRole(custodian, role);
  if (id) {
    if (before?.is_custodian && !custodian) {
      if ((await currentUser()).id === id) fail(back, "นำตัวเองออกจากรายชื่อผู้ดูแลไม่ได้ (จะเข้าสู่ระบบไม่ได้อีก)");
      const held = get<{ n: number }>("SELECT COUNT(*) n FROM assets WHERE custodian_id = ? AND status = 'in_custody'", id)!.n;
      if (held) fail(back, `นำออกจากรายชื่อผู้ดูแลไม่ได้ เพราะยังดูแลทรัพย์สินอยู่ ${held} รายการ`);
    }
    run("UPDATE members SET name=?, employee_code=?, email=?, position=?, department_id=?, role=?, phone=?, is_custodian=? WHERE id=?",
      name, code || null, str(fd, "email"), str(fd, "position"), departmentId(fd), role, str(fd, "phone"), custodian, id);
    done(back, "บันทึกแล้ว");
  }
  run("INSERT INTO members (name, employee_code, email, position, department_id, role, phone, is_custodian) VALUES (?,?,?,?,?,?,?,?)",
    name, code || null, str(fd, "email"), str(fd, "position"), departmentId(fd), role, str(fd, "phone"), custodian);
  done("/members", "เพิ่มผู้ถือครองแล้ว");
}

/**
 * Splits an NRMS "Name" cell, "EmployeeCode|Position|Full name". Some rows carry extra segments
 * ("24009|KAMAsstMgr|SaleSupport|Wongtawat Buathong"): first is the code, last is the name, and
 * everything between is joined as the position (ตำแหน่ง).
 */
function splitNrmsName(raw: string) {
  const parts = raw.split("|").map((p) => p.trim());
  if (parts.length === 1) return { code: "", name: parts[0], position: "" };
  if (parts.length === 2) return { code: parts[0], name: parts[1], position: "" };
  return { code: parts[0], name: parts[parts.length - 1], position: parts.slice(1, -1).filter(Boolean).join(" / ") };
}

/**
 * Bulk import holders from CSV. Accepts the NRMS export (Id,Name,Custodies with Name as
 * "code|position|name") or plain columns employee_code,name,position,phone,email,department.
 * Department names are matched to the department master data and added there when new.
 * Rows whose employee code already exists are skipped, or updated when mode=update.
 */
export async function importMembers(fd: FormData) {
  const back = "/members/import";
  let text = str(fd, "csv");
  const f = fd.get("file");
  if (f instanceof File && f.size > 0) text = await f.text();
  text = text.replace(/^﻿/, "");
  const rows = parseCsv(text).filter((r) => r.some((c) => c.trim()));
  if (rows.length === 0) fail(back, "ไม่พบข้อมูลใน CSV");
  const update = str(fd, "mode") === "update";
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const nrms = header.includes("custodies") || (header.includes("name") && !header.includes("employee_code") && rows.slice(1).some((r) => (r[header.indexOf("name")] ?? "").includes("|")));
  const hasHeader = header.includes("name") || header.includes("employee_code");
  const body = hasHeader ? rows.slice(1) : rows;
  const col = (r: string[], name: string, fallback: number) => {
    const i = hasHeader ? header.indexOf(name) : fallback;
    return i >= 0 ? (r[i] ?? "").trim() : "";
  };
  const result: ImportRow[] = [];
  const seen = new Map<string, number>();
  const first = hasHeader ? 2 : 1;
  body.forEach((r, i) => {
    const line = first + i;
    let code: string, name: string, position: string, phone = "", email = "", department = "";
    if (nrms) ({ code, name, position } = splitNrmsName(col(r, "name", 1)));
    else {
      code = col(r, "employee_code", 0); name = col(r, "name", 1); position = col(r, "position", 2);
      phone = col(r, "phone", 3); email = col(r, "email", 4); department = col(r, "department", 5);
    }
    const row = { line, code, name, position, department };
    if (!name) return result.push({ ...row, status: "failed", reason: "ไม่มีชื่อ-นามสกุล" });
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return result.push({ ...row, status: "failed", reason: `อีเมลไม่ถูกต้อง: ${email}` });
    if (code && seen.has(code)) return result.push({ ...row, status: "skipped", reason: `รหัสซ้ำกับแถวที่ ${seen.get(code)} ในไฟล์` });
    if (code) seen.set(code, line);
    try {
      const ex = code ? get<{ id: number }>("SELECT id FROM members WHERE employee_code = ?", code) : undefined;
      if (ex && !update) return result.push({ ...row, status: "skipped", reason: "รหัสพนักงานมีในระบบแล้ว" });
      const deptId = findOrCreateDepartment(department);
      if (ex) {
        run(`UPDATE members SET name=?, position=COALESCE(NULLIF(?, ''), position), department_id=COALESCE(?, department_id),
               phone=COALESCE(NULLIF(?, ''), phone), email=COALESCE(NULLIF(?, ''), email) WHERE id=?`,
          name, position, deptId, phone, email, ex.id);
        return result.push({ ...row, status: "updated" });
      }
      // Imported employees are holders only; the custodian list is for administrators.
      run("INSERT INTO members (name, employee_code, position, department_id, phone, email, role, is_custodian) VALUES (?,?,?,?,?,?, 'staff', 0)",
        name, code || null, position || null, deptId, phone || null, email || null);
      result.push({ ...row, status: "added" });
    } catch (e) {
      // One bad row must not stop the rest of the file.
      result.push({ ...row, status: "failed", reason: e instanceof Error ? e.message : String(e) });
    }
  });
  if (result.length === 0) fail(back, "ไม่พบข้อมูลผู้ถือครองใน CSV");
  const id = saveImportResult(f instanceof File && f.size > 0 ? f.name : "ข้อมูลที่วาง", result);
  revalidatePath("/", "layout");
  redirect(`/members/import/result?id=${id}`);
}

/**
 * A holder can be removed once no asset names them as its holder. Assets they merely look after
 * are released back to "available"; someone still borrowing equipment must check it in first.
 */
export async function deleteMember(fd: FormData) {
  const id = Number(fd.get("id"));
  const back = str(fd, "back") === "list" ? "/members" : `/members/${id}`;
  const me = await currentUser();
  if (me.id === id) fail(back, "ไม่สามารถลบผู้ใช้ที่กำลังใช้งานอยู่");
  const name = memberName(id);
  const held = get<{ n: number }>("SELECT COUNT(*) n FROM assets WHERE holder_id=?", id)!.n;
  if (held) fail(back, `ลบ ${name} ไม่ได้ เพราะยังถือครองทรัพย์สินอยู่ ${held} รายการ กรุณาเปลี่ยนผู้ถือครองของทรัพย์สินเหล่านั้นก่อน`);
  const borrowed = get<{ n: number }>("SELECT COUNT(*) n FROM assets WHERE custodian_id=? AND status='checked_out'", id)!.n;
  if (borrowed) fail(back, `ลบ ${name} ไม่ได้ เพราะกำลังยืมทรัพย์สินอยู่ ${borrowed} รายการ กรุณาเช็คอินคืนก่อน`);
  db.transaction(() => {
    for (const a of all<{ id: number }>("SELECT id FROM assets WHERE custodian_id=? AND status='in_custody'", id)) {
      run("UPDATE assets SET custodian_id=NULL, status='available', updated_at=datetime('now') WHERE id=?", a.id);
      logActivity({ assetId: a.id, actorId: me.id, type: "custody", message: `รับคืนจาก ${name} (ลบออกจากรายชื่อผู้ถือครอง)` });
    }
    run("DELETE FROM members WHERE id=?", id);
  })();
  done("/members", `ลบ ${name} ออกจากรายชื่อผู้ถือครองแล้ว`);
}

/** Sets (or clears) an asset's holder from the asset page. Anyone in the holder list may be picked, whatever their role. */
export async function setHolder(fd: FormData) {
  const me = await currentUser();
  const id = Number(fd.get("asset_id"));
  const back = backTo(fd, `/assets/${id}`);
  const a = get<any>("SELECT * FROM assets WHERE id = ?", id);
  if (!a) fail(back, "ไม่พบทรัพย์สิน");
  const holderId = num(fd, "holder_id");
  if (holderId && !get("SELECT 1 FROM members WHERE id = ?", holderId)) fail(back, "ไม่พบผู้ถือครองที่เลือก");
  if (a.holder_id === holderId) done(back, "บันทึกแล้ว");
  run("UPDATE assets SET holder_id=?, updated_at=datetime('now') WHERE id=?", holderId, id);
  logActivity({ assetId: id, actorId: me.id, type: "custody", message: holderId ? `เปลี่ยนผู้ถือครองเป็น ${memberName(holderId)}` : `ยกเลิกผู้ถือครอง (เดิม ${memberName(a.holder_id)})` });
  done(back, "บันทึกผู้ถือครองแล้ว");
}

/** Custodians (ผู้ดูแล) are Administrators; anyone outside the custodian list is at most Staff. */
function custodianRole(custodian: number, role: string) {
  return custodian ? "admin" : role === "admin" ? "staff" : role;
}

/* ---------------- custodian list ---------------- */

/** Adds an existing holder to the custodian list, or creates a new holder who is also a custodian. */
export async function addCustodian(fd: FormData) {
  const memberId = num(fd, "member_id");
  if (memberId) {
    run("UPDATE members SET is_custodian = 1, role = 'admin' WHERE id = ?", memberId);
    done("/custodians", `เพิ่ม ${memberName(memberId)} ในรายชื่อผู้ดูแลแล้ว (บทบาทเป็นผู้ดูแลระบบ)`);
  }
  const name = str(fd, "name");
  if (!name) fail("/custodians", "กรุณาเลือกผู้ถือครอง หรือกรอกชื่อผู้ดูแลใหม่");
  const code = str(fd, "employee_code");
  checkEmployeeCode(code, "/custodians");
  run("INSERT INTO members (name, employee_code, email, position, department_id, phone, role, is_custodian) VALUES (?,?,?,?,?,?, 'admin', 1)",
    name, code || null, str(fd, "email"), str(fd, "position"), departmentId(fd), str(fd, "phone"));
  done("/custodians", `เพิ่ม ${name} ในรายชื่อผู้ดูแลแล้ว (บทบาทเป็นผู้ดูแลระบบ)`);
}

export async function removeCustodian(fd: FormData) {
  const id = Number(fd.get("id"));
  if ((await currentUser()).id === id) fail("/custodians", "นำตัวเองออกจากรายชื่อผู้ดูแลไม่ได้ (จะเข้าสู่ระบบไม่ได้อีก)");
  const held = get<{ n: number }>("SELECT COUNT(*) n FROM assets WHERE custodian_id = ? AND status = 'in_custody'", id)!.n;
  if (held) fail("/custodians", `นำออกไม่ได้: ${memberName(id)} ยังดูแลทรัพย์สินอยู่ ${held} รายการ กรุณารับคืนก่อน`);
  run("UPDATE members SET is_custodian = 0, role = 'staff' WHERE id = ?", id);
  done("/custodians", `นำ ${memberName(id)} ออกจากรายชื่อผู้ดูแลแล้ว (บทบาทเป็นเจ้าหน้าที่ ยังอยู่ในรายชื่อผู้ถือครอง)`);
}

/* ---------------- recurring services (ค่าบริการ) ---------------- */

/** Saves every file picked in the `ref_file` input(s); all are checked before any is written. */
async function saveDocuments(fd: FormData, back: string): Promise<{ file: string; name: string }[]> {
  const files = fd.getAll("ref_file").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.some((f) => !DOC_EXTS.includes(path.extname(f.name).toLowerCase()))) fail(back, "รองรับเฉพาะไฟล์ PDF รูปภาพ Word หรือ Excel");
  const out: { file: string; name: string }[] = [];
  for (const f of files) {
    const file = crypto.randomUUID() + path.extname(f.name).toLowerCase();
    fs.writeFileSync(path.join(UPLOAD_DIR, file), Buffer.from(await f.arrayBuffer()));
    out.push({ file, name: path.basename(f.name) });
  }
  return out;
}

/** Links typed into the `ref_url` field(s), blanks dropped. */
function refUrls(fd: FormData, back: string) {
  const urls = fd.getAll("ref_url").map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
  if (urls.some((u) => !/^https?:\/\//i.test(u))) fail(back, "ลิงก์เอกสารต้องขึ้นต้นด้วย http:// หรือ https://");
  return urls;
}

/** Deletes a removed reference file from the uploads folder. */
function dropFile(file?: string | null) {
  if (!file) return;
  try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(file))); } catch {}
}

function addDocs(serviceId: number, files: { file: string; name: string }[], urls: string[]) {
  for (const f of files) run("INSERT INTO service_docs (service_id, file, name) VALUES (?,?,?)", serviceId, f.file, f.name);
  for (const u of urls) run("INSERT INTO service_docs (service_id, url) VALUES (?,?)", serviceId, u);
}

function removeDoc(serviceId: number, docId: number) {
  const d = get<{ file: string | null }>("SELECT file FROM service_docs WHERE id = ? AND service_id = ?", docId, serviceId);
  if (!d) return false;
  run("DELETE FROM service_docs WHERE id = ?", docId);
  dropFile(d.file);
  return true;
}

export async function saveService(fd: FormData) {
  const id = num(fd, "id");
  const before = id ? get<any>("SELECT * FROM recurring_services WHERE id = ?", id) : null;
  if (id && !before) fail("/services", "ไม่พบรายการค่าบริการ");
  const back = id ? `/services/${id}/edit` : "/services/new";
  const description = str(fd, "description");
  if (!description) fail(back, "กรุณาระบุรายละเอียด");
  const due = str(fd, "due_date");
  if (due && !/^\d{4}-\d\d-\d\d$/.test(due)) fail(back, "กำหนดชำระไม่ถูกต้อง");
  const urls = refUrls(fd, back);
  const files = await saveDocuments(fd, back);
  const cost = str(fd, "latest_cost").replace(/,/g, "");
  if (cost && !(Number(cost) >= 0)) fail(back, "ค่าบริการล่าสุดต้องเป็นตัวเลข");
  const values = [description, str(fd, "vendor") || null, cost ? Number(cost) : null, due || null];
  let rowId = id!;
  if (before) {
    run("UPDATE recurring_services SET description=?,vendor=?,latest_cost=?,due_date=?,updated_at=datetime('now') WHERE id=?", ...values, id);
    // Documents ticked with ✕ on the form.
    for (const d of fd.getAll("remove_doc")) removeDoc(rowId, Number(d));
  } else {
    rowId = Number(run("INSERT INTO recurring_services (description,vendor,latest_cost,due_date) VALUES (?,?,?,?)", ...values).lastInsertRowid);
  }
  addDocs(rowId, files, urls);
  done(`/services/${rowId}`, before ? "บันทึกการแก้ไขแล้ว" : "บันทึกค่าบริการแล้ว");
}

/** Add reference files and/or a link straight from the view page. */
export async function uploadServiceDoc(fd: FormData) {
  const id = Number(fd.get("id"));
  if (!get("SELECT 1 FROM recurring_services WHERE id = ?", id)) fail("/services", "ไม่พบรายการค่าบริการ");
  const back = `/services/${id}`;
  const urls = refUrls(fd, back);
  const files = await saveDocuments(fd, back);
  if (!files.length && !urls.length) fail(back, "กรุณาเลือกไฟล์หรือใส่ลิงก์");
  addDocs(id, files, urls);
  run("UPDATE recurring_services SET updated_at=datetime('now') WHERE id=?", id);
  done(back, `เพิ่มเอกสารอ้างอิง ${files.length + urls.length} รายการแล้ว`);
}

/** The ✕ next to one reference document. */
export async function removeServiceDoc(fd: FormData) {
  const id = Number(fd.get("id"));
  if (removeDoc(id, Number(fd.get("doc_id")))) run("UPDATE recurring_services SET updated_at=datetime('now') WHERE id=?", id);
  done(`/services/${id}`, "ลบเอกสารอ้างอิงแล้ว");
}

export async function deleteService(fd: FormData) {
  const id = Number(fd.get("id"));
  for (const d of all<{ file: string | null }>("SELECT file FROM service_docs WHERE service_id = ?", id)) dropFile(d.file);
  run("DELETE FROM recurring_services WHERE id = ?", id);
  done("/services", "ลบรายการค่าบริการแล้ว");
}

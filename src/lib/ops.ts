import { db, all, get, run, logActivity, nextAssetCode, serialOwner, serialTakenMsg } from "./db";
import { resolveRnpCode } from "./rnp-code";
import { ASSET_STATUS } from "./util";

/**
 * Asset and booking changes shared by the web forms (server actions in app/actions.ts) and the
 * Android app's JSON API (app/api/app/*). Each one checks its rules, writes the change and the
 * activity history, and returns the Thai success message. A refused change throws OpError with
 * the Thai reason, which the caller shows (translated) to the user.
 */
export class OpError extends Error {}

function refuse(msg: string): never {
  throw new OpError(msg);
}

export function memberName(id: number | null) {
  if (!id) return "-";
  return get<{ name: string }>("SELECT name FROM members WHERE id = ?", id)?.name ?? "-";
}

export function addNoteOp(meId: number, assetId: number, note: string) {
  if (!get("SELECT 1 FROM assets WHERE id = ?", assetId)) refuse("ไม่พบทรัพย์สิน");
  if (note) logActivity({ assetId, actorId: meId, type: "note", message: note });
  return note ? "บันทึกแล้ว" : "";
}

export function assignCustodyOp(meId: number, assetId: number, memberId: number | null) {
  const a = get<any>("SELECT * FROM assets WHERE id = ?", assetId);
  if (!a) refuse("ไม่พบทรัพย์สิน");
  if (!memberId) refuse("กรุณาเลือกผู้ดูแล");
  if (!get("SELECT 1 FROM members WHERE id = ? AND is_custodian = 1", memberId)) refuse("ผู้ดูแลที่เลือกไม่อยู่ในรายชื่อผู้ดูแล");
  if (a.status !== "available") refuse(`ไม่สามารถมอบหมายได้ เพราะสถานะปัจจุบันคือ "${ASSET_STATUS[a.status].label}"`);
  run("UPDATE assets SET custodian_id=?, status='in_custody', updated_at=datetime('now') WHERE id=?", memberId, assetId);
  logActivity({ assetId, actorId: meId, type: "custody", message: `มอบหมายให้ ${memberName(memberId)} ดูแล` });
  return "มอบหมายผู้ดูแลแล้ว";
}

export function releaseCustodyOp(meId: number, assetId: number) {
  const a = get<any>("SELECT * FROM assets WHERE id = ?", assetId);
  if (!a || a.status !== "in_custody") refuse("ทรัพย์สินนี้ไม่ได้อยู่ในความดูแลของใคร");
  run("UPDATE assets SET custodian_id=NULL, status='available', updated_at=datetime('now') WHERE id=?", assetId);
  logActivity({ assetId, actorId: meId, type: "release", message: `รับคืนจาก ${memberName(a.custodian_id)}` });
  return "รับคืนทรัพย์สินแล้ว";
}

/** Sets (or clears) an asset's holder. Anyone in the holder list may be picked, whatever their role. */
export function setHolderOp(meId: number, assetId: number, holderId: number | null) {
  const a = get<any>("SELECT * FROM assets WHERE id = ?", assetId);
  if (!a) refuse("ไม่พบทรัพย์สิน");
  if (holderId && !get("SELECT 1 FROM members WHERE id = ?", holderId)) refuse("ไม่พบผู้ถือครองที่เลือก");
  if (a.holder_id === holderId) return "บันทึกแล้ว";
  run("UPDATE assets SET holder_id=?, updated_at=datetime('now') WHERE id=?", holderId, assetId);
  logActivity({ assetId, actorId: meId, type: "custody", message: holderId ? `เปลี่ยนผู้ถือครองเป็น ${memberName(holderId)}` : `ยกเลิกผู้ถือครอง (เดิม ${memberName(a.holder_id)})` });
  return "บันทึกผู้ถือครองแล้ว";
}

/** Other reserved/ongoing bookings holding any of this booking's assets in an overlapping time. */
export function conflicts(bookingId: number, startAt: string, endAt: string) {
  return all<{ title: string; booking: string }>(
    `SELECT a.title, b.name AS booking FROM booking_assets ba
       JOIN booking_assets other ON other.asset_id = ba.asset_id AND other.booking_id != ba.booking_id
       JOIN bookings b ON b.id = other.booking_id AND b.status IN ('reserved','ongoing')
       JOIN assets a ON a.id = ba.asset_id
     WHERE ba.booking_id = ? AND b.start_at < ? AND b.end_at > ?`,
    bookingId, endAt, startAt,
  );
}

/** reserve / checkout / checkin / cancel a booking. (Deleting stays a web-only action.) */
export function bookingTransitionOp(meId: number, id: number, action: string) {
  const b = get<any>("SELECT * FROM bookings WHERE id=?", id);
  if (!b) refuse("ไม่พบการจอง");
  const assets = all<any>("SELECT a.* FROM assets a JOIN booking_assets ba ON ba.asset_id=a.id WHERE ba.booking_id=?", id);
  const custodian = memberName(b.custodian_id);

  if (action === "reserve") {
    if (b.status !== "draft") refuse("ยืนยันการจองได้เฉพาะสถานะร่าง");
    if (!assets.length) refuse("กรุณาเพิ่มทรัพย์สินก่อนยืนยันการจอง");
    if (!b.custodian_id) refuse("กรุณาระบุผู้ยืมก่อนยืนยันการจอง");
    const c = conflicts(id, b.start_at, b.end_at);
    if (c.length) refuse(`ทรัพย์สินถูกจองในช่วงเวลาเดียวกันแล้ว: ${c.map((x) => `${x.title} (${x.booking})`).join(", ")}`);
    run("UPDATE bookings SET status='reserved' WHERE id=?", id);
    for (const a of assets) logActivity({ assetId: a.id, bookingId: id, actorId: meId, type: "booking", message: `ถูกจองใน "${b.name}" โดย ${custodian}` });
    return "ยืนยันการจองแล้ว";
  }
  if (action === "checkout") {
    if (b.status !== "reserved") refuse("เช็คเอาท์ได้เฉพาะการจองที่ยืนยันแล้ว");
    const blocked = assets.filter((a) => a.status !== "available");
    if (blocked.length) refuse(`ทรัพย์สินยังไม่พร้อมให้ยืม: ${blocked.map((a) => `${a.title} (${ASSET_STATUS[a.status].label})`).join(", ")}`);
    db.transaction(() => {
      run("UPDATE bookings SET status='ongoing' WHERE id=?", id);
      for (const a of assets) {
        run("UPDATE assets SET status='checked_out', custodian_id=?, updated_at=datetime('now') WHERE id=?", b.custodian_id, a.id);
        logActivity({ assetId: a.id, bookingId: id, actorId: meId, type: "checkout", message: `เช็คเอาท์ให้ ${custodian} (การจอง "${b.name}")` });
      }
    })();
    return "เช็คเอาท์เรียบร้อย";
  }
  if (action === "checkin") {
    if (b.status !== "ongoing") refuse("เช็คอินได้เฉพาะการจองที่กำลังยืม");
    db.transaction(() => {
      run("UPDATE bookings SET status='completed' WHERE id=?", id);
      for (const a of assets) {
        if (a.status !== "checked_out") continue;
        run("UPDATE assets SET status='available', custodian_id=NULL, updated_at=datetime('now') WHERE id=?", a.id);
        logActivity({ assetId: a.id, bookingId: id, actorId: meId, type: "checkin", message: `เช็คอินคืนจาก ${custodian} (การจอง "${b.name}")` });
      }
    })();
    return "รับคืนครบแล้ว การจองเสร็จสิ้น";
  }
  if (action === "cancel") {
    if (!["draft", "reserved"].includes(b.status)) refuse("ยกเลิกได้เฉพาะการจองที่ยังไม่เริ่มยืม");
    run("UPDATE bookings SET status='cancelled' WHERE id=?", id);
    return "ยกเลิกการจองแล้ว";
  }
  refuse("คำสั่งไม่ถูกต้อง");
}

/**
 * What a scanned or typed code points at: one asset (by system code, RNP code or an earlier
 * system code), else a search when something partly matches, else nothing.
 */
export function lookupCode(code: string): { id: number } | { search: string } | null {
  const hits = all<{ id: number }>("SELECT id FROM assets WHERE upper(code) = upper(?) OR upper(rnp_code) = upper(?) LIMIT 2", code, code);
  if (hits.length === 1) return { id: hits[0].id };
  const alias = get<{ asset_id: number }>("SELECT asset_id FROM asset_code_aliases WHERE code = ?", code);
  if (alias) return { id: alias.asset_id };
  // The serial number (S/N), e.g. a handheld scanning the maker's barcode on the device.
  const sn = all<{ id: number }>("SELECT id FROM assets WHERE upper(trim(serial_number)) = upper(?) LIMIT 2", code);
  if (sn.length === 1) return { id: sn[0].id };
  const like = `%${code}%`;
  if (all("SELECT 1 FROM assets WHERE code LIKE ? OR rnp_code LIKE ? OR serial_number LIKE ? OR title LIKE ? LIMIT 1", like, like, like, like).length) {
    return { search: code };
  }
  return null;
}

/**
 * A new asset from the Android app. The RNP number is the one the app filled in for the picked
 * category and year (`rnp_auto`), moved on to the next free one if it was taken meanwhile, or
 * whatever was typed instead. Returns the new asset's id.
 */
export function createAssetOp(meId: number, a: {
  title: string; rnp_code: string; rnp_auto: string; year: number; category_id: number | null; location_id: number | null;
  holder_id: number | null; serial_number: string; description: string;
}) {
  if (!a.title) refuse("กรุณาระบุชื่อทรัพย์สิน");
  if (a.category_id && !get("SELECT 1 FROM categories WHERE id = ?", a.category_id)) refuse("ไม่พบหมวดหมู่ที่เลือก");
  if (a.location_id && !get("SELECT 1 FROM locations WHERE id = ?", a.location_id)) refuse("ไม่พบสถานที่ที่เลือก");
  if (a.holder_id && !get("SELECT 1 FROM members WHERE id = ?", a.holder_id)) refuse("ไม่พบผู้ถือครองที่เลือก");
  return db.transaction(() => {
    const rnp = resolveRnpCode(a.rnp_code, a.rnp_auto, a.category_id, a.year);
    if (rnp && get("SELECT 1 FROM assets WHERE upper(rnp_code) = upper(?)", rnp)) refuse(`รหัสทรัพย์สิน RNP "${rnp}" ถูกใช้กับทรัพย์สินอื่นแล้ว`);
    if (rnp && get("SELECT 1 FROM assets WHERE upper(code) = upper(?)", rnp)) refuse(`รหัสทรัพย์สิน RNP "${rnp}" ซ้ำกับรหัสในระบบของทรัพย์สินอื่น`);
    const snOwner = serialOwner(a.serial_number);
    if (snOwner) refuse(serialTakenMsg(a.serial_number, snOwner));
    const r = run(
      `INSERT INTO assets (code,rnp_code,title,description,category_id,location_id,holder_id,serial_number,status) VALUES (?,?,?,?,?,?,?,?,'available')`,
      nextAssetCode(a.description), rnp || null, a.title, a.description || null, a.category_id, a.location_id, a.holder_id, a.serial_number || null,
    );
    const id = Number(r.lastInsertRowid);
    logActivity({ assetId: id, actorId: meId, type: "created", message: "สร้างรายการทรัพย์สิน (แอป Android)" });
    if (a.holder_id) logActivity({ assetId: id, actorId: meId, type: "custody", message: `กำหนดผู้ถือครองเป็น ${memberName(a.holder_id)}` });
    return { id, rnp };
  }).immediate();
}

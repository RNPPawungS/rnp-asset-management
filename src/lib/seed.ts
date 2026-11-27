import type Database from "better-sqlite3";

export function seed(db: Database.Database) {
  const tx = db.transaction(() => {
    // Custodians (ผู้ดูแล) are the Administrators who sign in; everyone else is a holder only.
    const d = db.prepare("INSERT INTO departments (name) VALUES (?)");
    const dept = Object.fromEntries(["ฝ่ายไอที", "ฝ่ายการตลาด", "ฝ่ายผลิตสื่อ", "ฝ่ายบัญชี", "ฝ่ายขาย"].map((n) => [n, d.run(n).lastInsertRowid]));
    const sd = db.prepare("INSERT INTO sub_departments (department_id, name) VALUES (?, ?)");
    for (const n of ["IT Support", "Infrastructure"]) sd.run(dept["ฝ่ายไอที"], n);
    const m = db.prepare("INSERT INTO members (name, employee_code, email, position, department_id, role, phone, is_custodian) VALUES (?,?,?,?,?,?,?,?)");
    m.run("ผู้ดูแลระบบ", "EMP-0001", "admin@example.org", "ผู้ดูแลระบบ", dept["ฝ่ายไอที"], "admin", null, 1);
    m.run("สมชาย ใจดี", "EMP-0102", "somchai@example.org", "IT Support", dept["ฝ่ายไอที"], "admin", "081-234-5678", 1);
    m.run("สมหญิง รักงาน", "EMP-0215", "somying@example.org", "Marketing Manager", dept["ฝ่ายการตลาด"], "admin", "089-876-5432", 1);
    m.run("วิชัย มั่นคง", "EMP-0307", "wichai@example.org", "Video Editor", dept["ฝ่ายผลิตสื่อ"], "staff", "086-111-2233", 0);
    m.run("กมล ศรีสุข", "EMP-0412", "kamon@example.org", "Accountant", dept["ฝ่ายบัญชี"], "member", "082-555-0101", 0);
    m.run("ธนา พูนผล", "EMP-0418", "thana@example.org", "Sales Executive", dept["ฝ่ายขาย"], "member", "083-555-0202", 0);

    const c = db.prepare("INSERT INTO categories (name, color, code) VALUES (?,?,?)");
    c.run("คอมพิวเตอร์", "#2563eb", "01");
    c.run("กล้องและอุปกรณ์ถ่ายภาพ", "#db2777", "02");
    c.run("เฟอร์นิเจอร์", "#ca8a04", "03");
    c.run("เครื่องมือ", "#16a34a", "04");
    c.run("ยานพาหนะ", "#7c3aed", "05");

    const t = db.prepare("INSERT INTO tags (name) VALUES (?)");
    ["ประกันยังไม่หมด", "ใช้งานภาคสนาม", "ต้องสอบเทียบ", "ของใหม่"].forEach((x) => t.run(x));

    const l = db.prepare("INSERT INTO locations (name, description, address) VALUES (?,?,?)");
    l.run("สำนักงานใหญ่ ชั้น 3", "ห้องไอทีและคลังอุปกรณ์", "กรุงเทพฯ");
    l.run("ห้องสตูดิโอ", "ห้องถ่ายทำและตัดต่อ", "กรุงเทพฯ");
    l.run("คลังสินค้า บางนา", "คลังเก็บอุปกรณ์ขนาดใหญ่", "บางนา กรุงเทพฯ");

    const a = db.prepare(
      `INSERT INTO assets (code,rnp_code,title,description,category_id,location_id,custodian_id,status,serial_number,value,purchase_date)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    );
    const rows: [string, string, string, string, number, number, number | null, string, string, number, string][] = [
      ["AST-00001", "RNP-IT-2025-01-0001", "MacBook Pro 14\"", "M3 Pro, 18GB RAM", 1, 1, 2, "in_custody", "C02XK1", 72900, "2025-01-15"],
      ["AST-00002", "RNP-IT-2024-01-0045", "Dell Latitude 5440", "สำหรับพนักงานใหม่", 1, 1, null, "available", "DL5440-77", 38900, "2024-11-02"],
      ["AST-00003", "RNP-IT-2025-02-0012", "Sony A7 IV", "กล้อง Mirrorless Full-frame", 2, 2, null, "available", "SN-A7IV-221", 84990, "2025-03-10"],
      ["AST-00004", "RNP-IT-2025-02-0013", "เลนส์ Sony FE 24-70mm GM II", "", 2, 2, null, "available", "SEL2470GM2", 79990, "2025-03-10"],
      ["AST-00005", "RNP-IT-2023-02-0007", "ขาตั้งกล้อง Manfrotto", "", 2, 2, null, "available", "MT190", 6500, "2023-08-20"],
      ["AST-00006", "RNP-IT-2024-03-0102", "เก้าอี้ Ergonomic", "", 3, 1, 3, "in_custody", "", 12900, "2024-02-01"],
      ["AST-00007", "RNP-IT-2022-04-0019", "สว่านไร้สาย Makita", "", 4, 3, null, "maintenance", "MK-DF333", 4500, "2022-06-11"],
      ["AST-00008", "RNP-IT-2021-05-0002", "Toyota Hilux Revo", "รถขนอุปกรณ์", 5, 3, null, "available", "กข-1234", 850000, "2021-09-30"],
    ];
    for (const r of rows) a.run(...r);
    // ผู้ถือครอง: who has the item in hand day to day (custodians can hold assets too).
    db.prepare("UPDATE assets SET holder_id = 2 WHERE id = 1").run();
    db.prepare("UPDATE assets SET holder_id = 5 WHERE id = 2").run();
    db.prepare("UPDATE assets SET holder_id = 3 WHERE id = 6").run();
    db.prepare("UPDATE assets SET holder_id = 6 WHERE id = 8").run();
    db.prepare("INSERT INTO asset_tags VALUES (1,1),(3,2),(3,4),(4,2),(7,3)").run();

    const act = db.prepare("INSERT INTO activities (asset_id, actor_id, type, message) VALUES (?,?,?,?)");
    for (let i = 1; i <= rows.length; i++) act.run(i, 1, "created", "สร้างรายการทรัพย์สิน");
    act.run(1, 1, "custody", "มอบหมายให้ สมชาย ใจดี ดูแล");
    act.run(6, 1, "custody", "มอบหมายให้ สมหญิง รักงาน ดูแล");
    act.run(7, 2, "note", "ส่งซ่อมแบตเตอรี่เสื่อม");

    const sv = db.prepare("INSERT INTO recurring_services (description, vendor, latest_cost, due_date) VALUES (?,?,?,?)");
    sv.run("อินเทอร์เน็ตสำนักงานใหญ่ 1Gbps (รายเดือน)", "AIS Business", 3210, "2026-11-10");
    sv.run("Microsoft 365 Business Standard 25 users (รายปี)", "Microsoft", 98400, "2027-01-15");
    sv.run("ค่าเช่าเครื่องถ่ายเอกสาร (รายเดือน)", "Fuji Business Innovation", 4500, "2026-11-01");
    sv.run("Google Workspace (รายปี)", "Google", 54000, "2027-03-31");
    sv.run("ค่าบำรุงรักษาเครื่องปรับอากาศ (ราย 6 เดือน)", "บจก. แอร์เซอร์วิส", 12840.5, "2026-12-05");
    db.prepare("INSERT INTO service_docs (service_id, url) VALUES (2, 'https://admin.microsoft.com/')").run();
  });
  tx();
}

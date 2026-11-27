CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  employee_code TEXT, -- รหัสพนักงาน
  email TEXT,
  position TEXT, -- ตำแหน่ง (job title)
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL, -- แผนก (master data)
  sub_department_id INTEGER REFERENCES sub_departments(id) ON DELETE SET NULL, -- แผนกย่อย, always one of department_id's
  role TEXT NOT NULL DEFAULT 'member', -- admin | staff | member
  phone TEXT,
  is_custodian INTEGER NOT NULL DEFAULT 0, -- listed in the custodian list (ผู้ดูแล)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);
-- แผนกย่อย: each belongs to one department; names are unique within their department.
CREATE TABLE IF NOT EXISTS sub_departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE (department_id, name)
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#6366f1',
  code TEXT -- เลขหมวด in RNP asset numbers (RNP-IT-2026-<code>-0001), see lib/rnp-code.ts
);
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  address TEXT
);
CREATE TABLE IF NOT EXISTS kits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  rnp_code TEXT, -- organisation's own asset number
  title TEXT NOT NULL,
  description TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  kit_id INTEGER REFERENCES kits(id) ON DELETE SET NULL,
  custodian_id INTEGER REFERENCES members(id) ON DELETE SET NULL, -- ผู้ดูแล (from the custodian list)
  holder_id INTEGER REFERENCES members(id) ON DELETE SET NULL, -- ผู้ถือครอง (any holder)
  status TEXT NOT NULL DEFAULT 'available', -- available | in_custody | checked_out | maintenance | retired
  serial_number TEXT,
  value REAL,
  purchase_date TEXT,
  image TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Earlier system codes of assets whose code was edited, so QR labels printed with the old code still open the asset.
CREATE TABLE IF NOT EXISTS asset_code_aliases (
  code TEXT PRIMARY KEY COLLATE NOCASE,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS asset_tags (
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (asset_id, tag_id)
);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  custodian_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | reserved | ongoing | completed | cancelled
  notes TEXT,
  created_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS booking_assets (
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  PRIMARY KEY (booking_id, asset_id)
);
CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER REFERENCES assets(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  type TEXT NOT NULL, -- note | created | updated | custody | release | checkout | checkin | location | booking
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_act_asset ON activities(asset_id);
CREATE INDEX IF NOT EXISTS idx_assets_status ON assets(status);
-- ค่าบริการ (recurring services): bills that come back on a due date, e.g. internet, software licences.
CREATE TABLE IF NOT EXISTS recurring_services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  description TEXT NOT NULL, -- รายละเอียด
  vendor TEXT, -- ผู้ให้บริการ
  latest_cost REAL, -- ค่าบริการล่าสุด (บาท)
  due_date TEXT, -- กำหนดชำระ (YYYY-MM-DD)
  ref_file TEXT, -- legacy single document, moved to service_docs by migration v4
  ref_file_name TEXT, -- legacy
  ref_url TEXT, -- legacy
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- เอกสารอ้างอิง of a ค่าบริการ: any number of uploaded files and links, each removable on its own.
CREATE TABLE IF NOT EXISTS service_docs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_id INTEGER NOT NULL REFERENCES recurring_services(id) ON DELETE CASCADE,
  file TEXT, -- stored file name in the uploads folder (a file document)
  name TEXT, -- the file's original name, shown to users
  url TEXT, -- a link document (e.g. Google Drive)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_service_docs ON service_docs(service_id);
-- Phones paired with the Android app (แอป Android). The app holds a signed token naming its row
-- here; revoking the row signs that phone out at once.
CREATE TABLE IF NOT EXISTS app_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT,
  revoked_at TEXT
);

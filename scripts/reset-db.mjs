// Deletes the local database so the app re-creates it with demo data on next start.
import fs from "node:fs";
import path from "node:path";
const dir = process.env.DATA_DIR || path.join(process.cwd(), "data");
for (const f of ["assets.db", "assets.db-wal", "assets.db-shm"]) fs.rmSync(path.join(dir, f), { force: true });
console.log("Database removed; demo data will be re-seeded on next start.");

#!/usr/bin/env bash
# Restores a backup made by backup.sh (the current data is backed up first).
#   sudo bash deploy/restore.sh /var/backups/rnp-assets/rnp-assets-YYYYMMDD-HHMMSS.tar.gz
set -euo pipefail
file=${1:?ระบุไฟล์สำรอง เช่น /var/backups/rnp-assets/rnp-assets-20261007-023000.tar.gz}
DATA_DIR=${DATA_DIR:-/var/lib/rnp-assets}
[ -f "$file" ] || { echo "ไม่พบไฟล์ $file"; exit 1; }
bash "$(dirname "$0")/backup.sh"
systemctl stop rnp-assets
rm -f "$DATA_DIR"/assets.db "$DATA_DIR"/assets.db-wal "$DATA_DIR"/assets.db-shm
rm -rf "$DATA_DIR/uploads"
tar -C "$DATA_DIR" -xzf "$file"
chown -R rnpassets:rnpassets "$DATA_DIR"
systemctl start rnp-assets
echo "กู้คืนจาก $file แล้ว"

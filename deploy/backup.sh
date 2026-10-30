#!/usr/bin/env bash
# Backs up the RNP Assets database and uploaded photos; keeps the last 14 days.
#   sudo rnp-assets-backup
set -euo pipefail
DATA_DIR=${DATA_DIR:-/var/lib/rnp-assets}
BACKUP_DIR=${BACKUP_DIR:-/var/backups/rnp-assets}
KEEP_DAYS=${KEEP_DAYS:-14}
[ -f "$DATA_DIR/assets.db" ] || { echo "ไม่พบฐานข้อมูลที่ $DATA_DIR"; exit 0; }
mkdir -p "$BACKUP_DIR"
stamp=$(date +%Y%m%d-%H%M%S)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# .backup takes a consistent copy even while the app is writing.
sqlite3 "$DATA_DIR/assets.db" ".backup '$tmp/assets.db'"
tar -C "$tmp" -czf "$BACKUP_DIR/rnp-assets-$stamp.tar.gz" assets.db -C "$DATA_DIR" uploads
chmod 600 "$BACKUP_DIR/rnp-assets-$stamp.tar.gz"
find "$BACKUP_DIR" -name 'rnp-assets-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
echo "$(date '+%F %T') สำรองแล้ว: $BACKUP_DIR/rnp-assets-$stamp.tar.gz"

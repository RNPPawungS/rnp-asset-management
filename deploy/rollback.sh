#!/usr/bin/env bash
# Switches back to the previous build (the database is left as is).
#   sudo bash deploy/rollback.sh
set -euo pipefail
APP_DIR=/opt/rnp-assets
current=$(readlink -f "$APP_DIR/current")
# Only complete builds (with .next/BUILD_ID) count; a failed build folder is skipped.
previous=$(for r in $(ls -1dt "$APP_DIR"/releases/*); do [ "$r" != "$current" ] && [ -f "$r/.next/BUILD_ID" ] && echo "$r"; done | head -n1 || true)
[ -n "$previous" ] || { echo "ไม่มีเวอร์ชันก่อนหน้าให้ย้อนกลับ"; exit 1; }
ln -sfn "$previous" "$APP_DIR/current.new" && mv -Tf "$APP_DIR/current.new" "$APP_DIR/current"
systemctl restart rnp-assets
echo "ย้อนกลับไปใช้ $(basename "$previous") แล้ว"

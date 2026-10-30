#!/usr/bin/env bash
# Pulls the latest version from GitHub and installs it with install.sh.
#
#   sudo rnp-assets-update            # branch main
#   sudo rnp-assets-update my-branch  # another branch
#   sudo FORCE=1 rnp-assets-update    # reinstall even if nothing changed
#
# The source folder must be a git clone (see "อัปเดตผ่าน GitHub" in DEPLOY.md).
# Everything runs inside main() so bash has read the whole script before git replaces it.
set -euo pipefail

main() {
  local dir branch old new
  dir=$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)
  branch=${1:-main}
  [ "$(id -u)" = 0 ] || { echo "กรุณารันด้วย sudo" >&2; exit 1; }
  [ -d "$dir/.git" ] || { echo "$dir ไม่ใช่ git clone ดูขั้นตอนใน DEPLOY.md หัวข้อ อัปเดตผ่าน GitHub" >&2; exit 1; }
  cd "$dir"

  printf '\n\033[1;33m==> ดึงโค้ดล่าสุดจาก GitHub (%s)\033[0m\n' "$branch"
  git fetch -q origin "$branch"
  old=$(git rev-parse HEAD)
  new=$(git rev-parse FETCH_HEAD)
  if [ "$old" = "$new" ] && [ "${FORCE:-0}" != 1 ]; then
    echo "เป็นเวอร์ชันล่าสุดอยู่แล้ว ($(git log -1 --format='%h %s'))"
    exit 0
  fi
  git checkout -q -B "$branch" FETCH_HEAD
  git reset -q --hard FETCH_HEAD
  git clean -qfd -e DEPLOY-NOW
  git log --format='  %h %s' "$old..$new" 2>/dev/null || true

  bash deploy/install.sh
  echo "ติดตั้งเวอร์ชัน $(git log -1 --format='%h %s') แล้ว"
}

main "$@"
exit

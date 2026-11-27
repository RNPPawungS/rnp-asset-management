#!/usr/bin/env bash
# Installs or updates RNP Assets on Ubuntu 22.04 / 24.04.
#
#   sudo DOMAIN=assets.example.org EMAIL=it@example.org bash deploy/install.sh
#
# Run it from the unpacked source folder. Running it again with newer source updates the app:
# it backs up the data, builds the new version beside the running one, then switches over.
# Settings live in /etc/rnp-assets/rnp-assets.env and are never overwritten.
set -euo pipefail

APP_USER=rnpassets
APP_DIR=/opt/rnp-assets
DATA_DIR=/var/lib/rnp-assets
ENV_DIR=/etc/rnp-assets
ENV_FILE=$ENV_DIR/rnp-assets.env
BACKUP_DIR=/var/backups/rnp-assets
PORT=${PORT:-3000}
DOMAIN=${DOMAIN:-}
EMAIL=${EMAIL:-}
SEED_DEMO=${SEED_DEMO:-0}
ALLOWED_EMAIL_DOMAINS=${ALLOWED_EMAIL_DOMAINS:-}
ADMIN_EMAILS=${ADMIN_EMAILS:-}
KEEP_RELEASES=3
SRC=$(cd "$(dirname "$0")/.." && pwd)

say() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }
has_systemd() { [ -d /run/systemd/system ]; }

[ "$(id -u)" = 0 ] || die "กรุณารันด้วย sudo"
[ -f "$SRC/package.json" ] && [ -f "$SRC/src/lib/schema.sql" ] || die "ไม่พบซอร์สโค้ดที่ $SRC"
. /etc/os-release
[ "${ID:-}" = ubuntu ] || echo "คำเตือน: สคริปต์นี้ทดสอบกับ Ubuntu เท่านั้น (พบ ${PRETTY_NAME:-unknown})"

say "ติดตั้งแพ็กเกจระบบ"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl gnupg build-essential python3 nginx sqlite3
node_major=$(node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/' || true)
if [ -z "$node_major" ] || [ "$node_major" -lt 20 ]; then
  say "ติดตั้ง Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
echo "Node $(node -v), npm $(npm -v)"

say "เตรียมผู้ใช้และโฟลเดอร์"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$APP_DIR" "$APP_DIR/releases" "$DATA_DIR" "$DATA_DIR/uploads"
install -d -m 750 -g "$APP_USER" "$ENV_DIR"
install -d -m 700 "$BACKUP_DIR"

if [ ! -f "$ENV_FILE" ]; then
  say "สร้างไฟล์ตั้งค่า $ENV_FILE"
  public_url="http://${DOMAIN:-$(hostname -I | awk '{print $1}')}"
  [ -n "$DOMAIN" ] && [ -n "$EMAIL" ] && public_url="https://$DOMAIN"
  cat > "$ENV_FILE" <<EOF
# ตั้งค่าระบบ RNP Assets — แก้แล้วสั่ง: sudo systemctl restart rnp-assets
NODE_ENV=production
PORT=$PORT
DATA_DIR=$DATA_DIR
APP_TZ=Asia/Bangkok
# 1 = ใส่ข้อมูลตัวอย่างเมื่อฐานข้อมูลยังว่าง
SEED_DEMO=$SEED_DEMO

# URL จริงของระบบ (ใช้กับ Google redirect URI และลิงก์ใน QR)
PUBLIC_URL=$public_url
AUTH_SECRET=$(openssl rand -base64 32)

# จาก Google Cloud Console > Credentials > OAuth client ID (Web application)
# Authorized redirect URI: $public_url/api/auth/callback/google
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# เข้าสู่ระบบได้เฉพาะอีเมลในโดเมนเหล่านี้เท่านั้น รวมถึงผู้ดูแลระบบ (คั่นด้วย ,) เช่น rnpexpress.co.th
ALLOWED_EMAIL_DOMAINS=$ALLOWED_EMAIL_DOMAINS
# อีเมลที่ได้สิทธิ์ผู้ดูแลระบบ (คั่นด้วย ,)
ADMIN_EMAILS=$ADMIN_EMAILS
GOOGLE_HOSTED_DOMAIN=
AUTH_DEV_LOGIN=0
EOF
fi
chown root:"$APP_USER" "$ENV_FILE"
chmod 640 "$ENV_FILE"

if [ -f "$DATA_DIR/assets.db" ]; then
  say "สำรองข้อมูลก่อนอัปเดต"
  bash "$SRC/deploy/backup.sh"
fi

release="$APP_DIR/releases/$(date +%Y%m%d-%H%M%S)"
say "build เวอร์ชันใหม่ที่ $release"
install -d -o "$APP_USER" -g "$APP_USER" "$release"
# A failed build must not leave a half-built release behind (rollback.sh would pick it up).
# The running version is untouched until the switch below, so it keeps serving users meanwhile.
trap 'rm -rf "$release"; die "build ไม่สำเร็จ: ระบบยังใช้เวอร์ชันเดิมอยู่ ไม่มีอะไรเสียหาย ลองรันใหม่ได้"' ERR
tar -C "$SRC" --exclude=node_modules --exclude=.next --exclude=data --exclude='.env*' --exclude=.git -cf - . | tar -C "$release" -xf -
chown -R "$APP_USER:$APP_USER" "$release"
# Build with a throwaway data folder so the live database is never touched by the build.
# Proxy and CA settings are passed through for networks that need them to reach the npm registry.
sudo -u "$APP_USER" -H --preserve-env=http_proxy,https_proxy,HTTP_PROXY,HTTPS_PROXY,no_proxy,NO_PROXY,NODE_EXTRA_CA_CERTS,npm_config_proxy,npm_config_https_proxy,npm_config_registry bash -c "cd '$release' && npm ci --include=dev --no-audit --no-fund && DATA_DIR='$release/.build-data' SEED_DEMO=0 npm run build && rm -rf '$release/.build-data'"
[ -f "$release/.next/BUILD_ID" ] || false
trap - ERR

say "สลับไปใช้เวอร์ชันใหม่"
ln -sfn "$release" "$APP_DIR/current.new" && mv -Tf "$APP_DIR/current.new" "$APP_DIR/current"
install -m 644 "$SRC/deploy/rnp-assets.service" /etc/systemd/system/rnp-assets.service
install -m 755 "$SRC/deploy/backup.sh" /usr/local/bin/rnp-assets-backup
printf '30 2 * * * root /usr/local/bin/rnp-assets-backup >> /var/log/rnp-assets-backup.log 2>&1\n' > /etc/cron.d/rnp-assets
if has_systemd; then
  systemctl daemon-reload
  systemctl enable rnp-assets >/dev/null
  systemctl restart rnp-assets
else
  echo "ไม่พบ systemd: เริ่มระบบเองด้วย  cd $APP_DIR/current && set -a && . $ENV_FILE && npx next start -H 127.0.0.1 -p $PORT"
fi
# Keep the newest releases for rollback, and drop any half-built one an older script left behind.
for r in "$APP_DIR"/releases/*; do [ -f "$r/.next/BUILD_ID" ] || [ "$r" = "$release" ] || rm -rf "$r"; done
ls -1dt "$APP_DIR"/releases/* | tail -n +$((KEEP_RELEASES + 1)) | xargs -r rm -rf

say "ตั้งค่า nginx"
# Keep an existing HTTPS config (from certbot or deploy/selfsigned.sh) so updates don't drop HTTPS.
if grep -qs ssl_certificate /etc/nginx/sites-available/rnp-assets; then
  echo "ใช้ค่า nginx เดิมที่มี HTTPS อยู่แล้ว"
else
  sed -e "s/__SERVER_NAME__/${DOMAIN:-_}/" -e "s/__PORT__/$PORT/" "$SRC/deploy/nginx.conf" > /etc/nginx/sites-available/rnp-assets
  [ -f /proc/net/if_inet6 ] || sed -i '/listen \[::\]/d' /etc/nginx/sites-available/rnp-assets
fi
ln -sfn /etc/nginx/sites-available/rnp-assets /etc/nginx/sites-enabled/rnp-assets
[ -z "$DOMAIN" ] && rm -f /etc/nginx/sites-enabled/default
nginx -t
if has_systemd; then systemctl reload nginx || systemctl restart nginx; else nginx -s reload 2>/dev/null || nginx; fi
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 'Nginx Full' >/dev/null; fi

if [ -n "$DOMAIN" ] && [ -n "$EMAIL" ] && [ ! -d "/etc/letsencrypt/live/$DOMAIN" ] && ! grep -qs ssl_certificate /etc/nginx/sites-available/rnp-assets; then
  say "ขอใบรับรอง HTTPS จาก Let's Encrypt"
  apt-get install -y -q certbot python3-certbot-nginx
  certbot --nginx -d "$DOMAIN" -m "$EMAIL" --agree-tos --redirect -n || echo "ขอ HTTPS ไม่สำเร็จ ตรวจว่า DNS ของ $DOMAIN ชี้มาที่เครื่องนี้แล้ว จากนั้นรันสคริปต์นี้อีกครั้ง"
fi

say "รอระบบเริ่มทำงาน"
for _ in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/login" || true)
  [ "$code" = 200 ] && break
  sleep 1
done
[ "${code:-}" = 200 ] && echo "ระบบทำงานแล้ว" || echo "ระบบยังไม่ตอบ ดู log ด้วย: journalctl -u rnp-assets -n 50"

# The APK behind the web's download QR is built by deploy/build-apk.sh. Once one has been published,
# rebuild it whenever the app's source changed, so phones never download an outdated app.
if [ -f /var/www/rnp-assets/rnp-assets.apk ]; then
  say "อัปเดตแอป Android (APK)"
  if ! ONLY_IF_CHANGED=1 bash "$SRC/deploy/build-apk.sh"; then
    echo "คำเตือน: build แอป Android ไม่สำเร็จ เว็บอัปเดตแล้ว แต่ไฟล์ APK ยังเป็นเวอร์ชันเดิม ลองรัน: sudo bash deploy/build-apk.sh"
  fi
fi

url=$(grep '^PUBLIC_URL=' "$ENV_FILE" | cut -d= -f2-)
cat <<EOF

เสร็จแล้ว เปิดใช้งานที่: $url
- ไฟล์ตั้งค่า:  $ENV_FILE  (กรอก GOOGLE_CLIENT_ID / SECRET / ADMIN_EMAILS แล้ว sudo systemctl restart rnp-assets)
- ข้อมูล:       $DATA_DIR  (สำรองทุกวัน 02:30 ไปที่ $BACKUP_DIR)
- ดู log:       journalctl -u rnp-assets -f
EOF
grep -q '^ALLOWED_EMAIL_DOMAINS=$' "$ENV_FILE" && echo "คำเตือน: ยังไม่ได้จำกัดโดเมนอีเมล (ALLOWED_EMAIL_DOMAINS) ใครที่ผู้ดูแลเพิ่มอีเมลไว้จะเข้าได้ทุกโดเมน"
grep -q '^GOOGLE_CLIENT_ID=$' "$ENV_FILE" && echo "ยังไม่ได้กรอก GOOGLE_CLIENT_ID: จะยังเข้าสู่ระบบไม่ได้จนกว่าจะตั้งค่า Google"
exit 0

#!/usr/bin/env bash
# Issues a self-signed HTTPS certificate for internal use and switches nginx to HTTPS.
#
#   sudo bash deploy/selfsigned.sh                 # asset.rnpexpress.co.th, IP of this machine
#   sudo DOMAIN=asset.example.org IP=10.0.0.5 bash deploy/selfsigned.sh
#
# The certificate is valid for 825 days (the longest Apple devices accept) and carries
# CA:TRUE so Android will let users install it as a trusted CA. Running it again keeps the
# existing certificate; renew with RENEW=1 (then hand out the new one and rebuild the Android app).
set -euo pipefail
DOMAIN=${DOMAIN:-asset.rnpexpress.co.th}
IP=${IP:-$(hostname -I | awk '{print $1}')}
PORT=$(grep -s '^PORT=' /etc/rnp-assets/rnp-assets.env | cut -d= -f2-)
PORT=${PORT:-3000}
DIR=/etc/ssl/rnp-assets
PUBLIC_DIR=/var/www/rnp-assets
[ "$(id -u)" = 0 ] || { echo "กรุณารันด้วย sudo" >&2; exit 1; }

install -d -m 755 "$DIR" "$PUBLIC_DIR"
if [ -f "$DIR/asset.crt" ] && [ -f "$DIR/asset.key" ] && [ "${RENEW:-0}" != 1 ]; then
  echo "ใช้ใบรับรองเดิม (ออกใหม่ด้วย RENEW=1)"
else
  openssl req -x509 -newkey rsa:2048 -sha256 -days 825 -nodes \
    -keyout "$DIR/asset.key" -out "$DIR/asset.crt" \
    -subj "/C=TH/O=RNP Express/CN=$DOMAIN" \
    -addext "subjectAltName=DNS:$DOMAIN,IP:$IP" \
    -addext "basicConstraints=critical,CA:TRUE" \
    -addext "keyUsage=critical,digitalSignature,keyEncipherment,keyCertSign" \
    -addext "extendedKeyUsage=serverAuth" 2>/dev/null
  chmod 600 "$DIR/asset.key"
fi
# Public copies that phones and PCs can download: the certificate, and the Android app once built.
install -m 644 "$DIR/asset.crt" "$PUBLIC_DIR/rnp-assets-ca.crt"

cat > /etc/nginx/sites-available/rnp-assets <<NGINX
# Managed by deploy/selfsigned.sh (install.sh leaves HTTPS configs alone)
server {
    listen 80;
    server_name $DOMAIN $IP;
    location = /rnp-assets-ca.crt { alias $PUBLIC_DIR/rnp-assets-ca.crt; default_type application/x-x509-ca-cert; }
    location = /rnp-assets.apk { alias $PUBLIC_DIR/rnp-assets.apk; default_type application/vnd.android.package-archive; }
    location / { return 301 https://$DOMAIN\$request_uri; }
}
server {
    listen 443 ssl http2;
    server_name $DOMAIN;
    ssl_certificate     $DIR/asset.crt;
    ssl_certificate_key $DIR/asset.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 12m;
    location = /rnp-assets.apk { alias $PUBLIC_DIR/rnp-assets.apk; default_type application/vnd.android.package-archive; }
    location /_next/static/ {
        proxy_pass http://127.0.0.1:$PORT;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-Host \$host;
    }
}
NGINX
ln -sfn /etc/nginx/sites-available/rnp-assets /etc/nginx/sites-enabled/rnp-assets
nginx -t
if [ -d /run/systemd/system ]; then systemctl reload nginx; else nginx -s reload; fi
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 'Nginx Full' >/dev/null; fi

cat <<MSG

เสร็จแล้ว: https://$DOMAIN  (ใบรับรองหมดอายุ $(openssl x509 -in "$DIR/asset.crt" -noout -enddate | cut -d= -f2))
- ไฟล์ใบรับรองสำหรับติดตั้งในเครื่องผู้ใช้: $PUBLIC_DIR/rnp-assets-ca.crt
  หรือดาวน์โหลดจาก http://$IP/rnp-assets-ca.crt
- DNS ใน AD: A record $DOMAIN -> $IP
MSG

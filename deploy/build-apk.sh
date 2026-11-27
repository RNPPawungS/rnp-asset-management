#!/usr/bin/env bash
# Builds the native Android app (APK) on this server and publishes it for phones to download.
#
#   sudo bash deploy/build-apk.sh
#   sudo ONLY_IF_CHANGED=1 bash deploy/build-apk.sh   # skip when the app hasn't changed since the last build
#
# install.sh (and so update.sh) runs it with ONLY_IF_CHANGED=1 once an APK has been published, so a
# server update also replaces the APK that the web's download QR serves.
#
# The app talks to https://$DOMAIN/api/app/* and trusts this server's certificate (bundled into
# the app), so run it again after renewing the certificate. Phones sign in by scanning the QR on
# the web's "แอป Android" page (/app). The signing key is created once in /etc/rnp-assets and must
# be kept: phones only accept updates signed with the same key.
set -euo pipefail
DOMAIN=${DOMAIN:-asset.rnpexpress.co.th}
CERT=${CERT:-/etc/ssl/rnp-assets/asset.crt}
KEYSTORE=${KEYSTORE:-/etc/rnp-assets/android-release.jks}
VERSION_CODE=${VERSION_CODE:-$(date +%y%m%d%H)}
VERSION_NAME=${VERSION_NAME:-2.0.$VERSION_CODE}
PUBLIC_DIR=${PUBLIC_DIR:-/var/www/rnp-assets}
SRC=$(cd "$(dirname "$0")/.." && pwd)
APP=$SRC/android
SDK=/usr/lib/android-sdk
TOOLS=$SDK/build-tools/debian
JAR=$SDK/platforms/android-23/android.jar
# ZXing reads the QR codes from the camera (Debian package libzxing-core-java).
ZXING=${ZXING:-/usr/share/java/core.jar}
# Fingerprint of the app's source, this script, the certificate and the domain: tells whether the published APK is stale.
STAMP=${STAMP:-/etc/rnp-assets/android-apk.sha256}
src_hash() { (cd "$SRC" && find android deploy/build-apk.sh -type f -print0 | sort -z | xargs -0 sha256sum; cat "$CERT"; echo "$DOMAIN") | sha256sum | cut -d' ' -f1; }

[ "$(id -u)" = 0 ] || { echo "กรุณารันด้วย sudo" >&2; exit 1; }
[ -f "$CERT" ] || { echo "ไม่พบใบรับรอง $CERT (รัน deploy/selfsigned.sh ก่อน)" >&2; exit 1; }
HASH=$(src_hash)
if [ "${ONLY_IF_CHANGED:-0}" = 1 ] && [ -f "$PUBLIC_DIR/rnp-assets.apk" ] && [ "$(cat "$STAMP" 2>/dev/null)" = "$HASH" ]; then
  echo "แอป Android เป็นเวอร์ชันล่าสุดอยู่แล้ว ไม่ต้อง build ใหม่"
  exit 0
fi

if [ ! -f "$JAR" ] || ! command -v javac >/dev/null || [ ! -x "$TOOLS/dx" ] || [ ! -f "$ZXING" ]; then
  echo "==> ติดตั้งเครื่องมือ build Android"
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange default-jdk-headless libzxing-core-java
fi

if [ ! -f "$KEYSTORE" ]; then
  echo "==> สร้างกุญแจเซ็นแอป $KEYSTORE (สำรองไฟล์นี้และ ${KEYSTORE%.jks}.pass ไว้ด้วย)"
  install -d -m 750 "$(dirname "$KEYSTORE")"
  openssl rand -hex 24 > "${KEYSTORE%.jks}.pass"
  chmod 600 "${KEYSTORE%.jks}.pass"
  keytool -genkeypair -keystore "$KEYSTORE" -storetype PKCS12 -alias rnp-assets -keyalg RSA -keysize 3072 \
    -validity 10000 -dname "CN=RNP Express, O=RNP Express, C=TH" \
    -storepass "$(cat "${KEYSTORE%.jks}.pass")" >/dev/null 2>&1
  chmod 600 "$KEYSTORE"
fi

W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
echo "==> build แอปเวอร์ชัน $VERSION_NAME สำหรับ https://$DOMAIN"
cp -r "$APP/res" "$W/res"
mkdir -p "$W/res/raw" && cp "$CERT" "$W/res/raw/server.crt"
cat > "$W/res/values/strings.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">RNP Assets</string>
    <string name="base_url">https://$DOMAIN</string>
</resources>
XML
sed -e "s/android:versionCode=\"[0-9]*\"/android:versionCode=\"$VERSION_CODE\"/" \
    -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"$VERSION_NAME\"/" "$APP/AndroidManifest.xml" > "$W/AndroidManifest.xml"
mkdir -p "$W/gen" "$W/classes" "$W/src"
cp -r "$APP/src/." "$W/src/"
cat > "$W/src/th/co/rnpexpress/assets/BuildInfo.java" <<JAVA
package th.co.rnpexpress.assets;
final class BuildInfo { static final String VERSION = "$VERSION_NAME"; }
JAVA

"$TOOLS/aapt" package -f -m -J "$W/gen" -M "$W/AndroidManifest.xml" -S "$W/res" -I "$JAR" -F "$W/app.unsigned.apk"
javac -nowarn -source 8 -target 8 -Xlint:-options -encoding UTF-8 -bootclasspath "$JAR" -classpath "$ZXING" -d "$W/classes" \
  $(find "$W/src" "$W/gen" -name '*.java')
"$TOOLS/dx" --dex --min-sdk-version=24 --output="$W/classes.dex" "$W/classes" "$ZXING"
(cd "$W" && "$TOOLS/aapt" add app.unsigned.apk classes.dex >/dev/null)
"$TOOLS/zipalign" -f -p 4 "$W/app.unsigned.apk" "$W/app.aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-key-alias rnp-assets --ks-pass "file:${KEYSTORE%.jks}.pass" \
  --out "$W/rnp-assets.apk" "$W/app.aligned.apk"
apksigner verify "$W/rnp-assets.apk"

install -d -m 755 "$PUBLIC_DIR"
install -m 644 "$W/rnp-assets.apk" "$PUBLIC_DIR/rnp-assets.apk"
install -m 644 "$CERT" "$PUBLIC_DIR/rnp-assets-ca.crt"
install -d -m 750 "$(dirname "$STAMP")"
echo "$HASH" > "$STAMP"
if ! grep -qs "rnp-assets.apk" /etc/nginx/sites-available/rnp-assets; then
  echo "==> เพิ่มลิงก์ดาวน์โหลดแอปใน nginx"
  DOMAIN=$DOMAIN bash "$SRC/deploy/selfsigned.sh" >/dev/null
fi
IP=$(hostname -I | awk '{print $1}')
cat <<MSG

เสร็จแล้ว: แอปเวอร์ชัน $VERSION_NAME
- เชื่อมต่อแอป: เปิด https://$DOMAIN/app บนคอมพิวเตอร์ แล้วสแกน QR ด้วยแอป
- ไฟล์:        $PUBLIC_DIR/rnp-assets.apk
- ดาวน์โหลด:  http://$IP/rnp-assets.apk  หรือ https://$DOMAIN/rnp-assets.apk
- กุญแจเซ็นแอป: $KEYSTORE (ต้องเก็บไว้ ใช้เซ็นทุกเวอร์ชันถัดไป)
MSG

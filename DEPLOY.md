# ติดตั้งบนเซิร์ฟเวอร์ Ubuntu

สคริปต์ `deploy/install.sh` ติดตั้งทุกอย่างในคำสั่งเดียว และใช้คำสั่งเดิมนี้สำหรับอัปเดตเวอร์ชันด้วย
ทดสอบแล้วบน Ubuntu 24.04 (ควรใช้ได้กับ 22.04)

## สิ่งที่ต้องมี
- เครื่อง Ubuntu 22.04 หรือ 24.04 อย่างน้อย 1 vCPU, RAM 1 GB (แนะนำ 2 GB), ดิสก์ว่าง 5 GB
- สิทธิ์ `sudo` และอินเทอร์เน็ตออกได้ (ดาวน์โหลด Node.js และแพ็กเกจ npm)
- ชื่อโดเมนที่ชี้มายังเครื่องนี้ เช่น `asset.rnpexpress.co.th`
  - Google OAuth ไม่รับ redirect URI ที่เป็น IP ตรง ๆ จึงต้องมีโดเมนจึงจะล็อกอินด้วย Google ได้
  - ถ้าเครื่องเปิดออกอินเทอร์เน็ตได้ (พอร์ต 80/443) ระบบจะขอใบรับรอง HTTPS ให้อัตโนมัติ
  - ถ้าเป็นเครื่องภายในองค์กรที่ไม่มีทางเข้าจากภายนอก ให้ตัด `EMAIL=` ออกตอนติดตั้ง แล้วติดตั้งใบรับรองขององค์กรใน nginx เอง

## ตั้ง DNS ก่อนติดตั้ง
โดเมน `rnpexpress.co.th` ใช้ DNS ของ Cloudflare ให้เพิ่ม record ใน Cloudflare ก่อนรันสคริปต์:

| Type | Name | Content | Proxy status |
| --- | --- | --- | --- |
| A | `asset` | IP สาธารณะของเครื่อง Ubuntu | DNS only (เมฆสีเทา) ระหว่างติดตั้ง |

- ตรวจว่าใช้ได้แล้วด้วย `dig +short asset.rnpexpress.co.th` ต้องได้ IP ของเครื่อง
- หลังติดตั้งและได้ HTTPS แล้ว จะเปิด Proxied (เมฆสีส้ม) ก็ได้ โดยตั้ง SSL/TLS ของ Cloudflare เป็น **Full (strict)**
- ถ้าใช้งานภายในบริษัทเท่านั้น ดูหัวข้อ "ใช้งานภายในบริษัทผ่าน DNS ของ AD" ด้านล่าง

## ติดตั้งครั้งแรก
```bash
# 1) คัดลอกโฟลเดอร์ซอร์สโค้ดไปที่เซิร์ฟเวอร์ เช่น
scp -r asset-management user@server:~/
# 2) บนเซิร์ฟเวอร์
cd ~/asset-management
sudo DOMAIN=asset.rnpexpress.co.th EMAIL=it@rnpexpress.co.th ALLOWED_EMAIL_DOMAINS=rnpexpress.co.th ADMIN_EMAILS=you@rnpexpress.co.th bash deploy/install.sh
```
สคริปต์จะ:
1. ติดตั้ง Node.js 22, nginx, sqlite3 และเครื่องมือ build
2. สร้างผู้ใช้ระบบ `rnpassets` ซึ่งเป็นผู้ใช้เดียวที่แอปรันด้วย
3. สร้างไฟล์ตั้งค่า `/etc/rnp-assets/rnp-assets.env` พร้อมสุ่ม `AUTH_SECRET` ให้
4. build แอปไว้ที่ `/opt/rnp-assets/releases/<เวลา>` และชี้ `/opt/rnp-assets/current` ไปยังเวอร์ชันนั้น
5. ติดตั้ง service `rnp-assets` (systemd) ซึ่งเริ่มเองเมื่อเปิดเครื่องและรีสตาร์ตเองถ้าหยุดทำงาน
6. ตั้ง nginx เป็น reverse proxy (อัปโหลดรูปได้สูงสุด 12 MB) และขอ HTTPS จาก Let's Encrypt
7. ตั้งเวลาสำรองข้อมูลทุกวันเวลา 02:30

ระบบจริงจะเริ่มด้วยฐานข้อมูลว่าง ถ้าต้องการข้อมูลตัวอย่างไว้ทดลองใช้ ให้ใส่ `SEED_DEMO=1` ตอนติดตั้งครั้งแรก

## ตั้งค่า Google Login
1. ใน [Google Cloud Console](https://console.cloud.google.com/) สร้าง OAuth client ID แบบ *Web application*
   - Authorized redirect URI: `https://asset.rnpexpress.co.th/api/auth/callback/google`
2. แก้ไฟล์ตั้งค่า:
   ```bash
   sudo nano /etc/rnp-assets/rnp-assets.env
   ```
   กรอก `GOOGLE_CLIENT_ID` และ `GOOGLE_CLIENT_SECRET` (ค่า `ALLOWED_EMAIL_DOMAINS` และ `ADMIN_EMAILS` ถูกใส่ให้ตอนติดตั้งแล้ว)
3. `sudo systemctl restart rnp-assets`
4. ผู้ดูแลที่อยู่ใน `ADMIN_EMAILS` ล็อกอินได้ทันทีแม้ฐานข้อมูลยังว่าง

## ใช้งานภายในบริษัทผ่าน DNS ของ AD
เครื่องไม่ต้องเปิดออกอินเทอร์เน็ต แต่ยังต้องมี HTTPS เพราะ Google Login ไม่รับ http

1. DNS ใน AD: ถ้ามี zone `rnpexpress.co.th` ให้เพิ่ม A record `asset` ชี้ไป IP ภายใน ถ้าไม่มี ให้สร้าง zone `asset.rnpexpress.co.th` แล้วใส่ A record ที่ตัว zone (ชื่อว่าง) เพื่อไม่กระทบชื่ออื่นของบริษัท
2. HTTPS ผ่าน Cloudflare DNS challenge (ไม่มี A record สาธารณะ ต่ออายุอัตโนมัติ) ใช้ API Token สิทธิ์ Zone › DNS › Edit เฉพาะ rnpexpress.co.th:
   ```bash
   sudo apt install -y python3-certbot-dns-cloudflare
   sudo install -d -m 700 /root/.secrets
   echo 'dns_cloudflare_api_token = <TOKEN>' | sudo tee /root/.secrets/cloudflare.ini
   sudo chmod 600 /root/.secrets/cloudflare.ini
   sudo certbot certonly --dns-cloudflare --dns-cloudflare-credentials /root/.secrets/cloudflare.ini -d asset.rnpexpress.co.th -m it@rnpexpress.co.th --agree-tos -n
   sudo certbot install --nginx --cert-name asset.rnpexpress.co.th --redirect
   ```
3. ผลที่ตามมา: ล็อกอิน Google ได้ถ้าเครื่องผู้ใช้ออกอินเทอร์เน็ตได้, สแกน QR ด้วยมือถือได้เฉพาะบน Wi-Fi บริษัทหรือ VPN

### ทางเลือก: ใบรับรองแบบ self-signed (ไม่ต้องใช้ Cloudflare)
```bash
sudo bash deploy/selfsigned.sh            # หรือระบุเอง: sudo DOMAIN=... IP=... bash deploy/selfsigned.sh
```
- ออกใบรับรองอายุ 825 วันไว้ที่ `/etc/ssl/rnp-assets/` และตั้ง nginx เป็น HTTPS (http เปลี่ยนเส้นทางไป https ให้เอง)
- ทุกเครื่องที่ใช้งานต้องติดตั้งใบรับรองนี้เป็น Trusted Root ก่อน ไม่อย่างนั้นเบราว์เซอร์จะขึ้นคำเตือน ดาวน์โหลดได้ที่ `http://<IP เครื่อง>/rnp-assets-ca.crt`
  - Windows ใน domain: แจกผ่าน GPO › Computer Configuration › Policies › Windows Settings › Security Settings › Public Key Policies › Trusted Root Certification Authorities › Import
  - Android: Settings › Security › Encryption & credentials › Install a certificate › CA certificate
  - iPhone/iPad: เปิดไฟล์ใน Safari › Settings › Profile Downloaded › Install แล้วเปิด Settings › General › About › Certificate Trust Settings
- รันซ้ำได้โดยใบรับรองเดิมไม่เปลี่ยน ต่ออายุก่อนหมดอายุด้วย `sudo RENEW=1 bash deploy/selfsigned.sh` แล้วแจกใบใหม่ให้ทุกเครื่องและ build แอป Android ใหม่
- `install.sh` จะไม่เขียนทับค่า nginx ที่มี HTTPS อยู่แล้ว อัปเดตเวอร์ชันได้ตามปกติ

## แอป Android (APK)
แอปแบบ native (ไม่ใช้ WebView) เมนูและหน้าตาเหมือนเวอร์ชันมือถือ `/mobile` คือ หน้าหลัก, ทรัพย์สิน, สแกน (กล้อง QR), การจอง, เพิ่มเติม ดึงข้อมูลผ่าน API `/api/app/*` แนวตั้งเท่านั้น และเชื่อเฉพาะใบรับรองของเซิร์ฟเวอร์นี้ (ฝังไว้ในแอปตอน build) build บนเซิร์ฟเวอร์ได้เลย (หลังอัปเดตระบบเป็นเวอร์ชันที่มีหน้า `/app` แล้ว):
```bash
sudo bash deploy/build-apk.sh
```
- ครั้งแรกจะติดตั้งเครื่องมือ build (รวม `libzxing-core-java` สำหรับอ่าน QR) และสร้างกุญแจเซ็นแอปไว้ที่ `/etc/rnp-assets/android-release.jks` กับ `.pass` ต้องสำรองสองไฟล์นี้ไว้ ถ้าหายจะอัปเดตแอปทับของเดิมไม่ได้
- ไฟล์แอปอยู่ที่ `http://<IP เครื่อง>/rnp-assets.apk` และหน้า **แอป Android** (`/app`) บนเว็บมี QR สำหรับดาวน์โหลด
- ติดตั้งบนมือถือ: เปิดลิงก์ APK แล้วอนุญาต "ติดตั้งแอปที่ไม่รู้จัก" ใช้ชื่อแพ็กเกจเดิม จึงติดตั้งทับแอปเวอร์ชัน WebView เดิมได้เลย
- **เข้าสู่ระบบ (pair กับเว็บ)** แบบเดียวกับแอป RNP Packing check: เปิดเว็บบนคอมพิวเตอร์ เข้าเมนู **แอป Android** แล้วกด "สแกน QR เพื่อเชื่อมต่อ" ในแอปและส่องที่ QR บนจอ (QR ใช้ได้ครั้งเดียว ภายใน 10 นาที, การเชื่อมต่ออยู่ได้ 180 วัน)
  - ทางเลือก: ปุ่ม "เข้าสู่ระบบผ่านเบราว์เซอร์" ในแอป จะเปิด `/app/login` ใน Chrome ของมือถือ ล็อกอิน Google แล้วกด "เปิดแอป RNP Assets" (ต้องติดตั้งใบรับรองของเซิร์ฟเวอร์ในมือถือก่อน)
  - หน้า **แอป Android** แสดงมือถือที่เชื่อมต่อแล้วทุกเครื่อง กด "ยกเลิกการเชื่อมต่อ" เมื่อมือถือหาย แอปในเครื่องนั้นจะออกจากระบบทันที ผู้ที่ถูกนำออกจากรายชื่อผู้ดูแลก็จะใช้แอปไม่ได้ทันทีเช่นกัน
- ในแอปทำได้: ค้นหา/ดูทรัพย์สิน, เพิ่มบันทึก, เปลี่ยนผู้ถือครอง, มอบหมาย/รับคืนผู้ดูแล, ยืนยันการจอง/เช็คเอาท์/เช็คอิน/ยกเลิก, สแกน QR ป้ายทรัพย์สิน, สลับภาษา TH/EN ส่วนเพิ่ม/แก้ไขทรัพย์สิน สร้างการจอง และข้อมูลหลักอื่น ๆ แอปจะเปิดเว็บเวอร์ชันเต็มในเบราว์เซอร์
- อัปเดตแอป: หลัง build ครั้งแรกแล้ว ทุกครั้งที่อัปเดตระบบ (`install.sh` / `rnp-assets-update` / DEPLOY-NOW) จะ build APK ใหม่ให้เองเมื่อโค้ดแอปเปลี่ยน แล้วติดตั้งทับในมือถือ หรือรันคำสั่งด้านบนเองก็ได้ (เลขเวอร์ชันเพิ่มเอง) ต้อง build ใหม่ทุกครั้งที่ต่ออายุใบรับรอง

## อัปเดตเป็นเวอร์ชันใหม่
คัดลอกซอร์สโค้ดเวอร์ชันใหม่ไปที่เซิร์ฟเวอร์ แล้วรันคำสั่งเดิม:
```bash
sudo bash deploy/install.sh
```
สคริปต์จะสำรองข้อมูลก่อน build เวอร์ชันใหม่แยกไว้ แล้วจึงสลับไปใช้ ไฟล์ตั้งค่าเดิมไม่ถูกแก้ และเก็บ 3 เวอร์ชันล่าสุดไว้สำหรับย้อนกลับ

ย้อนกลับไปเวอร์ชันก่อนหน้า (ข้อมูลไม่ถูกแตะ):
```bash
sudo bash deploy/rollback.sh
```

### อัปเดตผ่าน GitHub (แนะนำ)
ซอร์สโค้ดอยู่ที่ private repo `milosatanz/rnp-asset-management` แก้โค้ดกับ Claude แล้ว Claude push ขึ้น GitHub จากนั้นเซิร์ฟเวอร์ดึงเวอร์ชันล่าสุดมาติดตั้งเองด้วย `deploy/update.sh` (fetch, ถ้ามีเวอร์ชันใหม่ค่อยรัน `install.sh` ซึ่งสำรองข้อมูล, build และสลับเวอร์ชันเหมือนเดิม) ไฟล์ตั้งค่าอยู่ที่ `/etc/rnp-assets` จึงไม่ถูกแตะ

ตั้งค่าครั้งเดียวบนเซิร์ฟเวอร์ (ในฐานะ root)
1. สร้าง deploy key (อ่านได้อย่างเดียว) ให้เซิร์ฟเวอร์ แล้วแสดง public key:
   ```bash
   apt-get install -y git && mkdir -p /root/.ssh && chmod 700 /root/.ssh
   ssh-keygen -t ed25519 -N '' -C rnp-asset-server -f /root/.ssh/github_rnp
   cat /root/.ssh/github_rnp.pub
   ```
2. บน GitHub เปิด repo › Settings › Deploy keys › Add deploy key วางบรรทัดจากข้อ 1 (ไม่ต้องติ๊ก Allow write access)
3. ให้ SSH ไป GitHub ผ่านพอร์ต 443 (เผื่อ firewall บริษัทปิดพอร์ต 22) แล้วทดสอบ ต้องเห็นข้อความ `successfully authenticated`:
   ```bash
   printf 'Host github.com\n  HostName ssh.github.com\n  Port 443\n  User git\n  IdentityFile /root/.ssh/github_rnp\n' >> /root/.ssh/config
   chmod 600 /root/.ssh/config
   ssh -o StrictHostKeyChecking=accept-new -T git@github.com
   ```
4. clone ไว้แทนโฟลเดอร์ซอร์สเดิม (ของเดิมเก็บไว้ที่ `.old`) แล้วสร้างคำสั่งลัด และอัปเดตตัวเฝ้า `DEPLOY-NOW` ถ้าเปิดใช้อยู่:
   ```bash
   mv /root/asset-management /root/asset-management.old
   git clone git@github.com:milosatanz/rnp-asset-management.git /root/asset-management
   ln -sf /root/asset-management/deploy/update.sh /usr/local/bin/rnp-assets-update
   install -m 644 /root/asset-management/deploy/rnp-assets-deploy.* /etc/systemd/system/ && systemctl daemon-reload
   FORCE=1 rnp-assets-update   # ติดตั้งเวอร์ชันจาก GitHub ครั้งแรก
   ```

อัปเดตทุกครั้ง เลือกทางใดทางหนึ่ง
- SSH เข้าเซิร์ฟเวอร์แล้วรัน `sudo rnp-assets-update` (ถ้าไม่มีอะไรเปลี่ยนจะจบทันที, `sudo FORCE=1 rnp-assets-update` เพื่อติดตั้งซ้ำ)
- จาก PC ที่ต่อ VPN: `powershell -ExecutionPolicy Bypass -File deploy\deploy.ps1` สคริปต์จะเห็นว่าเซิร์ฟเวอร์เป็น git clone แล้วสั่งดึงจาก GitHub ให้ หรือให้ Claude สั่งรันผ่าน Remote Control บน PC
- ใน WinSCP สร้างไฟล์ว่าง `DEPLOY-NOW` ใน `/root/asset-management` ตัวเฝ้าจะดึงจาก GitHub แล้วติดตั้งให้ (log ที่ `/var/log/rnp-assets-deploy.log`)

หลังเปลี่ยนมาใช้ GitHub แล้ว อย่าแก้หรืออัปโหลดไฟล์ทับใน `/root/asset-management` โดยตรง เพราะ `update.sh` จะคืนไฟล์ให้ตรงกับ GitHub ทุกครั้ง ย้อนกลับเวอร์ชันยังใช้ `rollback.sh` ได้ตามเดิม

### อัปเดตจาก PC Windows ผ่าน VPN (ส่งไฟล์จาก PC โดยตรง)
`deploy/deploy.ps1` แพ็กซอร์สโค้ดบน PC ส่งไปเซิร์ฟเวอร์ด้วย scp แล้วรัน `install.sh` ให้ในคำสั่งเดียว ใช้ ssh/scp/tar ที่มากับ Windows 10/11 อยู่แล้ว

ตั้งค่าครั้งเดียว
1. บน PC (PowerShell) สร้างกุญแจ SSH กด Enter ผ่านทุกคำถาม (ไม่ตั้งรหัสผ่าน) แล้วแสดง public key:
   ```powershell
   New-Item -ItemType Directory -Force $env:USERPROFILE\.ssh | Out-Null
   ssh-keygen -t ed25519 -f $env:USERPROFILE\.ssh\rnp_asset
   Get-Content $env:USERPROFILE\.ssh\rnp_asset.pub
   ```
2. บนเซิร์ฟเวอร์ในฐานะ root นำบรรทัด `ssh-ed25519 ...` จากข้อ 1 มาใส่:
   ```bash
   mkdir -p /root/.ssh && chmod 700 /root/.ssh
   echo 'ssh-ed25519 AAAA...วางทั้งบรรทัด... rnp' >> /root/.ssh/authorized_keys
   chmod 600 /root/.ssh/authorized_keys
   ```
3. บน PC เพิ่มชื่อย่อ `rnp-asset` แล้วทดสอบ (ต้องเข้าได้โดยไม่ถามรหัสผ่าน):
   ```powershell
   Add-Content $env:USERPROFILE\.ssh\config "Host rnp-asset`n  HostName 10.80.0.99`n  User root`n  IdentityFile ~/.ssh/rnp_asset`n"
   ssh rnp-asset hostname
   ```

อัปเดตทุกครั้ง (ต่อ VPN ก่อน) จากโฟลเดอร์ซอร์สบน PC:
```powershell
powershell -ExecutionPolicy Bypass -File deploy\deploy.ps1
```
ซอร์สเดิมบนเซิร์ฟเวอร์จะถูกเก็บไว้ที่ `/root/asset-management.prev` ส่วนตัวแอปย้อนกลับได้ด้วย `rollback.sh` ตามเดิม

### ทางเลือก: อัปโหลดไฟล์เองด้วย WinSCP แล้วให้เซิร์ฟเวอร์ติดตั้งเอง
ใช้ [WinSCP](https://winscp.net/) แบบ SFTP (ลากวางไฟล์เหมือน FTP แต่ใช้ SSH key ชุดเดียวกับด้านบน ไม่ต้องเปิด FTP หรือ Samba เพิ่มบนเซิร์ฟเวอร์)

ตั้งค่าครั้งเดียวบนเซิร์ฟเวอร์ (ในฐานะ root):
```bash
cd /root/asset-management
install -m 644 deploy/rnp-assets-deploy.path deploy/rnp-assets-deploy.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now rnp-assets-deploy.path
```
ใน WinSCP: New Site › SFTP, Host `10.80.0.99`, User `root` › Advanced › SSH › Authentication › Private key file เลือก `%USERPROFILE%\.ssh\rnp_asset` (WinSCP จะแปลงเป็น .ppk ให้)

อัปเดตทุกครั้ง:
1. อัปโหลดไฟล์ที่เปลี่ยนไปทับใน `/root/asset-management` (หรือใช้ Commands › Synchronize จากโฟลเดอร์บน PC)
2. สร้างไฟล์ว่างชื่อ `DEPLOY-NOW` ใน `/root/asset-management` (คลิกขวา › New › File) เซิร์ฟเวอร์จะลบไฟล์นี้แล้วรัน `install.sh` ให้เองภายในไม่กี่วินาที
3. ดูผลได้ที่ `/var/log/rnp-assets-deploy.log` (เปิดใน WinSCP ได้) ใช้เวลา build ราว 1-3 นาที

## สำรองและกู้คืนข้อมูล
ข้อมูลทั้งหมดอยู่ที่ `/var/lib/rnp-assets` (ฐานข้อมูล `assets.db` และรูปใน `uploads/`)
```bash
sudo rnp-assets-backup                       # สำรองทันที -> /var/backups/rnp-assets/
sudo bash deploy/restore.sh /var/backups/rnp-assets/rnp-assets-YYYYMMDD-HHMMSS.tar.gz
```
ไฟล์สำรองเก็บไว้ 14 วัน ควรคัดลอกออกไปเก็บนอกเครื่องเป็นระยะ (เช่น NAS หรือ Google Drive ขององค์กร)
`restore.sh` จะสำรองข้อมูลปัจจุบันไว้อีกชุดก่อนกู้คืนทุกครั้ง

## คำสั่งที่ใช้บ่อย
| งาน | คำสั่ง |
| --- | --- |
| ดูสถานะ | `systemctl status rnp-assets` |
| ดู log | `journalctl -u rnp-assets -f` |
| รีสตาร์ต | `sudo systemctl restart rnp-assets` |
| ทดสอบ nginx | `sudo nginx -t && sudo systemctl reload nginx` |
| ต่ออายุ HTTPS | อัตโนมัติ (certbot timer) ตรวจด้วย `sudo certbot renew --dry-run` |

## ตำแหน่งไฟล์
| ไฟล์ | ใช้ทำอะไร |
| --- | --- |
| `/etc/rnp-assets/rnp-assets.env` | ตั้งค่าทั้งหมด (อ่านได้เฉพาะ root และ rnpassets) |
| `/opt/rnp-assets/current` | โค้ดเวอร์ชันที่ใช้อยู่ |
| `/var/lib/rnp-assets` | ฐานข้อมูลและรูปภาพ |
| `/var/backups/rnp-assets` | ไฟล์สำรอง |
| `/etc/nginx/sites-available/rnp-assets` | ตั้งค่า nginx |
| `/etc/systemd/system/rnp-assets.service` | service ของแอป |
| `/etc/ssl/rnp-assets/` | ใบรับรอง self-signed (ถ้าใช้) |
| `/var/www/rnp-assets/` | ไฟล์ให้ดาวน์โหลด: ใบรับรองและแอป Android |
| `/etc/rnp-assets/android-release.jks` | กุญแจเซ็นแอป Android (ต้องสำรอง) |

## หมายเหตุ
- ถ้าเครือข่ายต้องผ่าน proxy ให้ export `https_proxy` (และ `NODE_EXTRA_CA_CERTS` ถ้ามีใบรับรองขององค์กร) ก่อนรันสคริปต์ สคริปต์จะส่งค่าเหล่านี้ต่อให้ขั้นตอน `npm ci`
- SQLite เหมาะกับผู้ใช้พร้อมกันหลักสิบถึงหลักร้อยคน ถ้าองค์กรใหญ่กว่านั้นควรย้ายไป PostgreSQL ในอนาคต

## พิมพ์ฉลากออก Brother P-touch D450
ใช้ไดรเวอร์เครื่องพิมพ์ของ Brother อย่างเดียว ไม่ต้องติดตั้งหรือเปิด P-touch Editor ตั้งค่าครั้งเดียวต่อ PC ที่ต่อเครื่องพิมพ์:

1. ต่อ D450 กับ PC ด้วยสาย USB แล้วติดตั้ง Printer Driver ของ PT-D450 จาก [support.brother.com](https://support.brother.com/)
2. Windows › Printers & scanners › Brother PT-D450 › Printing preferences ตั้งขนาดกระดาษให้ตรงกับเทปในเครื่อง (18 หรือ 12 mm)
3. ในระบบ ติ๊กเลือกทรัพย์สิน กด "พิมพ์ฉลาก Brother D450" เลือกความกว้างเทปและความยาว แล้วกดพิมพ์
4. ครั้งแรกในหน้าต่างพิมพ์ของ Chrome/Edge ให้เลือกเครื่อง Brother PT-D450 ระยะขอบ "ไม่มี" ขนาด 100% และลองพิมพ์ 1 ดวงก่อน

D450 ใช้คันตัดเทปแบบกดเอง และรับเทปกว้างสุด 18 mm

### (ไม่บังคับ) กดพิมพ์แล้วออกเครื่องเลย ไม่ขึ้นหน้าต่างพิมพ์
ตั้ง D450 เป็นเครื่องพิมพ์เริ่มต้นของ Windows แล้วสร้างทางลัดแยกสำหรับงานพิมพ์ฉลาก (ทุกอย่างที่สั่งพิมพ์จากหน้าต่างนี้จะออกเครื่องพิมพ์เริ่มต้น จึงไม่ควรใช้พิมพ์เอกสาร A4):

```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing --user-data-dir="%LOCALAPPDATA%\RNPLabels" https://asset.rnpexpress.co.th/assets
```

# ส่งซอร์สโค้ดจากเครื่องนี้ (Windows ที่ต่อ VPN) ไปติดตั้งบนเซิร์ฟเวอร์ผ่าน SSH
#   powershell -ExecutionPolicy Bypass -File deploy\deploy.ps1
#   powershell -ExecutionPolicy Bypass -File deploy\deploy.ps1 -Server root@10.80.0.99
# ค่าเริ่มต้นใช้ Host "rnp-asset" จาก %USERPROFILE%\.ssh\config (ดู DEPLOY.md)
param(
  [string]$Server = "rnp-asset",
  [string]$RemoteDir = "/root/asset-management"
)
$ErrorActionPreference = "Stop"

# ถ้าเซิร์ฟเวอร์เป็น git clone แล้ว (ดู "อัปเดตผ่าน GitHub" ใน DEPLOY.md) ให้ดึงเวอร์ชันล่าสุดจาก GitHub แทนการส่งไฟล์จากเครื่องนี้
ssh $Server "test -d $RemoteDir/.git"
if ($LASTEXITCODE -eq 0) {
  Write-Host "==> เซิร์ฟเวอร์ใช้ GitHub แล้ว: ดึงเวอร์ชันล่าสุดจาก GitHub แล้วติดตั้ง" -ForegroundColor Yellow
  ssh -t $Server "sudo bash $RemoteDir/deploy/update.sh"
  if ($LASTEXITCODE -ne 0) { throw "อัปเดตไม่สำเร็จ ดูข้อความด้านบน ย้อนกลับได้ด้วย: ssh $Server sudo bash $RemoteDir/deploy/rollback.sh" }
  Write-Host "==> เสร็จแล้ว" -ForegroundColor Green
  exit 0
}
$src = Split-Path -Parent $PSScriptRoot
$name = "rnp-assets-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".tar.gz"
$archive = Join-Path $env:TEMP $name

Write-Host "==> แพ็กซอร์สโค้ดจาก $src" -ForegroundColor Yellow
tar -czf $archive --exclude=node_modules --exclude=.next --exclude=data --exclude=.git --exclude=.env --exclude=.env.local --exclude=screenshots --exclude=*.tsbuildinfo -C $src .
if ($LASTEXITCODE -ne 0) { throw "แพ็กไฟล์ไม่สำเร็จ" }

Write-Host "==> ส่งไฟล์ไปที่ $Server" -ForegroundColor Yellow
scp $archive "${Server}:/tmp/$name"
if ($LASTEXITCODE -ne 0) { throw "ส่งไฟล์ไม่สำเร็จ ตรวจว่าต่อ VPN แล้วและ ssh $Server เข้าได้" }
Remove-Item $archive

# แตกไฟล์เป็นโฟลเดอร์ใหม่ เก็บของเดิมไว้ที่ .prev แล้วรัน install.sh (สำรองข้อมูล, build, สลับเวอร์ชัน)
$remote = "set -e; d=$RemoteDir; rm -rf `$d.new; mkdir -p `$d.new; tar -xzf /tmp/$name -C `$d.new; rm -f /tmp/$name; " +
  "find `$d.new -name '*.sh' -exec sed -i 's/\r`$//' {} +; rm -rf `$d.prev; if [ -d `$d ]; then mv `$d `$d.prev; fi; mv `$d.new `$d; " +
  "cd `$d; sudo bash deploy/install.sh"
Write-Host "==> ติดตั้งบนเซิร์ฟเวอร์" -ForegroundColor Yellow
ssh -t $Server $remote
if ($LASTEXITCODE -ne 0) { throw "ติดตั้งไม่สำเร็จ ดูข้อความด้านบน ย้อนกลับได้ด้วย: ssh $Server sudo bash $RemoteDir/deploy/rollback.sh" }
Write-Host "==> เสร็จแล้ว" -ForegroundColor Green

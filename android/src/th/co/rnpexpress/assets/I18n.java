package th.co.rnpexpress.assets;

import java.util.HashMap;

/**
 * The app's words in Thai (the default) or English, picked with the TH | EN switch like the web.
 * Texts are written in Thai in the code, as on the web, and looked up here for English; the
 * English comes from the web's dictionary (src/lib/i18n/en.ts) so both say the same thing.
 * Data from the server (labels, messages, dates) arrives already in the chosen language.
 */
final class I18n {
    private static final HashMap<String, String> EN = new HashMap<String, String>();
    private static String lang = "th";

    static void setLang(String l) { lang = "en".equals(l) ? "en" : "th"; }

    static String lang() { return lang; }

    static String t(String th) {
        if ("en".equals(lang)) {
            String en = EN.get(th);
            if (en != null) return en;
        }
        int i = th.indexOf("@@"); // "สถานที่@@plural": context for the English word only
        return i > 0 ? th.substring(0, i) : th;
    }

    static {
        EN.put("ระบบจะออกรหัสทรัพย์สินและ QR ให้อัตโนมัติ", "The asset code and QR are generated automatically");
        EN.put("เช่น MacBook Pro 14 นิ้ว", "e.g. MacBook Pro 14-inch");
        EN.put("ชื่อทรัพย์สิน *", "Asset name *");
        EN.put("หมวดหมู่", "Category");
        EN.put("ปีที่จัดทำ (ค.ศ.)", "Year (A.D.)");
        EN.put("รหัสทรัพย์สิน RNP", "RNP asset code");
        EN.put("เลือกหมวดหมู่และปี ระบบจะกรอกเลขลำดับถัดไปให้", "Pick a category and year to fill in the next running number");
        EN.put("หมายเลขซีเรียล", "Serial number");
        EN.put("สถานที่", "Location");
        EN.put("กรุณาระบุชื่อทรัพย์สิน", "Please enter the asset name");
        EN.put("{n} รายการ", "{n} items");
        EN.put("กรุณาเลือกจากรายชื่อ", "Please pick someone from the list");
        EN.put("การจอง / ยืม-คืน", "Bookings / Check-out");
        EN.put("การจอง", "Bookings");
        EN.put("การจองที่กำลังดำเนินการ", "Active bookings");
        EN.put("การจองที่เกี่ยวข้อง", "Related bookings");
        EN.put("ความเคลื่อนไหวล่าสุด", "Recent activity");
        EN.put("ค้นหาชื่อ รหัส RNP ซีเรียล ผู้ถือครอง...", "Search name, RNP code, serial, holder...");
        EN.put("สแกนบาร์โค้ด/QR ด้วยเครื่อง handheld หรือพิมพ์รหัส แตะไอคอนกล้องเพื่อสแกนด้วยกล้อง", "Scan the barcode/QR with the handheld or type the code. Tap the camera icon to scan with the camera");
        EN.put("เปิดกล้องเพื่อสแกน", "Open camera to scan");
        EN.put("ค้นหาด้วยรหัสหรือ S/N", "Look up by code or S/N");
        EN.put("รหัส RNP, รหัสในระบบ หรือ S/N เช่น RNP-IT-2026-01-0001, SAM-0001", "RNP code, system code or S/N, e.g. RNP-IT-2026-01-0001, SAM-0001");
        EN.put("พิมพ์ได้ทั้งรหัสทรัพย์สิน RNP, รหัสในระบบ (SAM-xxxx) และหมายเลขซีเรียล (S/N) ไม่ต้องสนใจตัวพิมพ์เล็กใหญ่", "Type the RNP asset code, the system code (SAM-xxxx) or the serial number (S/N); case doesn't matter.");
        EN.put("กดปุ่มด้านล่าง แล้วสแกน QR บนหน้าจอด้วยเครื่อง handheld หรือกล้อง", "Tap the button below and scan the QR on the screen with the handheld or the camera");
        EN.put("สแกน QR บนหน้า \"แอป Android\" ของเว็บด้วยเครื่อง handheld หรือแตะไอคอนกล้องเพื่อสแกนด้วยกล้อง", "Scan the QR on the web's \"Android app\" page with the handheld, or tap the camera icon to scan with the camera");
        EN.put("QR สำหรับเชื่อมต่อ", "Pairing QR");
        EN.put("เชื่อมต่อ", "Connect");
        EN.put("สแกน QR สำหรับเชื่อมต่อแอป", "Scan the app pairing QR");
        EN.put("ปิดกล้อง", "Close camera");
        EN.put("ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตการใช้กล้อง หรือพิมพ์รหัสด้านบน", "Couldn't open the camera. Allow camera access, or type the code above.");
        EN.put("จอง", "Book");
        EN.put("ซ่อมบำรุง", "Maintenance");
        EN.put("ดูทั้งหมด", "View all");
        EN.put("ดูประวัติทั้งหมด", "Show full history");
        EN.put("ถูกยืมออก", "Checked out");
        EN.put("ทรัพย์สิน", "Assets");
        EN.put("ทรัพย์สินทั้งหมด", "Total assets");
        EN.put("บันทึก", "Save");
        EN.put("บันทึกผู้ถือครอง", "Save holder");
        EN.put("บันทึกและประวัติ", "Notes & history");
        EN.put("ผู้ดูแล (Custody)", "Custody");
        EN.put("ผู้ถือครอง", "Holder");
        EN.put("ผู้ยืม:", "Borrower:");
        EN.put("พร้อมใช้งาน", "Available");
        EN.put("พิมพ์ชื่อหรือรหัสพนักงานเพื่อค้นหา", "Type a name or employee ID to search");
        EN.put("ภาษา", "Language");
        EN.put("มอบหมายให้ดูแล", "Assign custodian");
        EN.put("ยกเลิก", "Cancel");
        EN.put("ยังไม่มีการจอง", "No bookings yet");
        EN.put("ยังไม่มีความเคลื่อนไหว", "No activity yet");
        EN.put("ยังไม่มีทรัพย์สินในการจองนี้", "No assets in this booking yet");
        EN.put("รับคืน / กำลังยืม", "Returns / On loan");
        EN.put("รับคืน", "Release");
        EN.put("รายละเอียด", "Details");
        EN.put("สร้างการจอง", "New booking");
        EN.put("สวัสดี", "Hello");
        EN.put("สิ้นสุด", "End");
        EN.put("สแกน QR", "Scan QR");
        EN.put("ออกจากระบบ", "Sign out");
        EN.put("เปิดดู", "Open");
        EN.put("เปิดในเวอร์ชันเต็ม", "Open in full version");
        EN.put("เพิ่มบันทึก เช่น ส่งซ่อม, ตรวจสภาพแล้ว...", "Add a note, e.g. sent for repair, inspected...");
        EN.put("เพิ่มบันทึก", "Add note");
        EN.put("เพิ่มเติม", "More");
        EN.put("เริ่ม", "Start");
        EN.put("เลือกจากรายชื่อผู้ดูแล", "Pick from the custodian list");
        EN.put("เวอร์ชันเต็ม", "Full version");
        EN.put("แก้ไข", "Edit");
        EN.put("แก้ไขรายการในเวอร์ชันเต็ม", "Edit items in full version");
        EN.put("แสดงเพิ่ม ({n} รายการที่เหลือ)", "Show more ({n} remaining)");
        EN.put("ไม่พบทรัพย์สินที่ตรงกับการค้นหา", "No assets match your search");
        EN.put("ไม่พบรายชื่อที่ตรงกับ \"{q}\"", "No one matches \"{q}\"");
        EN.put("ไม่มีการจองในรายการนี้", "No bookings in this list");
        EN.put("— ไม่ระบุ —", "— Not set —");
        EN.put("หน้าหลัก", "Home");
        EN.put("สแกน", "Scan");
        EN.put("เพิ่มทรัพย์สิน", "Add asset");
        EN.put("ค่าบริการ", "Recurring Service");
        EN.put("ผู้ถือครอง@@plural", "Holders");
        EN.put("สถานที่@@plural", "Locations");
        EN.put("เปิดเวอร์ชันเต็ม", "Open full version");
        EN.put("QR นี้ไม่ใช่ QR สำหรับเชื่อมต่อแอป", "This isn't the QR for connecting the app");
        EN.put("กรุณาเชื่อมต่อแอปใหม่", "Please connect the app again");
        EN.put("ยกเลิกการเชื่อมต่อ (ออกจากระบบ)", "Disconnect (sign out)");
        EN.put("ยืนยัน", "Confirm");
        EN.put("ลองอีกครั้ง", "Try again");
        EN.put("สแกน QR เพื่อเชื่อมต่อ", "Scan QR to connect");
        EN.put("ออกจากระบบและยกเลิกการเชื่อมต่อมือถือเครื่องนี้? ต้องสแกน QR จากหน้าเว็บอีกครั้งเพื่อเข้าใช้งาน", "Sign out and disconnect this phone? You'll need to scan the QR on the web page again to use the app");
        EN.put("เกิดข้อผิดพลาด", "Something went wrong");
        EN.put("เข้าสู่ระบบผ่านเบราว์เซอร์", "Sign in with the browser");
        EN.put("เชื่อมต่อระบบไม่ได้ ตรวจว่าเชื่อมต่อ Wi-Fi ของบริษัทหรือ VPN อยู่", "Can't reach the system. Check that you're on the company Wi-Fi or VPN");
        EN.put("เชื่อมต่อแล้ว เข้าสู่ระบบเป็น {name}", "Connected. Signed in as {name}");
        EN.put("เชื่อมต่อแอปกับระบบ", "Connect the app");
        EN.put("เซิร์ฟเวอร์ผิดพลาด", "Server error");
        EN.put("เซิร์ฟเวอร์ยังไม่รองรับแอปนี้ (ต้องอัปเดตเว็บเป็นเวอร์ชันล่าสุด)", "The server doesn't support this app yet (update the web app to the latest version)");
        EN.put("เปิดเว็บ RNP Assets บนคอมพิวเตอร์ แล้วเข้าสู่ระบบ", "Open the RNP Assets website on a computer and sign in");
        EN.put("แอปเชื่อมต่ออยู่แล้ว ถ้าจะเปลี่ยนบัญชี ให้ยกเลิกการเชื่อมต่อที่เมนู \"เพิ่มเติม\" ก่อน", "The app is already connected. To switch accounts, disconnect under \"More\" first");
        EN.put("ใช้เมื่อเปิดแอปบนมือถือเครื่องเดียวกับที่จะเข้าสู่ระบบ", "Use this when signing in on this same phone");
        EN.put("ใบรับรองของเซิร์ฟเวอร์ไม่ตรงกับแอป กรุณาติดตั้งแอปเวอร์ชันล่าสุด", "The server's certificate doesn't match the app. Please install the latest app version");
        EN.put("ไปที่เมนู \"แอป Android\"", "Go to the \"Android app\" menu");
        EN.put("ไม่พบเบราว์เซอร์ในเครื่อง", "No browser found on this phone");
        EN.put("ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตการใช้กล้อง", "Can't open the camera. Please allow camera access");
    }
}

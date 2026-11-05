import { NextResponse } from "next/server";
import { baseUrl } from "@/lib/qr";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST() {
  const res = NextResponse.redirect(`${await baseUrl()}/login?ok=${encodeURIComponent("ออกจากระบบแล้ว")}`, 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}

/** Reached only when an existing session no longer passes the sign-in rules (email domain, administrators only). */
export async function GET() {
  const msg = "บัญชีนี้ไม่ได้รับอนุญาตให้เข้าใช้งาน (เฉพาะผู้ดูแลที่ใช้อีเมลขององค์กร)";
  const res = NextResponse.redirect(`${await baseUrl()}/login?err=${encodeURIComponent(msg)}`, 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}

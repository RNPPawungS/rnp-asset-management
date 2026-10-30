import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { all, get } from "@/lib/db";
import { ROLES, bookingDisplayStatus, fmtDateTime } from "@/lib/util";
import { AssetList } from "@/components/asset-table";
import { BookingStatus, Field, Flash } from "@/components/ui";
import { deleteMember, saveMember } from "../../actions";

export default async function HolderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const m = get<any>("SELECT * FROM members WHERE id=?", Number(id));
  if (!m) notFound();
  const held = all<any>("SELECT a.*, c.name custodian FROM assets a LEFT JOIN members c ON c.id=a.custodian_id WHERE a.holder_id=? ORDER BY a.title", m.id);
  const cared = all<any>("SELECT * FROM assets WHERE custodian_id=? ORDER BY title", m.id);
  const bookings = all<any>("SELECT * FROM bookings WHERE custodian_id=? ORDER BY start_at DESC LIMIT 20", m.id);
  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><Link href="/members" className="hover:underline">ผู้ถือครอง</Link> / {m.name}</div>
      <Flash sp={sp} />
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          {m.employee_code && <div className="font-mono text-sm text-zinc-500">{m.employee_code}</div>}
          <h1 className="text-2xl font-semibold">{m.name}</h1>
          <p className="text-sm text-zinc-500">
            {ROLES[m.role]}{m.is_custodian ? " · ผู้ดูแลทรัพย์สิน" : ""} · {m.department || "-"} · {m.email || "-"}{m.phone ? ` · ${m.phone}` : ""}
          </p>
        </div>
        {held.length > 0
          ? <span className="max-w-56 text-right text-xs text-zinc-500">ลบได้เมื่อไม่มีทรัพย์สินที่ถือครองแล้ว (ตอนนี้ {held.length} รายการ)</span>
          : <form action={deleteMember}><input type="hidden" name="id" value={m.id} /><ConfirmButton message={`ลบ ${m.name} ออกจากรายชื่อผู้ถือครอง?`}>ลบผู้ถือครอง</ConfirmButton></form>}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card">
            <div className="border-b border-zinc-100 px-5 py-3 font-semibold">ทรัพย์สินที่ถือครอง ({held.length})</div>
            <AssetList assets={held} />
          </div>
          <div className="card">
            <div className="border-b border-zinc-100 px-5 py-3 font-semibold">ทรัพย์สินที่ดูแล / ยืมอยู่ ({cared.length})</div>
            <AssetList assets={cared} />
          </div>
          <div className="card">
            <div className="border-b border-zinc-100 px-5 py-3 font-semibold">ประวัติการจอง</div>
            <ul className="divide-y divide-zinc-100">
              {bookings.map((b) => (
                <li key={b.id}><Link href={`/bookings/${b.id}`} className="flex items-center justify-between px-5 py-3 text-sm hover:bg-zinc-50">
                  <span><b>{b.name}</b><span className="block text-xs text-zinc-500">{fmtDateTime(b.start_at)} → {fmtDateTime(b.end_at)}</span></span>
                  <BookingStatus status={bookingDisplayStatus(b)} />
                </Link></li>
              ))}
              {bookings.length === 0 && <li className="px-5 py-6 text-center text-sm text-zinc-500">ยังไม่มีการจอง</li>}
            </ul>
          </div>
        </div>
        <form action={saveMember} className="card h-fit space-y-3 p-5">
          <h2 className="font-semibold">แก้ไขข้อมูล</h2>
          <input type="hidden" name="id" value={m.id} />
          <Field label="รหัสพนักงาน"><input name="employee_code" defaultValue={m.employee_code ?? ""} className="input font-mono" /></Field>
          <Field label="ชื่อ-นามสกุล"><input name="name" defaultValue={m.name} required className="input" /></Field>
          <Field label="แผนก"><input name="department" defaultValue={m.department ?? ""} className="input" /></Field>
          <Field label="เบอร์โทร"><input name="phone" defaultValue={m.phone ?? ""} className="input" /></Field>
          <Field label="อีเมล"><input name="email" defaultValue={m.email ?? ""} className="input" /></Field>
          <Field label="บทบาทในระบบ">
            <select name="role" className="input" defaultValue={m.role}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_custodian" defaultChecked={!!m.is_custodian} className="accent-orange-600" /> อยู่ในรายชื่อผู้ดูแล</label>
          <button className="btn-secondary w-full">บันทึก</button>
        </form>
      </div>
    </>
  );
}

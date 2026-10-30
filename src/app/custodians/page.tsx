import Link from "next/link";
import { all } from "@/lib/db";
import { fmtMoney } from "@/lib/util";
import { Empty, Field, Flash, PageHeader } from "@/components/ui";
import { addCustodian, removeCustodian } from "../actions";

export default async function Custodians({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const custodians = all<any>(
    `SELECT m.*, COUNT(a.id) n, COALESCE(SUM(a.value), 0) v FROM members m
     LEFT JOIN assets a ON a.custodian_id = m.id AND a.status = 'in_custody'
     WHERE m.is_custodian = 1 GROUP BY m.id ORDER BY m.name`,
  );
  const others = all<any>("SELECT * FROM members WHERE is_custodian = 0 ORDER BY name");
  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><Link href="/members" className="hover:underline">ผู้ถือครอง</Link> / รายชื่อผู้ดูแล</div>
      <PageHeader title="รายชื่อผู้ดูแล" subtitle="ข้อมูลหลัก · ผู้ถือครองที่รับผิดชอบดูแลทรัพย์สินได้ (ถือครองทรัพย์สินเองได้ด้วย) ใช้ในฟอร์มทรัพย์สินและปุ่มมอบหมายผู้ดูแล" />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card overflow-x-auto lg:col-span-2">
          <table className="min-w-full divide-y divide-zinc-100">
            <thead className="bg-zinc-50">
              <tr><th className="th">รหัสพนักงาน</th><th className="th">ผู้ดูแล</th><th className="th">แผนก</th><th className="th">เบอร์โทร</th><th className="th text-right">ดูแลอยู่</th><th className="th"></th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {custodians.map((m) => (
                <tr key={m.id} className="hover:bg-zinc-50">
                  <td className="td whitespace-nowrap font-mono text-xs">{m.employee_code || "-"}</td>
                  <td className="td"><Link href={`/members/${m.id}`} className="font-medium hover:underline">{m.name}</Link><div className="text-xs text-zinc-500">{m.email || "-"}</div></td>
                  <td className="td">{m.department || "-"}</td>
                  <td className="td whitespace-nowrap">{m.phone || "-"}</td>
                  <td className="td text-right">
                    <Link href={`/assets?custodian=${m.id}`} className="hover:underline">{m.n} รายการ</Link>
                    {m.n > 0 && <div className="text-xs text-zinc-500">{fmtMoney(m.v)}</div>}
                  </td>
                  <td className="td text-right">
                    <form action={removeCustodian}>
                      <input type="hidden" name="id" value={m.id} />
                      <button className="btn-secondary btn-sm">นำออก</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {custodians.length === 0 && <Empty>ยังไม่มีผู้ดูแล เพิ่มได้จากแบบฟอร์มด้านขวา</Empty>}
        </div>
        <div className="space-y-6">
          {others.length > 0 && (
            <form action={addCustodian} className="card space-y-3 p-5">
              <h2 className="font-semibold">เพิ่มจากผู้ถือครองที่มีอยู่</h2>
              <select name="member_id" required className="input" defaultValue="">
                <option value="" disabled>เลือกผู้ถือครอง</option>
                {others.map((m) => <option key={m.id} value={m.id}>{m.employee_code ? `${m.employee_code} · ` : ""}{m.name}{m.department ? ` (${m.department})` : ""}</option>)}
              </select>
              <button className="btn-primary w-full">เพิ่มเป็นผู้ดูแล</button>
            </form>
          )}
          <form action={addCustodian} className="card space-y-3 p-5">
            <h2 className="font-semibold">เพิ่มผู้ดูแลใหม่</h2>
            <p className="text-xs text-zinc-500">จะถูกเพิ่มเป็นผู้ถือครองด้วยโดยอัตโนมัติ</p>
            <Field label="รหัสพนักงาน"><input name="employee_code" className="input font-mono" /></Field>
            <Field label="ชื่อ-นามสกุล *"><input name="name" required className="input" /></Field>
            <Field label="แผนก"><input name="department" className="input" /></Field>
            <Field label="เบอร์โทร"><input name="phone" className="input" /></Field>
            <Field label="อีเมล" hint="ใส่อีเมล Google ขององค์กร ถ้าต้องการให้เข้าสู่ระบบได้ด้วย"><input name="email" type="email" className="input" /></Field>
            <button className="btn-primary w-full">เพิ่มผู้ดูแล</button>
          </form>
        </div>
      </div>
    </>
  );
}

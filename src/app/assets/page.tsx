import Link from "next/link";
import { all } from "@/lib/db";
import { ASSET_STATUS, fmtMoney } from "@/lib/util";
import { AssetStatus, CategoryBadge, Flash, PageHeader, Thumb } from "@/components/ui";
import { QuickFilter } from "@/components/quick-filter-client";

const FILTERS = ["q", "status", "category", "location", "holder", "custodian", "tag"] as const;

export default async function Assets({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  // Every asset is rendered once; the quick filter below hides rows as the user types or picks,
  // so nothing needs Enter or a page reload. URL params only set the starting filter.
  const assets = all<any>(
    `SELECT a.*, c.name cat, c.color, l.name loc,
       m.name custodian, m.employee_code custodian_code, h.name holder, h.employee_code holder_code,
       (SELECT GROUP_CONCAT(t.name, ', ') FROM asset_tags at JOIN tags t ON t.id=at.tag_id WHERE at.asset_id=a.id) tags,
       (SELECT ',' || GROUP_CONCAT(at.tag_id) || ',' FROM asset_tags at WHERE at.asset_id=a.id) tag_ids
     FROM assets a LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN locations l ON l.id=a.location_id
     LEFT JOIN members m ON m.id=a.custodian_id LEFT JOIN members h ON h.id=a.holder_id
     ORDER BY a.id DESC`,
  );
  const categories = all<any>("SELECT * FROM categories ORDER BY name");
  const locations = all<any>("SELECT * FROM locations ORDER BY name");
  const tags = all<any>("SELECT * FROM tags ORDER BY name");
  const holders = all<any>("SELECT * FROM members ORDER BY name");
  const custodians = holders.filter((m) => m.is_custodian);
  const person = (m: any) => `${m.employee_code ? `${m.employee_code} · ` : ""}${m.name}`;
  const searchText = (a: any) =>
    [a.title, a.code, a.rnp_code, a.serial_number, a.description, a.cat, a.loc, a.tags,
      a.holder, a.holder_code, a.custodian, a.custodian_code].filter(Boolean).join(" ").toLowerCase();
  const qs = new URLSearchParams(FILTERS.filter((k) => sp[k]).map((k) => [k, sp[k]])).toString();

  return (
    <>
      <PageHeader
        title="ทรัพย์สิน"
        subtitle={`${assets.length} รายการ`}
        actions={<>
          <Link href="/assets/import" className="btn-secondary">นำเข้า CSV</Link>
          <a id="export-link" href={`/api/export?${qs}`} className="btn-secondary">ส่งออก CSV</a>
          <Link href="/assets/new" className="btn-primary">+ เพิ่มทรัพย์สิน</Link>
        </>}
      />
      <Flash sp={sp} />
      <form id="asset-filter" className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4" role="search">
        <div className="relative lg:col-span-2">
          <input
            id="asset-q" name="q" type="search" defaultValue={sp.q} autoComplete="off"
            placeholder="ค้นหาทันที: ชื่อ รหัส RNP ซีเรียล ผู้ถือครอง ผู้ดูแล รหัสพนักงาน..."
            className="input pl-9"
          />
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400">🔍</span>
        </div>
        <select name="status" defaultValue={sp.status ?? ""} className="input" aria-label="สถานะ">
          <option value="">ทุกสถานะ</option>
          {Object.entries(ASSET_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
        <select name="category" defaultValue={sp.category ?? ""} className="input" aria-label="หมวดหมู่">
          <option value="">ทุกหมวดหมู่</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="location" defaultValue={sp.location ?? ""} className="input" aria-label="สถานที่">
          <option value="">ทุกสถานที่</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <select name="holder" defaultValue={sp.holder ?? ""} className="input" aria-label="ผู้ถือครอง">
          <option value="">ทุกผู้ถือครอง</option>
          {holders.map((m) => <option key={m.id} value={m.id}>{person(m)}</option>)}
        </select>
        <select name="custodian" defaultValue={sp.custodian ?? ""} className="input" aria-label="ผู้ดูแล">
          <option value="">ทุกผู้ดูแล / ผู้ยืม</option>
          {holders.map((m) => <option key={m.id} value={m.id}>{person(m)}{m.is_custodian ? "" : " (ผู้ยืม)"}</option>)}
        </select>
        <div className="flex gap-2">
          <select name="tag" defaultValue={sp.tag ?? ""} className="input" aria-label="แท็ก">
            <option value="">ทุกแท็ก</option>
            {tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button type="reset" className="btn-secondary whitespace-nowrap">ล้าง</button>
        </div>
      </form>

      <form id="labels" action="/labels" />
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-2 text-sm text-zinc-500">
          <span>แสดง <b id="asset-count" className="text-zinc-800">{assets.length}</b> จาก {assets.length} รายการ · เลือกรายการเพื่อพิมพ์ป้าย QR</span>
          <button form="labels" className="btn-secondary btn-sm">🖨️ พิมพ์ป้าย QR</button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-100">
            <thead className="bg-zinc-50">
              <tr>
                <th className="th w-8"></th>
                <th className="th">รหัส RNP</th>
                <th className="th">ทรัพย์สิน</th>
                <th className="th">สถานะ</th>
                <th className="th">หมวดหมู่</th>
                <th className="th">สถานที่</th>
                <th className="th">ผู้ถือครอง</th>
                <th className="th">ผู้ดูแล / ผู้ยืม</th>
                <th className="th text-right">มูลค่า</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {assets.map((a) => (
                <tr
                  key={a.id} className="hover:bg-zinc-50" data-row=""
                  data-search={searchText(a)} data-status={a.status} data-category={a.category_id ?? ""}
                  data-location={a.location_id ?? ""} data-holder={a.holder_id ?? ""} data-custodian={a.custodian_id ?? ""}
                  data-tag={a.tag_ids ?? ""}
                >
                  <td className="td"><input type="checkbox" name="ids" value={a.id} form="labels" className="accent-orange-600" aria-label={`เลือก ${a.title}`} /></td>
                  <td className="td whitespace-nowrap font-mono text-xs">{a.rnp_code ?? <span className="text-zinc-400">-</span>}</td>
                  <td className="td">
                    <Link href={`/assets/${a.id}`} className="flex items-center gap-3">
                      <Thumb image={a.image} title={a.title} />
                      <div>
                        <div className="font-medium text-zinc-900 hover:underline">{a.title}</div>
                        <div className="text-xs text-zinc-500">{a.code}{a.tags && ` · ${a.tags}`}</div>
                      </div>
                    </Link>
                  </td>
                  <td className="td"><AssetStatus status={a.status} /></td>
                  <td className="td"><CategoryBadge name={a.cat} color={a.color} /></td>
                  <td className="td">{a.loc ?? "-"}</td>
                  <td className="td">{a.holder ?? "-"}{a.holder_code && <div className="font-mono text-xs text-zinc-400">{a.holder_code}</div>}</td>
                  <td className="td">{a.custodian ?? "-"}{a.custodian_code && <div className="font-mono text-xs text-zinc-400">{a.custodian_code}</div>}</td>
                  <td className="td text-right">{fmtMoney(a.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div id="asset-empty" hidden={assets.length > 0} className="px-4 py-10 text-center text-sm text-zinc-500">ไม่พบทรัพย์สินตามเงื่อนไข</div>
        </div>
      </div>
      <QuickFilter />
    </>
  );
}

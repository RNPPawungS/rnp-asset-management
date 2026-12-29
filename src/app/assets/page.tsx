import Link from "next/link";
import { all, duplicateSerials } from "@/lib/db";
import { ASSET_STATUS } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { AssetStatus, CategoryBadge, Flash, PageHeader, Thumb } from "@/components/ui";
import { QuickFilter } from "@/components/quick-filter-client";
import { ListTools } from "@/components/list-tools";
import { ExportLabelsButton } from "@/components/export-labels-button";

const LINK_FILTERS = ["status", "category", "location", "holder", "custodian", "tag"] as const;
const FILTERS = ["q", ...LINK_FILTERS] as const;

export default async function Assets({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { t, fmtMoney } = await getI18n();
  // Every asset is rendered once; the quick filter below hides rows as the user types or picks,
  // so nothing needs Enter or a page reload. URL params only set the starting filter.
  // `no` is a running number in the order assets were added (oldest = 1), so it stays with the asset
  // whatever the filter, sort or page; it closes up when an asset is deleted.
  const assets = all<any>(
    `SELECT a.*, ROW_NUMBER() OVER (ORDER BY a.id) no, c.name cat, c.color, l.name loc,
       m.name custodian, m.employee_code custodian_code, h.name holder, h.employee_code holder_code,
       (SELECT GROUP_CONCAT(t.name, ', ') FROM asset_tags at JOIN tags t ON t.id=at.tag_id WHERE at.asset_id=a.id) tags,
       (SELECT GROUP_CONCAT(t.name, '|') FROM asset_tags at JOIN tags t ON t.id=at.tag_id WHERE at.asset_id=a.id) tag_list,
       (SELECT ',' || GROUP_CONCAT(at.tag_id) || ',' FROM asset_tags at WHERE at.asset_id=a.id) tag_ids
     FROM assets a LEFT JOIN categories c ON c.id=a.category_id LEFT JOIN locations l ON l.id=a.location_id
     LEFT JOIN members m ON m.id=a.custodian_id LEFT JOIN members h ON h.id=a.holder_id
     ORDER BY a.id DESC`,
  );
  const dupSerials = duplicateSerials();
  const categories = all<any>("SELECT * FROM categories ORDER BY name");
  const locations = all<any>("SELECT * FROM locations ORDER BY name");
  const tags = all<any>("SELECT * FROM tags ORDER BY name");
  const holders = all<any>("SELECT * FROM members ORDER BY name");
  const person = (m: any) => `${m.employee_code ? `${m.employee_code} · ` : ""}${m.name}`;
  const byId = (rows: any[], id?: string) => rows.find((r) => String(r.id) === id);
  // Filters that arrive from links on other pages, shown by name so the user knows why rows are missing.
  const linked = ([
    ["status", t("สถานะ"), sp.status && ASSET_STATUS[sp.status] ? t(ASSET_STATUS[sp.status].label) : sp.status],
    ["category", t("หมวดหมู่"), byId(categories, sp.category)?.name],
    ["location", t("สถานที่"), byId(locations, sp.location)?.name],
    ["holder", t("ผู้ถือครอง"), byId(holders, sp.holder) && person(byId(holders, sp.holder))],
    ["custodian", t("ผู้ดูแล / ผู้ยืม"), byId(holders, sp.custodian) && person(byId(holders, sp.custodian))],
    ["tag", t("แท็ก"), byId(tags, sp.tag)?.name],
  ] as const).filter(([k]) => sp[k]).map(([k, label, name]) => [label, name ?? sp[k]] as const);
  const searchText = (a: any) =>
    [a.title, a.code, a.rnp_code, a.serial_number, a.description, a.cat, a.loc, a.tags,
      a.holder, a.holder_code, a.custodian, a.custodian_code].filter(Boolean).join(" ").toLowerCase();
  const qs = new URLSearchParams(FILTERS.filter((k) => sp[k]).map((k) => [k, sp[k]])).toString();

  return (
    <>
      <PageHeader
        title={t("ทรัพย์สิน")}
        subtitle={t("{n} รายการ", { n: assets.length })}
        actions={<>
          <Link href="/assets/import" className="btn-secondary">{t("นำเข้า CSV")}</Link>
          <a id="export-link" href={`/api/export?${qs}`} className="btn-secondary">{t("ส่งออก CSV")}</a>
          <Link href="/assets/new" className="btn-primary">+ {t("เพิ่มทรัพย์สิน")}</Link>
        </>}
      />
      <Flash sp={sp} />
      {dupSerials.length > 0 && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          ⚠️ {t("พบหมายเลขซีเรียลซ้ำในข้อมูลเดิม {n} ชุด กรุณาแก้ให้ไม่ซ้ำ:", { n: dupSerials.length })}
          <ul className="mt-1 space-y-0.5 text-xs">
            {dupSerials.map((d) => (
              <li key={d.sn}>
                <span className="font-mono">{d.sn}</span>:{" "}
                {d.assets.map((a, i) => (
                  <span key={a.id}>{i > 0 && ", "}<Link href={`/assets/${a.id}/edit`} className="font-mono text-orange-700 hover:underline">{a.code}</Link></span>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* Column filters on the table do the per-field filtering; this box searches every field at once.
          Filters linked from other pages (?status=, ?holder=, ...) stay as hidden inputs and are listed below. */}
      <form id="asset-filter" className="card mb-4 p-4" role="search">
        <div className="relative">
          <input
            id="asset-q" name="q" type="search" defaultValue={sp.q} autoComplete="off"
            placeholder={t("ค้นหาทันที: ชื่อ รหัส RNP ซีเรียล ผู้ถือครอง ผู้ดูแล รหัสพนักงาน...")}
            className="input pl-9"
          />
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400">🔍</span>
        </div>
        {LINK_FILTERS.map((k) => <input key={k} type="hidden" name={k} defaultValue={sp[k] ?? ""} />)}
        {linked.length > 0 && (
          <div data-link-filters="" className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-600">
            <span>{t("กรองจากลิงก์:")}</span>
            {linked.map(([label, value]) => (
              <span key={label} className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-orange-800">{label}: {value}</span>
            ))}
          </div>
        )}
      </form>

      <form id="labels" action="/labels" />
      <ListTools
        id="asset-list" className="card overflow-hidden" resetForm="asset-filter" emptyText={t("ไม่พบทรัพย์สินตามเงื่อนไข")}
        extra={<><ExportLabelsButton list="asset-list" checkboxForm="labels" /><button form="labels" className="btn-secondary btn-sm" title={t("เลือกรายการเพื่อพิมพ์ป้าย QR")}>🖨️ {t("พิมพ์ป้าย QR")}</button><button form="labels" formAction="/labels/brother" className="btn-secondary btn-sm" title={t("พิมพ์ฉลากของรายการที่เลือกออกเครื่อง Brother D450 โดยตรง")}>🏷️ {t("พิมพ์ฉลาก Brother D450")}</button></>}
      >
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-100">
            <thead className="bg-zinc-50">
              <tr>
                <th className="th w-8"></th>
                <th className="th text-right">No.</th>
                <th className="th">{t("รหัส RNP")}</th>
                <th className="th">{t("ทรัพย์สิน")}</th>
                <th className="th">{t("สถานะ")}</th>
                <th className="th">{t("หมวดหมู่")}</th>
                <th className="th">{t("สถานที่")}</th>
                <th className="th">{t("ผู้ถือครอง")}</th>
                <th className="th">{t("แท็ก")}</th>
                <th className="th text-right">{t("มูลค่า")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {assets.map((a) => (
                <tr
                  key={a.id} className="hover:bg-zinc-50" data-row="" data-item=""
                  data-search={searchText(a)} data-status={a.status} data-category={a.category_id ?? ""}
                  data-location={a.location_id ?? ""} data-holder={a.holder_id ?? ""} data-custodian={a.custodian_id ?? ""}
                  data-tag={a.tag_ids ?? ""}
                >
                  <td className="td"><input type="checkbox" name="ids" value={a.id} form="labels" className="accent-orange-600" aria-label={t("เลือก {title}", { title: a.title })} /></td>
                  <td className="td text-right tabular-nums text-xs text-zinc-500">{a.no}</td>
                  <td className="td whitespace-nowrap font-mono text-xs">{a.rnp_code ?? <span className="text-zinc-400">-</span>}</td>
                  <td className="td" data-v={a.title}>
                    <Link href={`/assets/${a.id}`} className="flex items-center gap-3">
                      <Thumb image={a.image} title={a.title} />
                      <div>
                        <div className="font-medium text-zinc-900 hover:underline">{a.title}</div>
                        <div className="text-xs text-zinc-500">{a.code}</div>
                      </div>
                    </Link>
                  </td>
                  <td className="td"><AssetStatus status={a.status} /></td>
                  <td className="td"><CategoryBadge name={a.cat} color={a.color} /></td>
                  <td className="td">{a.loc ?? "-"}</td>
                  <td className="td" data-v={a.holder ?? ""}>{a.holder ?? "-"}{a.holder_code && <div className="font-mono text-xs text-zinc-400">{a.holder_code}</div>}</td>
                  <td className="td text-xs" data-vs={a.tag_list ?? ""}>{a.tags ?? "-"}</td>
                  <td className="td text-right" data-s={a.value ?? ""}>{fmtMoney(a.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {assets.length === 0 && <div className="px-4 py-10 text-center text-sm text-zinc-500">{t("ไม่พบทรัพย์สินตามเงื่อนไข")}</div>}
        </div>
      </ListTools>
      <QuickFilter />
    </>
  );
}

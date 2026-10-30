import { ConfirmButton } from "@/components/confirm-button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { all, get } from "@/lib/db";
import { AssetList } from "@/components/asset-table";
import { Field, Flash } from "@/components/ui";
import { deleteLocation, saveLocation } from "../../actions";

export default async function LocationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const l = get<any>("SELECT * FROM locations WHERE id=?", Number(id));
  if (!l) notFound();
  const assets = all<any>("SELECT a.*, m.name custodian FROM assets a LEFT JOIN members m ON m.id=a.custodian_id WHERE a.location_id=? ORDER BY a.title", l.id);
  return (
    <>
      <div className="mb-2 text-sm text-zinc-500"><Link href="/locations" className="hover:underline">สถานที่</Link> / {l.name}</div>
      <Flash sp={sp} />
      <div className="mb-6 flex items-start justify-between">
        <div><h1 className="text-2xl font-semibold">📍 {l.name}</h1><p className="text-sm text-zinc-500">{l.description} {l.address && `· ${l.address}`}</p></div>
        <form action={deleteLocation}><input type="hidden" name="id" value={l.id} /><ConfirmButton>ลบ</ConfirmButton></form>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="border-b border-zinc-100 px-5 py-3 font-semibold">ทรัพย์สินที่นี่ ({assets.length})</div>
          <AssetList assets={assets} />
        </div>
        <form action={saveLocation} className="card h-fit space-y-3 p-5">
          <h2 className="font-semibold">แก้ไข</h2>
          <input type="hidden" name="id" value={l.id} />
          <Field label="ชื่อสถานที่"><input name="name" defaultValue={l.name} className="input" /></Field>
          <Field label="รายละเอียด"><input name="description" defaultValue={l.description ?? ""} className="input" /></Field>
          <Field label="ที่อยู่"><input name="address" defaultValue={l.address ?? ""} className="input" /></Field>
          <button className="btn-secondary w-full">บันทึก</button>
        </form>
      </div>
    </>
  );
}

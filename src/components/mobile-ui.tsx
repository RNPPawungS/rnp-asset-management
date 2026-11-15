import Link from "next/link";
import { bookingDisplayStatus } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { AssetStatus, BookingStatus, Thumb } from "./ui";

/** Page title for the phone pages, with an optional back link above it. */
export function MTitle({ title, sub, back, backLabel }: { title: string; sub?: React.ReactNode; back?: string; backLabel?: string }) {
  return (
    <div className="mb-4">
      {back && (
        <Link href={back} className="-ml-2 mb-1 inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-orange-700">
          ‹ {backLabel}
        </Link>
      )}
      <h1 className="text-xl font-semibold text-zinc-900">{title}</h1>
      {sub && <div className="mt-0.5 text-sm text-zinc-500">{sub}</div>}
    </div>
  );
}

export function MSection({ title, action, children, flush = false }: { title?: string; action?: React.ReactNode; children: React.ReactNode; flush?: boolean }) {
  return (
    <section className="card mb-4 overflow-hidden">
      {title && (
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      )}
      <div className={flush ? "" : "p-4"}>{children}</div>
    </section>
  );
}

/** One asset as a full-width tappable row. */
export function AssetRow({ a }: { a: any }) {
  return (
    <Link href={`/mobile/assets/${a.id}`} className="flex min-h-[72px] items-center gap-3 px-4 py-3 active:bg-orange-50">
      <Thumb image={a.image} title={a.title} size={48} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium text-zinc-900">{a.title}</div>
        <div className="truncate font-mono text-xs text-zinc-500">{a.rnp_code || a.code}</div>
        {(a.holder || a.loc) && (
          <div className="truncate text-xs text-zinc-500">{[a.holder && `👤 ${a.holder}`, a.loc && `📍 ${a.loc}`].filter(Boolean).join("  ")}</div>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <AssetStatus status={a.status} />
        <span className="text-lg text-zinc-300">›</span>
      </div>
    </Link>
  );
}

/** One booking as a full-width tappable row. */
export async function BookingRow({ b }: { b: any }) {
  const { t, fmtDateTime } = await getI18n();
  return (
    <Link href={`/mobile/bookings/${b.id}`} className="block min-h-[72px] px-4 py-3 active:bg-orange-50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 font-medium text-zinc-900">{b.name}</div>
        <BookingStatus status={bookingDisplayStatus(b)} />
      </div>
      <div className="mt-1 text-xs text-zinc-500">👤 {b.custodian ?? "-"} · {t("{n} รายการ", { n: b.n })}</div>
      <div className="text-xs text-zinc-500">🕒 {fmtDateTime(b.start_at)} → {fmtDateTime(b.end_at)}</div>
    </Link>
  );
}

export function MEmpty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-8 text-center text-sm text-zinc-500">{children}</div>;
}

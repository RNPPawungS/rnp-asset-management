import Link from "next/link";
import { ASSET_STATUS, BOOKING_STATUS } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

// Messages arrive in Thai through ?err= / ?ok= and are translated here, so they follow the chosen language.
export async function Flash({ sp }: { sp: { err?: string; ok?: string } }) {
  const { t } = await getI18n();
  if (sp.err)
    return <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">⚠️ {t(sp.err)}</div>;
  if (sp.ok)
    return <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">✓ {t(sp.ok)}</div>;
  return null;
}

export async function AssetStatus({ status }: { status: string }) {
  const { t } = await getI18n();
  const s = ASSET_STATUS[status] ?? { label: status, cls: "bg-zinc-100" };
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{t(s.label)}</span>;
}

export async function BookingStatus({ status }: { status: string }) {
  const { t } = await getI18n();
  const s = BOOKING_STATUS[status] ?? { label: status, cls: "bg-zinc-100" };
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{t(s.label)}</span>;
}

export function CategoryBadge({ name, color }: { name?: string | null; color?: string | null }) {
  if (!name) return <span className="text-zinc-400">-</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-zinc-200 px-2 py-0.5 text-xs">
      <span className="h-2 w-2 rounded-full" style={{ background: color || "#999" }} />
      {name}
    </span>
  );
}

export function Thumb({ image, title, size = 40 }: { image?: string | null; title: string; size?: number }) {
  if (image)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/uploads/${image}`} alt={title} width={size} height={size} className="rounded-lg object-cover" style={{ width: size, height: size }} />;
  return (
    <div className="flex items-center justify-center rounded-lg bg-zinc-100 text-zinc-400" style={{ width: size, height: size, fontSize: size / 2.5 }}>
      📦
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-zinc-500">{children}</div>;
}

const TONES: Record<string, string> = {
  zinc: "text-zinc-800", emerald: "text-emerald-700", sky: "text-sky-700", amber: "text-amber-700", orange: "text-orange-700", red: "text-red-700",
};

export function Stat({ label, value, href, tone = "zinc" }: { label: string; value: React.ReactNode; href?: string; tone?: string }) {
  const body = (
    <div className="card p-5 transition hover:shadow-md">
      <div className="text-sm text-zinc-500">{label}</div>
      <div className={`mt-1 text-3xl font-semibold ${TONES[tone]}`}>{value}</div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

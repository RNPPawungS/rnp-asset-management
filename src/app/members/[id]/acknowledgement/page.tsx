import { notFound } from "next/navigation";
import { all, get } from "@/lib/db";
import { MEMBERS_SQL, currentUser } from "@/lib/util";
import { getI18n } from "@/lib/i18n/server";
import { PrintButton } from "@/components/print-button";
import logo from "@/assets/rnp-logo.png";

export const metadata = { title: "Asset Custody Acknowledgement" };

/**
 * Printable A4 asset custody acknowledgement for one holder: holder details, the assets they hold,
 * an acknowledgement statement and signature lines. The document itself is English-only; only the
 * toolbar above it (not printed) follows the interface language.
 */
export default async function Acknowledgement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t } = await getI18n();
  // The signed-in user signs as IT / asset administrator.
  const me = await currentUser();
  const m = get<any>(`${MEMBERS_SQL} WHERE m.id=?`, Number(id));
  if (!m) notFound();
  const assets = all<any>(
    `SELECT a.code, a.rnp_code, a.title, a.serial_number
     FROM assets a
     WHERE a.holder_id = ? ORDER BY a.rnp_code, a.title`,
    m.id,
  );
  const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Bangkok" });
  const printTime = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Bangkok" });
  const docNo = `ACK-${m.employee_code || m.id}-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`;
  const Info = ({ label, value }: { label: string; value?: string | null }) => (
    <div className="flex gap-2 border-b border-zinc-300 py-1.5">
      <span className="w-36 shrink-0 font-semibold">{label}</span>
      <span>{value || "-"}</span>
    </div>
  );
  const Sign = ({ title, name }: { title: string; name?: string }) => (
    <div className="text-center">
      <div className="mb-1 h-14 border-b border-zinc-800" />
      <div>( {name || " ".repeat(48)} )</div>
      <div className="mt-1 font-semibold">{title}</div>
      <div className="mt-4">Date: ____ / ____ / ________</div>
    </div>
  );
  return (
    <div className="ack min-h-screen bg-zinc-100 py-6 print:bg-white print:py-0">
      <style>{`@page { size: A4; margin: 20mm 7mm 20mm 17mm; } @media print { .ack-sheet { box-shadow: none !important; width: auto !important; min-height: 0 !important; padding: 0 !important; } }`}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-2">
        <a href={`/members/${m.id}`} className="btn-secondary">← {t("กลับ")}</a>
        <PrintButton />
      </div>
      <div lang="en" className="ack-sheet mx-auto w-[210mm] min-h-[297mm] bg-white pl-[17mm] pr-[7mm] py-[20mm] text-[13px] leading-relaxed text-zinc-900 shadow-lg" style={{ fontFamily: "Arial, Helvetica, 'IBM Plex Sans Thai', sans-serif", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
        <header className="flex items-start justify-between border-b-2 border-orange-600 pb-4">
          <img src={logo.src} alt="RNP Express" className="h-[54px] w-auto" />
          <div className="text-right text-xs text-zinc-600">
            <div>Document No.: <span className="font-mono">{docNo}</span></div>
            <div>Print Date: {today} {printTime}</div>
          </div>
        </header>
        <h1 className="mt-6 text-center text-xl font-bold uppercase tracking-wide">Asset Custody Acknowledgement</h1>
        <p className="mb-5 text-center text-xs text-zinc-600">Company Asset Assignment Form</p>

        <h2 className="mb-1 font-bold">1. Employee Information</h2>
        <div className="mb-5 grid grid-cols-2 gap-x-8">
          <Info label="Employee Code" value={m.employee_code} />
          <Info label="Full Name" value={m.name} />
          <Info label="Position" value={m.position} />
          <Info label="Department" value={m.department} />
        </div>

        <h2 className="mb-2 font-bold">2. Assets in Custody ({assets.length} {assets.length === 1 ? "item" : "items"})</h2>
        <table className="mb-5 w-full border-collapse text-[12px]">
          <thead>
            <tr className="bg-zinc-100">
              <th className="w-9 border border-zinc-400 px-2 py-1.5 text-center">No.</th>
              <th className="w-[1%] whitespace-nowrap border border-zinc-400 px-2 py-1.5 text-left">RNP Asset No.</th>
              <th className="w-[30%] border border-zinc-400 px-2 py-1.5 text-left">Asset Name</th>
              <th className="w-[1%] whitespace-nowrap border border-zinc-400 px-2 py-1.5 text-left">Serial Number</th>
              <th className="border border-zinc-400 px-2 py-1.5 text-left">Remark</th>
            </tr>
          </thead>
          <tbody>
            {assets.length === 0 ? (
              <tr><td colSpan={5} className="border border-zinc-400 px-2 py-4 text-center text-zinc-500">No assets are currently assigned to this employee.</td></tr>
            ) : assets.map((a, i) => (
              <tr key={a.code} className="break-inside-avoid">
                <td className="border border-zinc-400 px-2 py-1.5 text-center">{i + 1}</td>
                <td className="whitespace-nowrap border border-zinc-400 px-2 py-1.5 font-mono">{a.rnp_code || a.code}</td>
                <td className="border border-zinc-400 px-2 py-1.5">{a.title}</td>
                <td className="whitespace-nowrap border border-zinc-400 px-2 py-1.5 font-mono">{a.serial_number || "-"}</td>
                <td className="border border-zinc-400 px-2 py-1.5" />
              </tr>
            ))}
          </tbody>
        </table>

        <div className="break-inside-avoid">
          <h2 className="mb-1 font-bold">3. Acknowledgement</h2>
          <p className="mb-2">
            I, the undersigned, acknowledge that I have received the company assets listed above in good working condition,
            and I accept responsibility for their custody while they are assigned to me. I agree to:
          </p>
          <ol className="mb-8 list-decimal space-y-0.5 pl-6">
            <li>Use the assets only for company business and in accordance with company policies.</li>
            <li>Take reasonable care of the assets and protect them from loss, theft and damage.</li>
            <li>Not lend, transfer, sell or modify the assets without prior approval from the IT department.</li>
            <li>Report any loss, theft, damage or malfunction to the IT department immediately.</li>
            <li>Return all assets in good condition upon request, transfer, or termination of employment.</li>
            <li>Accept responsibility for loss or damage caused by negligence or misuse, in accordance with company policy.</li>
          </ol>
          <div className="mt-10 grid grid-cols-2 gap-12">
            <Sign title="Employee (Asset Holder)" name={m.name} />
            <Sign title="IT / Asset Administrator" name={me.name} />
          </div>
        </div>
      </div>
    </div>
  );
}

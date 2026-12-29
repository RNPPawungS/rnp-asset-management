"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "./i18n-client";

type Label = { id: number; title: string; code: string; rnp: string | null; sn: string | null; qrSize: number; qrPath: string };

const DOT = 25.4 / 180; // the D450 prints at 180 dpi
// Tape width (mm) -> dots kept clear for the QR code, and text size (mm). The D450 takes tape up to
// 18 mm and prints at most 15.8 mm high; on tape under 12 mm the QR code would be too small to scan.
const TAPES: Record<number, { dots: number; font: number; titleLines: number }> = {
  18: { dots: 104, font: 2.5, titleLines: 2 },
  12: { dots: 64, font: 2, titleLines: 1 },
};
const LENGTHS = [50, 60, 70, 80];
const STORE = "rnp-tape-label";

export function TapeLabels({ labels }: { labels: Label[] }) {
  const { t } = useI18n();
  const [tape, setTape] = useState(18);
  const [length, setLength] = useState(60);
  const [copies, setCopies] = useState(1);

  // Remember the tape loaded in the printer on this computer.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) ?? "{}");
      if (TAPES[s.tape]) setTape(s.tape);
      if (LENGTHS.includes(s.length)) setLength(s.length);
    } catch { /* keep the defaults */ }
  }, []);
  const save = (next: { tape: number; length: number }) => {
    setTape(next.tape);
    setLength(next.length);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* private window */ }
  };

  const { dots, font, titleLines } = TAPES[tape];
  const pages = labels.flatMap((l) => Array.from({ length: copies }, (_, i) => ({ ...l, key: `${l.id}-${i}` })));
  const select = "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm";

  return (
    <div className="tape-page p-4 sm:p-6">
      <style>{`
        @page { size: ${length}mm ${tape}mm; margin: 0; }
        .tape-label { width: ${length}mm; height: ${tape}mm; }
        @media screen { .tape-label { zoom: 1.6; } }
        @media print {
          html, body { margin: 0 !important; min-height: 0 !important; }
          .tape-page { padding: 0 !important; }
          .tape-list { display: block !important; }
          .tape-label { border: 0 !important; border-radius: 0 !important; break-inside: avoid; }
          .tape-label + .tape-label { break-before: page; }
        }
      `}</style>
      <div className="no-print mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/assets" className="text-sm text-zinc-500 hover:underline">← {t("ทรัพย์สิน")}</Link>
            <h1 className="text-2xl font-semibold">{t("พิมพ์ฉลาก Brother D450")}</h1>
            <p className="text-sm text-zinc-500">{t("{n} ดวง", { n: pages.length })}</p>
          </div>
          <button type="button" className="btn-primary" onClick={() => window.print()}>🖨️ {t("พิมพ์")}</button>
        </div>
        <div className="card flex flex-wrap items-center gap-x-6 gap-y-3 p-4 text-sm">
          <label className="flex items-center gap-2">{t("ความกว้างเทป")}
            <select className={select} value={tape} onChange={(e) => save({ tape: Number(e.target.value), length })}>
              {[18, 12].map((n) => <option key={n} value={n}>{n} mm</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">{t("ความยาวฉลาก")}
            <select className={select} value={length} onChange={(e) => save({ tape, length: Number(e.target.value) })}>
              {LENGTHS.map((n) => <option key={n} value={n}>{n} mm</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">{t("จำนวนต่อรายการ")}
            <select className={select} value={copies} onChange={(e) => setCopies(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs text-zinc-500">{t("ในหน้าต่างพิมพ์ ให้เลือกเครื่อง Brother PT-D450 ตั้งขนาดกระดาษให้ตรงกับเทป ระยะขอบ \"ไม่มี\" และขนาด 100%")}</p>
      </div>
      <div className="tape-list flex flex-wrap gap-3">
        {pages.map((l) => {
          // Whole printer dots per QR module, placed on whole dots, so the edges stay sharp.
          const qrDots = Math.max(1, Math.floor(dots / l.qrSize)) * l.qrSize;
          const qr = qrDots * DOT;
          const top = Math.round((tape / DOT - qrDots) / 2) * DOT;
          return (
            <div key={l.key} className="tape-label relative flex items-center overflow-hidden rounded border border-zinc-300 bg-white text-black" style={{ padding: `0 2mm 0 ${14 * DOT + qr + 2}mm`, fontSize: `${font}mm`, lineHeight: 1.1 }}>
              <svg viewBox={`0 0 ${l.qrSize} ${l.qrSize}`} shapeRendering="crispEdges" className="absolute" style={{ left: `${14 * DOT}mm`, top: `${top}mm`, width: `${qr}mm`, height: `${qr}mm` }}><path d={l.qrPath} /></svg>
              {/* The name needs taller lines: Thai vowel and tone marks of a cut-off line would show otherwise. */}
              <div className="min-w-0 flex-1">
                <div className="overflow-hidden font-semibold" style={{ lineHeight: 1.5, display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: titleLines, overflowWrap: "anywhere" }}>{l.title}</div>
                {l.rnp && <div className="whitespace-nowrap font-semibold">{l.rnp}</div>}
                <div className="whitespace-nowrap">{l.code}</div>
                {l.sn && <div className="whitespace-nowrap">S/N {l.sn}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

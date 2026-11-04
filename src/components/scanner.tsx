"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "./i18n-client";

declare global {
  interface Window { BarcodeDetector?: any }
}

type Code = { id: number; code: string; rnp_code: string | null; title: string };

export function Scanner({ codes }: { codes: Code[] }) {
  const router = useRouter();
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const [msg, setMsg] = useState("");
  const [running, setRunning] = useState(false);
  const [code, setCode] = useState("");

  function go(text: string) {
    // A label we printed encodes ".../qr/<code>"; anything else (e.g. an RNP code) is looked up as typed.
    const m = text.match(/\/qr\/([^/?#]+)/);
    router.push(`/qr/${encodeURIComponent((m ? decodeURIComponent(m[1]) : text).trim())}`);
  }

  async function start() {
    if (!window.BarcodeDetector) {
      setMsg(t("เบราว์เซอร์นี้ยังไม่รองรับการสแกนในหน้าเว็บ ใช้แอปกล้องของมือถือสแกนป้ายได้เลย หรือพิมพ์รหัสด้านล่าง"));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      video.current!.srcObject = stream;
      await video.current!.play();
      setRunning(true);
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      const tick = async () => {
        if (!video.current?.srcObject) return;
        const found = await detector.detect(video.current).catch(() => []);
        if (found.length) {
          stream.getTracks().forEach((t) => t.stop());
          go(found[0].rawValue);
        } else requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setMsg(t("ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตการใช้กล้อง หรือพิมพ์รหัสด้านล่าง"));
    }
  }

  useEffect(() => () => {
    const s = video.current?.srcObject as MediaStream | null;
    s?.getTracks().forEach((t) => t.stop());
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="card p-5">
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-zinc-900">
          <video ref={video} className={running ? "h-full w-full object-cover" : "hidden"} muted playsInline />
          {!running && <button onClick={start} className="btn-primary">📷 {t("เปิดกล้องเพื่อสแกน")}</button>}
        </div>
        {msg && <p className="mt-3 text-sm text-amber-700">{msg}</p>}
      </div>
      <form className="card h-fit space-y-3 p-5" onSubmit={(e) => { e.preventDefault(); if (code) go(code); }}>
        <h2 className="font-semibold">{t("ค้นหาด้วยรหัส")}</h2>
        <input
          id="scan-code" value={code} onChange={(e) => setCode(e.target.value)} list="asset-codes"
          className="input font-mono" placeholder={t("รหัส RNP หรือรหัสในระบบ เช่น RNP-IT-68-0001, AST-00001")} autoComplete="off"
        />
        <datalist id="asset-codes">
          {codes.flatMap((c) => [
            ...(c.rnp_code ? [<option key={`r${c.id}`} value={c.rnp_code} data-id={c.id}>{c.title}</option>] : []),
            <option key={`c${c.id}`} value={c.code} data-id={c.id}>{c.title}</option>,
          ])}
        </datalist>
        <p className="text-xs text-zinc-500">{t("พิมพ์ได้ทั้งรหัสทรัพย์สิน RNP และรหัสในระบบ (AST-xxxxx) ไม่ต้องสนใจตัวพิมพ์เล็กใหญ่")}</p>
        <button className="btn-primary w-full">{t("เปิดดู")}</button>
      </form>
    </div>
  );
}

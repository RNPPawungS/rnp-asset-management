"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Minutes:seconds left on the pairing QR; a fresh QR is loaded when it runs out. */
export function PairCountdown({ seconds }: { seconds: number }) {
  const router = useRouter();
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(s);
      if (!s) { clearInterval(timer); router.refresh(); }
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds, router]);
  return <span className="font-mono">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

/** Opens the app straight away on the phone (after signing in through the phone's browser). */
export function OpenApp({ href, label }: { href: string; label: string }) {
  useEffect(() => { window.location.href = href; }, [href]);
  return <a href={href} className="btn-primary w-full py-3 text-base">{label}</a>;
}

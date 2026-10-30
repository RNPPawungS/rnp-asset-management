"use client";
export function ConfirmButton({ children, message = "ยืนยันการลบ?", className = "btn-danger" }: { children: React.ReactNode; message?: string; className?: string }) {
  return <button className={className} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }}>{children}</button>;
}
